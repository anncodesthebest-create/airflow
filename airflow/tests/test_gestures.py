import unittest
from typing import List, Tuple

from airflow.vision.gesture_classifier import GestureType, TemporalGestureClassifier
from airflow.vision.landmark_processor import LandmarkProcessor

Landmark3D = Tuple[float, float, float]


def make_hand_landmarks(
    *,
    thumb: bool = False,
    index: bool = False,
    middle: bool = False,
    ring: bool = False,
    pinky: bool = False,
    pinch: bool = False,
) -> List[Landmark3D]:
    """Construct anatomically consistent 21-point normalized hand landmarks."""
    pts: List[Landmark3D] = [(0.5, 0.8, 0.0)] * 21
    # Wrist
    pts[0] = (0.50, 0.80, 0.0)
    # Knuckles (MCP)
    pts[5] = (0.44, 0.58, 0.0)   # Index MCP
    pts[9] = (0.50, 0.56, 0.0)   # Middle MCP
    pts[13] = (0.56, 0.58, 0.0)  # Ring MCP
    pts[17] = (0.62, 0.62, 0.0)  # Pinky MCP

    # Thumb
    pts[1] = (0.42, 0.74, 0.0)
    pts[2] = (0.38, 0.67, 0.0)
    if thumb:
        pts[3] = (0.31, 0.59, 0.0)
        pts[4] = (0.24, 0.48, 0.0)
    else:
        pts[3] = (0.45, 0.64, 0.0)
        pts[4] = (0.48, 0.63, 0.0)

    def set_finger(mcp_i: int, x: float, extended: bool) -> None:
        if extended:
            pts[mcp_i + 1] = (x, 0.45, 0.0)
            pts[mcp_i + 2] = (x, 0.36, 0.0)
            pts[mcp_i + 3] = (x, 0.25, 0.0)
        else:
            pts[mcp_i + 1] = (x, 0.64, 0.0)
            pts[mcp_i + 2] = (x, 0.68, 0.0)
            pts[mcp_i + 3] = (x, 0.70, 0.0)

    set_finger(5, 0.44, index)
    set_finger(9, 0.50, middle)
    set_finger(13, 0.56, ring)
    set_finger(17, 0.62, pinky)

    if pinch:
        pts[4] = (0.43, 0.44, 0.0)
        pts[8] = (0.44, 0.45, 0.0)
        pts[6] = (0.44, 0.50, 0.0)
        pts[7] = (0.44, 0.47, 0.0)

    return pts


class TestGestureClassifier(unittest.TestCase):
    def test_index_fist_palm_pinch_two_fingers_thumbs_up(self) -> None:
        proc = LandmarkProcessor(smoothing_alpha=1.0)
        clf = TemporalGestureClassifier(window_size=3, open_palm_hold_seconds=0.5)

        cases = [
            ("index", dict(index=True), GestureType.INDEX_SCROLL),
            ("fist", dict(), GestureType.CLOSED_FIST),
            ("palm", dict(thumb=True, index=True, middle=True, ring=True, pinky=True), GestureType.OPEN_PALM),
            ("pinch", dict(pinch=True), GestureType.PINCH),
            ("two", dict(index=True, middle=True), GestureType.TWO_FINGERS),
            ("thumbs_up", dict(thumb=True), GestureType.THUMBS_UP),
        ]

        ts = 1.0
        for name, kwargs, expected in cases:
            proc.reset()
            clf.reset()
            lms = make_hand_landmarks(**kwargs)
            hand = proc.process(lms, handedness="Right", confidence=0.95)
            result = None
            for _ in range(3):
                ts += 0.05
                result = clf.update(hand, now=ts)
            self.assertIsNotNone(result)
            self.assertEqual(result.stable_gesture, expected, f"Failed gesture case: {name}")

    def test_open_palm_requires_deliberate_hold(self) -> None:
        proc = LandmarkProcessor(smoothing_alpha=1.0)
        clf = TemporalGestureClassifier(window_size=3, open_palm_hold_seconds=0.6)
        hand = proc.process(
            make_hand_landmarks(thumb=True, index=True, middle=True, ring=True, pinky=True),
            confidence=0.95,
        )

        # Feed 3 frames within 0.1s -> recognized, but hold not yet completed
        r1 = clf.update(hand, now=1.00)
        r2 = clf.update(hand, now=1.05)
        r3 = clf.update(hand, now=1.10)
        self.assertEqual(r3.stable_gesture, GestureType.OPEN_PALM)
        self.assertFalse(r3.hold_completed)
        self.assertLess(r3.hold_progress, 1.0)

        # After 0.65s hold -> hold_completed becomes True
        r4 = clf.update(hand, now=1.75)
        self.assertTrue(r4.hold_completed)
        self.assertEqual(r4.hold_progress, 1.0)


if __name__ == "__main__":
    unittest.main()
