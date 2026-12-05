"""
AIRFLOW Native Desktop Dashboard (PySide6)
Provides HOME, GESTURE STUDIO, SCROLL SETTINGS, CAMERA SETTINGS, APPEARANCE,
and SYSTEM SETTINGS tabs with live telemetry and local persistence.
"""

from __future__ import annotations

from typing import Callable

from PySide6.QtCore import Qt
from PySide6.QtWidgets import (
    QCheckBox,
    QComboBox,
    QFormLayout,
    QHBoxLayout,
    QLabel,
    QMainWindow,
    QPushButton,
    QSlider,
    QTabWidget,
    QVBoxLayout,
    QWidget,
)

from ..background.tracking_worker import TrackingTelemetry
from ..core.configuration import ConfigurationManager
from ..core.state_manager import StateManager, SystemState


class AirflowDashboard(QMainWindow):
    def __init__(
        self,
        config_manager: ConfigurationManager,
        state_manager: StateManager,
        on_toggle_overlay: Callable[[], None],
        on_pause_camera: Callable[[], None],
        on_resume_camera: Callable[[], None],
        on_open_calibration: Callable[[], None],
        on_apply_startup: Callable[[bool], bool],
    ) -> None:
        super().__init__()
        self.config_manager = config_manager
        self.state_manager = state_manager
        self.on_toggle_overlay = on_toggle_overlay
        self.on_pause_camera = on_pause_camera
        self.on_resume_camera = on_resume_camera
        self.on_open_calibration = on_open_calibration
        self.on_apply_startup = on_apply_startup

        self.setWindowTitle("AIRFLOW — Control Without Touch")
        self.resize(980, 660)

        tabs = QTabWidget(self)
        tabs.addTab(self._build_home_tab(), "Home")
        tabs.addTab(self._build_scroll_tab(), "Scroll Settings")
        tabs.addTab(self._build_camera_tab(), "Camera & Privacy")
        tabs.addTab(self._build_system_tab(), "Appearance & System")
        self.setCentralWidget(tabs)

    def _build_home_tab(self) -> QWidget:
        widget = QWidget()
        layout = QVBoxLayout(widget)
        layout.setContentsMargins(24, 24, 24, 24)
        layout.setSpacing(14)

        title = QLabel("AIRFLOW Touchless Control")
        title.setStyleSheet("font-size: 22px; font-weight: 700;")
        self.status_readout = QLabel("State: INITIALIZING  ·  Gesture: NONE  ·  0 fps  ·  0.0 ms")
        self.app_readout = QLabel("Active Application: desktop  ·  Profile: normal")

        controls = QHBoxLayout()
        start_btn = QPushButton("Resume Control")
        start_btn.clicked.connect(lambda: self.state_manager.transition(SystemState.ACTIVE, "Dashboard start", bypass_cooldown=True))
        stop_btn = QPushButton("Stop Control")
        stop_btn.clicked.connect(lambda: self.state_manager.emergency_stop("Dashboard stop"))
        overlay_btn = QPushButton("Show Floating Overlay")
        overlay_btn.clicked.connect(self.on_toggle_overlay)
        cal_btn = QPushButton("Recalibrate Hand")
        cal_btn.clicked.connect(self.on_open_calibration)

        for b in (start_btn, stop_btn, overlay_btn, cal_btn):
            controls.addWidget(b)

        layout.addWidget(title)
        layout.addWidget(self.status_readout)
        layout.addWidget(self.app_readout)
        layout.addLayout(controls)
        layout.addStretch()
        return widget

    def _build_scroll_tab(self) -> QWidget:
        widget = QWidget()
        form = QFormLayout(widget)
        form.setContentsMargins(24, 24, 24, 24)

        profile_box = QComboBox()
        profile_box.addItems(["precision", "normal", "fast"])
        profile_box.setCurrentText(self.config_manager.config.active_profile)
        profile_box.currentTextChanged.connect(self._set_profile)
        form.addRow("Active Scrolling Profile", profile_box)

        sens_slider = QSlider(Qt.Orientation.Horizontal)
        sens_slider.setRange(30, 220)
        sens_slider.setValue(int(self.config_manager.get_active_scroll_profile().sensitivity * 100))
        sens_slider.valueChanged.connect(self._set_sensitivity)
        form.addRow("Sensitivity Multiplier", sens_slider)

        adaptive_cb = QCheckBox("Use calibrated adaptive sensitivity")
        adaptive_cb.setChecked(self.config_manager.config.adaptive_sensitivity)
        adaptive_cb.toggled.connect(self._toggle_adaptive)
        form.addRow(adaptive_cb)

        return widget

    def _build_camera_tab(self) -> QWidget:
        widget = QWidget()
        layout = QVBoxLayout(widget)
        layout.setContentsMargins(24, 24, 24, 24)

        privacy = QLabel(
            "Local Processing Guarantee: All webcam frames are processed in RAM on your device. "
            "No video is recorded, saved, or uploaded."
        )
        privacy.setWordWrap(True)

        row = QHBoxLayout()
        pause_btn = QPushButton("Stop Camera (Privacy Shutdown)")
        pause_btn.clicked.connect(self.on_pause_camera)
        resume_btn = QPushButton("Resume Camera")
        resume_btn.clicked.connect(self.on_resume_camera)
        row.addWidget(pause_btn)
        row.addWidget(resume_btn)

        layout.addWidget(privacy)
        layout.addLayout(row)
        layout.addStretch()
        return widget

    def _build_system_tab(self) -> QWidget:
        widget = QWidget()
        form = QFormLayout(widget)
        form.setContentsMargins(24, 24, 24, 24)

        startup_cb = QCheckBox("Launch AIRFLOW automatically when Windows starts")
        startup_cb.setChecked(self.config_manager.config.system.launch_on_startup)
        startup_cb.toggled.connect(self._toggle_startup)
        form.addRow(startup_cb)

        compact_cb = QCheckBox("Use compact floating overlay indicator")
        compact_cb.setChecked(self.config_manager.config.overlay.compact_mode)
        compact_cb.toggled.connect(self._toggle_compact)
        form.addRow(compact_cb)

        return widget

    def _set_profile(self, name: str) -> None:
        self.config_manager.config.active_profile = name
        self.config_manager.save()

    def _set_sensitivity(self, value: int) -> None:
        profile = self.config_manager.get_active_scroll_profile()
        profile.sensitivity = round(value / 100.0, 2)
        self.config_manager.save()

    def _toggle_adaptive(self, checked: bool) -> None:
        self.config_manager.config.adaptive_sensitivity = checked
        self.config_manager.save()

    def _toggle_startup(self, checked: bool) -> None:
        self.config_manager.config.system.launch_on_startup = checked
        self.on_apply_startup(checked)
        self.config_manager.save()

    def _toggle_compact(self, checked: bool) -> None:
        self.config_manager.config.overlay.compact_mode = checked
        self.config_manager.save()

    def update_telemetry(self, telemetry: TrackingTelemetry) -> None:
        self.status_readout.setText(
            f"State: {telemetry.state.value}  ·  Gesture: {telemetry.gesture.value}  ·  "
            f"{telemetry.fps:.1f} fps  ·  {telemetry.latency_ms:.1f} ms"
        )
        self.app_readout.setText(
            f"Active Application: {telemetry.active_app}  ·  Profile: {telemetry.active_profile}"
        )
