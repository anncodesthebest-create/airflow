import unittest

from airflow.core.state_manager import StateManager, SystemState


class TestStateManager(unittest.TestCase):
    def test_valid_lifecycle_transitions(self) -> None:
        sm = StateManager(cooldown_seconds=0.2)
        self.assertEqual(sm.state, SystemState.INITIALIZING)

        self.assertTrue(sm.transition(SystemState.READY, "Camera opened", now=1.0))
        self.assertEqual(sm.state, SystemState.READY)

        self.assertTrue(sm.transition(SystemState.ACTIVE, "Activated", now=1.3))
        self.assertEqual(sm.state, SystemState.ACTIVE)

        self.assertTrue(sm.transition(SystemState.SCROLLING, "Index up", now=1.6))
        self.assertEqual(sm.state, SystemState.SCROLLING)

        # Pause bypasses cooldown for instant safety response
        self.assertTrue(sm.transition(SystemState.PAUSED, "Closed fist", now=1.65))
        self.assertEqual(sm.state, SystemState.PAUSED)

        # Resume after cooldown
        self.assertTrue(sm.transition(SystemState.ACTIVE, "Index resumed", now=2.0))
        self.assertEqual(sm.state, SystemState.ACTIVE)

        # Stop bypasses cooldown
        self.assertTrue(sm.transition(SystemState.STOPPED, "Open palm", now=2.05))
        self.assertEqual(sm.state, SystemState.STOPPED)

    def test_rejects_invalid_and_unstable_transitions(self) -> None:
        sm = StateManager(cooldown_seconds=0.5)
        # Cannot jump directly from INITIALIZING to SCROLLING
        self.assertFalse(sm.transition(SystemState.SCROLLING, "Invalid jump", now=1.0))
        self.assertEqual(sm.state, SystemState.INITIALIZING)

        self.assertTrue(sm.transition(SystemState.READY, "Ready", now=1.0))
        # Cooldown blocks rapid flip into ACTIVE
        self.assertFalse(sm.transition(SystemState.ACTIVE, "Too fast", now=1.1))
        self.assertEqual(sm.state, SystemState.READY)

    def test_camera_disconnect_from_any_camera_state(self) -> None:
        sm = StateManager()
        sm.transition(SystemState.READY, "Ready", now=1.0)
        sm.transition(SystemState.ACTIVE, "Active", now=2.0)
        sm.transition(SystemState.SCROLLING, "Scrolling", now=3.0)

        self.assertTrue(sm.mark_camera_disconnected("USB unplugged", now=3.05))
        self.assertEqual(sm.state, SystemState.CAMERA_UNAVAILABLE)


if __name__ == "__main__":
    unittest.main()
