"""Versioned shot estimates using the saved trajectory and optional local hitter pose."""

from __future__ import annotations

import hashlib
import json
import logging
import tempfile
import threading
from collections import defaultdict
from pathlib import Path

import cv2

from app.analytics import shot_pose
from app.analytics.trajectory_rules import CLASSES
from app.services import match_document, shot_dataset

VERSION = "smashlab.shot-classification/v1"
POSE_FILE = "shot_pose_v1.json"
MODEL_PATH = "rtmpose/rtmpose-s.onnx"
_extract_lock = threading.Lock()
_logger = logging.getLogger(__name__)


def _read_cache(job) -> dict:
    path = Path(job.output_dir, shot_dataset.DERIVED_DIR, POSE_FILE)
    try:
        cache = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    if cache.get("job_id") != job.id or cache.get("model_sha256") != shot_pose.MODEL_SHA256:
        return {}
    return cache.get("rows", {})


def _inputs(store, job, *, pending: bool = False):
    track = match_document.observed_track(job)
    doc = match_document.assemble(
        store, job, track=track, compute_estimated_3d=False, include_pending_session_corrections=pending,
    )
    return track, doc


def _targets(doc: dict) -> list[tuple[dict, str, int, int | None]]:
    contacts = {item["id"]: item for item in doc["contacts"]["items"]}
    return [
        (shot, contact["id"], shot["hit_frame"] if shot["hit_frame"] is not None else shot["frame"], contact["track_id"])
        for shot in doc["shots"]["items"]
        if (contact := contacts.get(shot["contact_id"])) is not None
    ]


def _key(contact_id: str, anchor: int, track_id: int | None) -> str:
    return f"{contact_id}:{anchor}:{track_id}"


def _boxes(job) -> dict[int, dict[int, dict]]:
    data = json.loads(Path(job.output_dir, "player_tracks.json").read_text(encoding="utf-8"))
    return {
        row["track_id"]: {
            box["frame"]: box for box in row["observations"]
            if box.get("confirmed") and box.get("identity_status") not in {"uncertain", "possible_swap"}
            and box["y2"] - box["y1"] >= 32 and box["x2"] > box["x1"]
        }
        for row in data["tracks"]
    }


def _extract(job, track, targets, model_path: Path) -> dict:
    if not targets:
        return {}
    model = shot_pose.session(str(model_path))
    boxes = _boxes(job)
    requests: dict[int, set[int]] = defaultdict(set)
    rows = {}
    required = {}
    spacing = max(1, round(track.fps / 30))
    for _, contact_id, anchor, track_id in targets:
        key = _key(contact_id, anchor, track_id)
        if track_id not in boxes:
            rows[key] = {"state": "unavailable", "reason": "missing_hitter_track", "sample_frames": []}
            continue
        nearby = [f for f in range(anchor - 4 * spacing, anchor + 4 * spacing + 1, spacing) if f in boxes[track_id]]
        required[key] = (anchor, track_id, nearby)
        for frame in nearby:
            requests[frame].add(track_id)

    video = cv2.VideoCapture(job.input_path)
    if not video.isOpened():
        video.release()
        raise OSError("source video unavailable")
    poses = {}
    try:
        for frame in range(max(requests, default=-1) + 1):
            if not video.grab():
                break
            if frame not in requests:
                continue
            ok, image = video.retrieve()
            if not ok:
                continue
            for track_id in requests[frame]:
                box = boxes[track_id][frame]
                poses[frame, track_id] = (
                    frame, track.time_of(frame), box["y2"] - box["y1"], shot_pose.decode_pose(model, image, box),
                )
    finally:
        video.release()

    for key, (anchor, track_id, frames) in required.items():
        point = next((p for offset in (0, -1, 1, -2, 2)
                      if (p := track.points.get(anchor + offset)) is not None and not p.interpolated), None)
        rows[key] = shot_pose.arm_evidence(
            [poses[f, track_id] for f in frames if (f, track_id) in poses],
            frame=anchor, shuttle=(point.x, point.y) if point is not None else None,
        )
    return rows


