import numpy as np
import pytest

from app.analytics.shot_pose import arm_evidence
from app.services.shot_classification import combine_scores
from tools.evaluate_shuttle_set import evaluate


def _observations(*, ambiguous=False, low_score=False):
    observations = []
    for frame in range(10, 15):
        points = np.zeros((17, 3))
        points[[5, 7, 9]] = [[45, 50, 0.9], [48, 36, 0.9], [40 + frame, 26, 0.9]]
        points[[6, 8, 10]] = [[86, 51, 0.9], [78, 64, 0.9], [82, 59, 0.9]]
        if ambiguous:
            points[10, :2] = points[9, :2]
        if low_score:
            points[[9, 10], 2] = 0.1
        observations.append((frame, frame / 30, 120, points))
    return observations


def test_pose_uses_the_same_shuttle_associated_arm_before_and_after_contact():
    pose = arm_evidence(_observations(), frame=12, shuttle=(53, 26))
    assert pose["state"] == "available"
    assert pose["arm"] == "left"
    assert pose["anchor_frame"] == 12
    assert pose["sample_frames"] == [10, 11, 12, 13, 14]
    assert pose["wrist_above_shoulder_body_heights"] == pytest.approx(0.2)
    assert pose["wrist_motion_body_heights_s"] == pytest.approx(0.25)


@pytest.mark.parametrize("kwargs", [{"ambiguous": True}, {"low_score": True}])
def test_unreliable_pose_does_not_change_the_trajectory_estimate(kwargs):
    pose = arm_evidence(_observations(**kwargs), frame=12, shuttle=(53, 26))
    scores = {"smash": 0.27, "clear": 0.13, "drop": 0.12, "drive": 0.3, "net_shot": 0.08, "lift": 0.1}
    assert pose["state"] == "unavailable"
    assert combine_scores(scores, pose) == scores


def test_pose_is_a_bounded_cue_in_the_six_class_estimate():
    scores = {"smash": 0.27, "clear": 0.13, "drop": 0.12, "drive": 0.3, "net_shot": 0.08, "lift": 0.1}
    pose = arm_evidence(_observations(), frame=12, shuttle=(53, 26))
    estimate = combine_scores(scores, pose)
    assert sum(estimate.values()) == pytest.approx(1)
    assert set(estimate) == set(scores)
    assert max(estimate, key=estimate.get) == "smash"
    assert scores["smash"] == 0.27


def test_held_out_evaluation_pairs_contacts_once_and_scores_classification_separately():
    rows = [
        {"frame": 2, "trajectory_label": "clear", "best_guess_label": "smash"},
        {"frame": 4, "trajectory_label": "drive", "best_guess_label": "lift"},
        {"frame": 20, "trajectory_label": "clear", "best_guess_label": "clear"},
    ]
    report = evaluate(rows, [(0, "smash"), (3, "lift"), (21, None)], 2)
    assert report["contacts"]["matched"] == 3
    assert report["matched_supported_labels"] == 2
    assert report["trajectory"]["macro_f1_present_classes"] == 0
    assert report["trajectory_with_pose_when_available"]["macro_f1_present_classes"] == 1
