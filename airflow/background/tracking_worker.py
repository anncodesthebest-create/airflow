"""
AIRFLOW Tracking & Control Worker
Consumes the latest frame from CameraWorker (never processing the same frame
twice), runs MediaPipe hand detection, temporal gesture classification, FSM
state transitions, and Win32 adaptive scrolling.
"""

from __future__ import annotations

import threading
import time
from dataclasses import dataclass
from typing import Callable, Optional

from ..control.gesture_mapper import ActionType, GestureMapper
from ..control.input_controller import WindowsInputController
from ..control.scroll_engine import AdaptiveScrollEngine, ScrollOutput
from ..core.configuration import ConfigurationManager
from ..core.state_manager import StateManager, SystemState
from ..vision.gesture_classifier import GestureClassification, GestureType, TemporalGestureClassifier
from ..vision.hand_tracker import HandTracker
from ..vision.landmark_processor import LandmarkProcessor, ProcessedHand
from .camera_worker import CameraWorker


@dataclass(frozen=True)
class TrackingTelemetry:
    state: SystemState
    hand_detected: bool
    handedness: str
    gesture: GestureType
    hold_progress: float
    scroll: ScrollOutput
    fps: float
    latency_ms: float
    active_app: str
    active_profile: str


class TrackingWorker(threading.Thread):
    def __init__(
        self,
        camera_worker: CameraWorker,
        config_manager: ConfigurationManager,
        state_manager: StateManager,
        on_telemetry: Optional[Callable[[TrackingTelemetry], None]] = None,
    ) -> None:
        super().__init__(name="AirflowTrackingWorker", daemon=True)
        self.camera_worker = camera_worker
        self.config_manager = config_manager
        self.state_manager = state_manager
        self.on_telemetry = on_telemetry

        cfg = config_manager.config
        self.tracker = HandTracker(
            min_detection_confidence=cfg.camera.min_detection_confidence,
            min_tracking_confidence=cfg.camera.min_tracking_confidence,
        )
        self.processor = LandmarkProcessor(smoothing_alpha=0.42)
        self.classifier = TemporalGestureClassifier(
            window_size=5,
            min_confidence=cfg.camera.min_tracking_confidence,
            pinch_threshold=cfg.calibration.pinch_threshold,
            open_palm_hold_seconds=cfg.system.open_palm_hold_ms / 1000.0,
        )
        self.scroll_engine = AdaptiveScrollEngine(config_manager.get_active_scroll_profile())
        self.input_controller = WindowsInputController(
            manual_override_pause_ms=cfg.system.manual_override_pause_ms
        )
        self.gesture_mapper = GestureMapper(cfg.gesture_bindings)

        self._stop_event = threading.Event()
        self._last_frame_id = -1
        self._missing_hand_frames = 0
        self._last_app_check = 0.0
        self._cached_app = "desktop"

    def stop(self) -> None:
        self._stop_event.set()
        self.scroll_engine.stop_immediately()
        self.input_controller.reset_accumulators()
        self.tracker.close()

    def run(self) -> None:
        while not self._stop_event.is_set():
            packet = self.camera_worker.consume_latest_frame(self._last_frame_id)
            if packet is None:
                time.sleep(0.005)
                continue

            self._last_frame_id = packet.frame_id
            now = packet.timestamp
            cfg = self.config_manager.config

            # Refresh foreground process every 0.4s for application-specific scroll profiles
            if now - self._last_app_check > 0.4:
                self._cached_app = self.input_controller.get_foreground_process_name() or "desktop"
                self._last_app_check = now

            profile = self.config_manager.get_active_scroll_profile(self._cached_app)
            adaptive_scale = cfg.calibration.adaptive_scale if cfg.adaptive_sensitivity else 1.0
            self.scroll_engine.set_profile(profile, adaptive_scale=adaptive_scale, invert_scroll=cfg.invert_scroll)

            detection = self.tracker.detect(packet.frame)
            latency_ms = detection.inference_ms if detection else 0.0
            processed: Optional[ProcessedHand] = None
            if detection is not None:
                processed = self.processor.process(
                    detection.landmarks,
                    handedness=detection.handedness,
                    confidence=detection.confidence,
                    mirrored=cfg.camera.mirror,
                )
                self._missing_hand_frames = 0
            else:
                self._missing_hand_frames += 1
                # Intelligent Tracking Recovery: stop scrolling immediately when hand disappears
                if self._missing_hand_frames == 1:
                    self.scroll_engine.stop_immediately()
                    self.input_controller.reset_accumulators()
                if self._missing_hand_frames == 6:
                    self.processor.reset()
                    if self.state_manager.state == SystemState.SCROLLING:
                        self.state_manager.transition(SystemState.ACTIVE, "Hand left frame", bypass_cooldown=True, now=now)

            classification: GestureClassification = self.classifier.update(processed, now=now)
            scroll_out = self._dispatch_gesture(processed, classification, now)

            if self.on_telemetry:
                self.on_telemetry(
                    TrackingTelemetry(
                        state=self.state_manager.state,
                        hand_detected=processed is not None,
                        handedness=processed.handedness if processed else "None",
                        gesture=classification.stable_gesture,
                        hold_progress=classification.hold_progress,
                        scroll=scroll_out,
                        fps=self.camera_worker.measured_fps,
                        latency_ms=round(latency_ms, 1),
                        active_app=self._cached_app,
                        active_profile=cfg.active_profile,
                    )
                )

    def _dispatch_gesture(
        self,
        hand: Optional[ProcessedHand],
        classification: GestureClassification,
        now: float,
    ) -> ScrollOutput:
        zero_out = ScrollOutput(0.0, 0.0, 0.0, 0.0, True, 0.0, 0.0)
        if hand is None:
            return zero_out

        gesture = classification.stable_gesture
        binding = self.gesture_mapper.resolve(gesture)
        state = self.state_manager.state

        if binding.action == ActionType.STOP_CONTROL and classification.hold_completed:
            self.scroll_engine.stop_immediately()
            self.input_controller.reset_accumulators()
            if state != SystemState.STOPPED:
                self.state_manager.transition(SystemState.STOPPED, "Open palm stop gesture", bypass_cooldown=True, now=now)
            return zero_out

        if state == SystemState.STOPPED:
            # Remain stopped until explicit keyboard shortcut or intentional activation
            return zero_out

        if binding.action == ActionType.PAUSE_SCROLL:
            self.scroll_engine.stop_immediately()
            self.input_controller.reset_accumulators()
            if state in (SystemState.ACTIVE, SystemState.SCROLLING):
                self.state_manager.transition(SystemState.PAUSED, "Closed fist pause", bypass_cooldown=True, now=now)
            return zero_out

        if binding.action in (ActionType.SCROLL_VERTICAL, ActionType.PRECISION_SCROLL, ActionType.SCROLL_HORIZONTAL):
            if state in (SystemState.READY, SystemState.PAUSED):
                self.state_manager.transition(SystemState.ACTIVE, f"Activated via {gesture.value}", now=now)
            if self.state_manager.state == SystemState.ACTIVE:
                self.state_manager.transition(SystemState.SCROLLING, f"Scrolling via {gesture.value}", now=now)
                self.scroll_engine.set_anchor(hand.index_tip[0], hand.index_tip[1], now)

            if self.state_manager.state == SystemState.SCROLLING:
                precision_mult = 0.45 if binding.action == ActionType.PRECISION_SCROLL else binding.sensitivity
                horizontal = binding.action == ActionType.SCROLL_HORIZONTAL and self.config_manager.config.horizontal_scroll_enabled
                scroll_out = self.scroll_engine.update(
                    hand.index_tip[0],
                    hand.index_tip[1],
                    now,
                    precision_multiplier=precision_mult,
                    horizontal_mode=horizontal,
                )
                if scroll_out.delta_y != 0.0:
                    self.input_controller.scroll_vertical(scroll_out.delta_y)
                if scroll_out.delta_x != 0.0:
                    self.input_controller.scroll_horizontal(scroll_out.delta_x)
                return scroll_out

        return zero_out