def collect_pose(store, job, models_dir: str, *, pending: bool = False) -> str:
    """Keep pose features in derived/ only. A missing model has a normal trajectory-only fallback."""
    model_path = Path(models_dir, MODEL_PATH)
    if not model_path.is_file():
        return "missing_model"
    if not _extract_lock.acquire(blocking=False):
        return "busy"
    try:
        track, doc = _inputs(store, job, pending=pending)
        previous = _read_cache(job)
        targets = _targets(doc)
        missing = [target for target in targets if _key(*target[1:]) not in previous]
        if not missing:
            return "ready"
        with model_path.open("rb") as model:
            if hashlib.file_digest(model, "sha256").hexdigest() != shot_pose.MODEL_SHA256:
                return "model_checksum_mismatch"
        rows = {**previous, **_extract(job, track, missing, model_path)}
        target = Path(job.output_dir, shot_dataset.DERIVED_DIR, POSE_FILE)
        target.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=target.parent, delete=False) as handle:
            staging = Path(handle.name)
            try:
                json.dump({"job_id": job.id, "model_sha256": shot_pose.MODEL_SHA256, "rows": rows}, handle)
                handle.close()
                staging.replace(target)
            finally:
                staging.unlink(missing_ok=True)
        return "ready"
    except Exception:
        # Pose is optional. Never fail a completed video or overwrite its original observations.
        _logger.exception("Could not derive pose for analysis %s", job.id)
        return "pose_failed"
    finally:
        _extract_lock.release()


def combine_scores(trajectory: dict[str, float], pose: dict) -> dict[str, float]:
    """Pose is one bounded cue for overhead vs below-shoulder strokes, not a probability."""
    scores = {label: float(trajectory[label]) for label in CLASSES}
    if pose["state"] != "available":
        return scores
    wrist = pose["wrist_above_shoulder_body_heights"]
    cue = max(-0.15, min(0.15, wrist * 0.75))
    adjusted = {
        label: score * (1 + cue if label in {"smash", "clear", "drop"} else 1 - cue)
        for label, score in scores.items()
    }
    total = sum(adjusted.values())
    return {label: score / total for label, score in adjusted.items()} if total > 0 else scores


def for_job(store, job, *, pose_status: str | None = None) -> dict:
    """Join the current corrected timeline with cached pose using the exact contact and track."""
    track, doc = _inputs(store, job)
    records, _ = shot_dataset.build_records(doc, {}, job_id=job.id, run_id="not-written", track=track)
    records_by_frame = {row["frame"]: row for row in records}
    poses = _read_cache(job)
    results = []
    for shot, contact_id, anchor, track_id in _targets(doc):
        record = records_by_frame[shot["frame"]]
        pose = poses.get(_key(contact_id, anchor, track_id),
                         {"state": "unavailable", "reason": "not_computed", "sample_frames": []})
        scores = combine_scores(record["scores"], pose)
        ranked = sorted(scores.items(), key=lambda entry: -entry[1])
        results.append({
            "contact_id": contact_id,
            "shot_id": record["shot_id"],
            "frame": record["frame"],
            "timestamp_s": record["timestamp_s"],
            "player": record["player"],
            "contact_status": record["contact_status"],
            "manual_label": record["manual_label"],
            "best_guess_label": ranked[0][0],
            "trajectory_label": record["best_guess_label"],
            "source": "trajectory_pose" if pose["state"] == "available" else "trajectory",
            "review_status": "needs_review",
            "evidence_quality": record["evidence_quality"],
            "scores": scores,
            "top3": ranked[:3],
            "trajectory": {
                "version": record["rule_version"], "features": record["features"], "image_speed": record["image_speed"],
                "court": record["player_court_context"], "missing_features": record["missing_features"],
            },
            "pose": pose,
        })
    return {"schema": VERSION, "job_id": job.id, "pose_model": shot_pose.MODEL_ID, "pose_status": pose_status, "records": results}
