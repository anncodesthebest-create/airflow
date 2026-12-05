import unittest

from airflow.control.scroll_engine import AdaptiveScrollEngine
from airflow.core.configuration import ScrollProfileSettings


class TestAdaptiveScrollEngine(unittest.TestCase):
    def test_dead_zone_prevents_unwanted_scrolling(self) -> None:
        engine = AdaptiveScrollEngine(ScrollProfileSettings(dead_zone=0.04))
        engine.set_anchor(0.50, 0.50, now=1.0)

        # Small jitter within dead zone produces zero scroll delta
        out = engine.update(0.50, 0.48, now=1.033)
        self.assertTrue(out.in_dead_zone)
        self.assertEqual(out.delta_y, 0.0)

    def test_upward_and_downward_scroll_direction_and_acceleration(self) -> None:
        engine = AdaptiveScrollEngine(ScrollProfileSettings(dead_zone=0.03, max_speed=20.0))
        engine.set_anchor(0.50, 0.50, now=1.0)

        # Move index finger UP (y decreases from 0.50 -> 0.36) => positive delta_y (scroll up)
        out1 = engine.update(0.50, 0.42, now=1.04)
        out2 = engine.update(0.50, 0.34, now=1.08)
        self.assertGreater(out1.delta_y, 0.0)
        self.assertGreater(out2.delta_y, out1.delta_y)

        # Stop immediately resets velocity to zero
        stopped = engine.stop_immediately()
        self.assertEqual(stopped.delta_y, 0.0)
        self.assertEqual(stopped.velocity_y, 0.0)

        # Move index finger DOWN (y increases from 0.50 -> 0.68) => negative delta_y (scroll down)
        engine.set_anchor(0.50, 0.50, now=2.0)
        down1 = engine.update(0.50, 0.60, now=2.04)
        down2 = engine.update(0.50, 0.68, now=2.08)
        self.assertLess(down1.delta_y, 0.0)
        self.assertLess(down2.delta_y, down1.delta_y)

    def test_jump_guard_blocks_teleportation_spikes(self) -> None:
        engine = AdaptiveScrollEngine()
        engine.set_anchor(0.50, 0.50, now=1.0)
        # Sudden 0.45 jump in 1 frame must be rejected cleanly
        out = engine.update(0.50, 0.05, now=1.033)
        self.assertEqual(out.delta_y, 0.0)

    def test_precision_mode_reduces_speed(self) -> None:
        normal_engine = AdaptiveScrollEngine()
        precision_engine = AdaptiveScrollEngine()
        normal_engine.set_anchor(0.5, 0.5, now=1.0)
        precision_engine.set_anchor(0.5, 0.5, now=1.0)

        normal_out = normal_engine.update(0.5, 0.35, now=1.05, precision_multiplier=1.0)
        prec_out = precision_engine.update(0.5, 0.35, now=1.05, precision_multiplier=0.45)
        self.assertLess(abs(prec_out.delta_y), abs(normal_out.delta_y))


if __name__ == "__main__":
    unittest.main()
