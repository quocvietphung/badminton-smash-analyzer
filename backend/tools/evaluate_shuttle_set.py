"""Compare saved SmashLab shot estimates with an aligned, held-out ShuttleSet set CSV."""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

# The bilingual shot names are documented in CoachAI-Projects/ShuttleSet/README.md.
GROUPS = {
    "smash": ("smash", "wrist smash", "殺球", "點扣"),
    "clear": ("clear", "長球"),
    "drop": ("drop", "passive drop", "切球", "過渡切球"),
    "drive": ("drive", "driven flight", "back-court drive", "defensive return drive", "平球", "小平球", "後場抽平球", "防守回抽"),
    "net_shot": ("net shot", "return net", "cross-court net shot", "放小球", "擋小球", "勾球"),
    "lift": ("lob", "defensive return lob", "挑球", "防守回挑"),
}
LABELS = {name: label for label, names in GROUPS.items() for name in names}


def metrics(truth: list[str], predicted: list[str]) -> dict:
    confusion = {actual: {guess: 0 for guess in GROUPS} for actual in GROUPS}
    for actual, guess in zip(truth, predicted, strict=True):
        confusion[actual][guess] += 1
    results = {}
    for label, row in confusion.items():
        support = sum(row.values())
        chosen = sum(r[label] for r in confusion.values())
        results[label] = {"support": support, "f1": (2 * row[label] / (support + chosen)) if support else None}
    valid = [item["f1"] for item in results.values() if item["f1"] is not None]
    return {
        "macro_f1_present_classes": sum(valid) / len(valid) if valid else None,
        "per_class": results,
        "confusion_matrix": confusion,
    }


def matched_contacts(records: list[dict], annotation: list[tuple[int, str | None]], tolerance: int) -> list[tuple[int, int]]:
    """Maximise the number of ordered matches, then minimise total frame error."""
    n, m = len(records), len(annotation)
    scores = [[(0, 0) for _ in range(m + 1)] for _ in range(n + 1)]
    decisions = [[(i + 1, j) for j in range(m)] for i in range(n)]
    for i in reversed(range(n)):
        for j in reversed(range(m)):
            options = [(scores[i + 1][j], (i + 1, j)), (scores[i][j + 1], (i, j + 1))]
            distance = abs(records[i]["frame"] - annotation[j][0])
            if distance <= tolerance:
                count, error = scores[i + 1][j + 1]
                options.append(((count + 1, error - distance), (i + 1, j + 1)))
            scores[i][j], decisions[i][j] = max(options, key=lambda option: option[0])
    pairs = []
    i = j = 0
    while i < n and j < m:
        next_i, next_j = decisions[i][j]
        if next_i != i and next_j != j:
            pairs.append((i, j))
        i, j = next_i, next_j
    return pairs


def evaluate(records: list[dict], annotation: list[tuple[int, str | None]], tolerance: int) -> dict:
    records = sorted(records, key=lambda record: record["frame"])
    annotation = sorted(annotation)
    pairs = matched_contacts(records, annotation, tolerance)
    truth, trajectory, combined = [], [], []
    for i, j in pairs:
        label = annotation[j][1]
        if label is not None:
            truth.append(label)
            trajectory.append(records[i]["trajectory_label"])
            combined.append(records[i]["best_guess_label"])
    matched = len(pairs)
    return {
        "contacts": {
            "annotation_count": len(annotation), "candidate_count": len(records), "matched": matched,
            "precision": matched / len(records) if records else None,
            "recall": matched / len(annotation) if annotation else None,
        },
        "matched_supported_labels": len(truth),
        "trajectory": metrics(truth, trajectory),
        "trajectory_with_pose_when_available": metrics(truth, combined),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("estimates", type=Path, help="Shot Atlas evidence JSON")
    parser.add_argument("annotations", type=Path, help="CSV for the exact source match and set")
    parser.add_argument("--match", required=True, help="Identifier of a match held out from tuning")
    parser.add_argument("--start", type=int, required=True, help="Source frame matching frame 0 of the clip")
    parser.add_argument("--end", type=int, required=True, help="Exclusive source frame at the end of the clip")
    parser.add_argument("--tolerance", type=int, default=3, help="Contact matching tolerance in frames")
    args = parser.parse_args()
    if not 0 <= args.start < args.end or not 0 <= args.tolerance <= 30:
        parser.error("Provide a valid source frame range and tolerance.")

    data = json.loads(args.estimates.read_text(encoding="utf-8"))
    if data.get("schema") != "smashlab.shot-classification/v1":
        parser.error("This file is not a Shot Atlas evidence export.")
    if any(not 0 <= row["frame"] < args.end - args.start for row in data["records"]):
        parser.error("Estimate frames do not fit the source clip range.")
    with args.annotations.open(encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        if not {"frame_num", "type"}.issubset(reader.fieldnames or []):
            parser.error("The annotation CSV must have frame_num and type columns.")
        ground_truth = {}
        for item in reader:
            label = item["type"].strip().lower()
            frame = float(item["frame_num"]) if item["frame_num"].strip() else -1
            if label and args.start <= frame < args.end:
                relative = round(frame) - args.start
                mapped = LABELS.get(label)
                if relative in ground_truth and ground_truth[relative] != mapped:
                    parser.error(f"Conflicting annotation labels for source frame {round(frame)}.")
                ground_truth[relative] = mapped
    if not any(label for label in ground_truth.values()):
        parser.error("No supported shot labels in this source range. Verify the match, source frame offset and FPS.")
    report = evaluate(data["records"], sorted(ground_truth.items()), args.tolerance)
    print(json.dumps({"held_out_match": args.match, **report}, indent=2))


if __name__ == "__main__":
    main()
