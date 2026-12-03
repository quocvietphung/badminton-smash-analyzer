"""Local RTMPose evidence around a shuttle-contact candidate, in image space."""

from __future__ import annotations

import math
from functools import lru_cache
from statistics import median

import cv2
import numpy as np
import onnxruntime as ort

MODEL_ID = "RTMPose-S body7 (COCO-17)"
MODEL_SHA256 = "9aeb635b83f86aea45cf45d85798f7eba1a162de8e0d721c44e54fe5eebaf47d"
INPUT_SIZE = (192, 256)
MEAN = np.array([123.675, 116.28, 103.53], dtype=np.float32)
STD = np.array([58.395, 57.12, 57.375], dtype=np.float32)
ARMS = {"left": (5, 7, 9), "right": (6, 8, 10)}
MIN_JOINT_SCORE = 0.30


@lru_cache(maxsize=1)
def session(path: str) -> ort.InferenceSession:
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    options.inter_op_num_threads = 1
    return ort.InferenceSession(path, sess_options=options, providers=["CPUExecutionProvider"])


def decode_pose(model: ort.InferenceSession, image: np.ndarray, box: dict) -> np.ndarray:
    """Top-down affine crop and SimCC decode using the dimensions of this ONNX export."""
    x1, y1, x2, y2 = (float(box[key]) for key in ("x1", "y1", "x2", "y2"))
    width, height = INPUT_SIZE
    padded_height = max(y2 - y1, (x2 - x1) * height / width) * 1.25
    scale = height / padded_height
    tx = width / 2 - (x1 + x2) / 2 * scale
    ty = height / 2 - (y1 + y2) / 2 * scale
    affine = np.array([[scale, 0, tx], [0, scale, ty]], dtype=np.float32)
    crop = cv2.warpAffine(image, affine, INPUT_SIZE)
    rgb = cv2.cvtColor(crop, cv2.COLOR_BGR2RGB).astype(np.float32)
    batch = np.ascontiguousarray(((rgb - MEAN) / STD).transpose(2, 0, 1)[None])
    simcc_x, simcc_y = model.run(["simcc_x", "simcc_y"], {"input": batch})
    xs, ys = simcc_x[0], simcc_y[0]
    return np.column_stack((
        (xs.argmax(axis=-1) / 2 - tx) / scale,
        (ys.argmax(axis=-1) / 2 - ty) / scale,
        np.minimum(xs.max(axis=-1), ys.max(axis=-1)),
    ))


def _arm_points(pose: np.ndarray, side: str) -> np.ndarray | None:
    arm = pose[list(ARMS[side])]
    if not np.isfinite(arm).all() or arm[:, 2].min() < MIN_JOINT_SCORE:
        return None
    return arm[:, :2]


def _elbow_angle(arm: np.ndarray) -> float | None:
    shoulder, elbow, wrist = arm
    upper, lower = shoulder - elbow, wrist - elbow
    norm = float(np.linalg.norm(upper) * np.linalg.norm(lower))
    if norm <= 1e-6:
        return None
    return math.degrees(math.acos(float(np.clip(np.dot(upper, lower) / norm, -1, 1))))


def arm_evidence(observations: list[tuple[int, float, float, np.ndarray]], *,
                 frame: int, shuttle: tuple[float, float] | None) -> dict:
    """Associate one arm for the entire sample; abstain when the shuttle is ambiguous."""
    empty = {"state": "unavailable", "sample_frames": [], "reason": "missing_pose"}
    if not observations or shuttle is None:
        return {**empty, "reason": "missing_shuttle" if shuttle is None else "missing_pose"}
    anchor, _, height, keypoints = min(observations, key=lambda row: abs(row[0] - frame))
    if abs(anchor - frame) > 2:
        return empty
    arms = {side: arm for side in ARMS if (arm := _arm_points(keypoints, side)) is not None}
    ranked = sorted((float(np.linalg.norm(arm[2] - shuttle)) / height, side) for side, arm in arms.items())
    if not ranked or ranked[0][0] > 0.50 or (len(ranked) == 2 and ranked[1][0] - ranked[0][0] < 0.06):
        return {**empty, "reason": "ambiguous_arm"}
    distance, side = ranked[0]
    samples = [(f, t, h, arm) for f, t, h, pose in observations if (arm := _arm_points(pose, side)) is not None]
    frames = [f for f, _, _, _ in samples]
    if len(samples) < 3 or min(frames) >= frame or max(frames) <= frame:
        return {**empty, "sample_frames": frames, "reason": "insufficient_pose"}
    speeds = [
        float(np.linalg.norm(arm2[2] - arm1[2])) / ((h1 + h2) / 2) / (t2 - t1)
        for (_, t1, h1, arm1), (_, t2, h2, arm2) in zip(samples, samples[1:])
        if 0 < t2 - t1 <= 0.12
    ]
    arm = arms[side]
    elbow = _elbow_angle(arm)
    return {
        "state": "available",
        "sample_frames": frames,
        "arm": side,
        "anchor_frame": anchor,
        "wrist_to_shuttle_body_heights": round(distance, 4),
        "wrist_above_shoulder_body_heights": round(float(arm[0, 1] - arm[2, 1]) / height, 4),
        "wrist_motion_body_heights_s": round(median(speeds), 4) if speeds else None,
        "elbow_angle_deg": round(elbow, 1) if elbow is not None else None,
    }
