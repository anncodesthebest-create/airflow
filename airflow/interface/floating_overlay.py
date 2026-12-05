"""
AIRFLOW Translucent Floating Overlay (PySide6)
- Always-on-top, frameless, translucent frosted charcoal glass panel
- WindowDoesNotAcceptFocus ensures it NEVER steals focus from active apps
- Intelligent auto-hide with smooth opacity fade animation
- Multi-monitor clamping and position persistence across sessions
- Compact status indicator mode
"""

from __future__ import annotations

from PySide6.QtCore import QPoint, QPropertyAnimation, QTimer, Qt
from PySide6.QtGui import QGuiApplication, QMouseEvent
from PySide6.QtWidgets import QHBoxLayout, QLabel, QVBoxLayout, QWidget

from ..background.tracking_worker import TrackingTelemetry
from ..core.configuration import ConfigurationManager
from ..core.state_manager import StateManager, SystemState


STATE_LABELS = {
    SystemState.INITIALIZING: ("INITIALIZING", "#94A3B8"),
    SystemState.READY: ("READY", "#60A5FA"),
    SystemState.ACTIVE: ("ACTIVE", "#22C55E"),
    SystemState.SCROLLING: ("SCROLLING", "#3B82F6"),
    SystemState.PAUSED: ("PAUSED", "#F59E0B"),
    SystemState.STOPPED: ("STOPPED", "#64748B"),
    SystemState.CAMERA_UNAVAILABLE: ("CAMERA DISCONNECTED", "#EF4444"),
    SystemState.ERROR: ("ERROR", "#EF4444"),
}


class FloatingOverlay(QWidget):
    def __init__(self, config_manager: ConfigurationManager, state_manager: StateManager) -> None:
        super().__init__(None)
        self.config_manager = config_manager
        self.state_manager = state_manager
        self._drag_offset: QPoint | None = None
        self._last_gesture = None

        self.setWindowFlags(
            Qt.WindowType.FramelessWindowHint
            | Qt.WindowType.WindowStaysOnTopHint
            | Qt.WindowType.Tool
            | Qt.WindowType.WindowDoesNotAcceptFocus
        )
        self.setAttribute(Qt.WidgetAttribute.WA_TranslucentBackground, True)
        self.setAttribute(Qt.WidgetAttribute.WA_ShowWithoutActivating, True)

        self._build_ui()
        self._fade_anim = QPropertyAnimation(self, b"windowOpacity")
        self._fade_anim.setDuration(260)

        self._hide_timer = QTimer(self)
        self._hide_timer.setSingleShot(True)
        self._hide_timer.timeout.connect(self._fade_out)

        self._restore_position_safely()

    def _build_ui(self) -> None:
        self.container = QWidget(self)
        self.container.setObjectName("AirflowOverlayCard")
        self.container.setStyleSheet(
            """
            #AirflowOverlayCard {
                background-color: rgba(18, 22, 30, 218);
                border: 1px solid rgba(148, 163, 184, 52);
                border-radius: 14px;
            }
            QLabel { color: #F1F5F9; font-family: 'Segoe UI'; }
            """
        )

        root = QVBoxLayout(self)
        root.setContentsMargins(0, 0, 0, 0)
        root.addWidget(self.container)

        layout = QVBoxLayout(self.container)
        layout.setContentsMargins(16, 12, 16, 12)
        layout.setSpacing(6)

        top_row = QHBoxLayout()
        self.brand_label = QLabel("AIRFLOW")
        self.brand_label.setStyleSheet("font-weight: 700; font-size: 12px; letter-spacing: 1.5px; color: #E2E8F0;")
        self.status_label = QLabel("INITIALIZING")
        self.status_label.setStyleSheet("font-weight: 600; font-size: 11px; color: #94A3B8;")
        top_row.addWidget(self.brand_label)
        top_row.addStretch()
        top_row.addWidget(self.status_label)

        self.meta_label = QLabel("Hand: Not detected  ·  Mode: Normal  ·  Camera: Local")
        self.meta_label.setStyleSheet("font-size: 11px; color: #94A3B8;")

        layout.addLayout(top_row)
        layout.addWidget(self.meta_label)
        self.setFixedWidth(310)

    def _restore_position_safely(self) -> None:
        """Multi-monitor safe positioning: clamps overlay onto a live screen if a display was unplugged."""
        ov = self.config_manager.config.overlay
        target = QPoint(ov.pos_x, ov.pos_y)
        screens = QGuiApplication.screens()
        inside_any = any(screen.availableGeometry().contains(target) for screen in screens)
        if not inside_any and screens:
            geo = screens[0].availableGeometry()
            target = QPoint(geo.right() - self.width() - 32, geo.top() + 32)
            ov.pos_x, ov.pos_y = target.x(), target.y()
        self.move(target)

    def reveal(self) -> None:
        ov = self.config_manager.config.overlay
        self._fade_anim.stop()
        if not self.isVisible():
            self.setWindowOpacity(0.0)
            self.show()
        self._fade_anim.setStartValue(self.windowOpacity())
        self._fade_anim.setEndValue(ov.opacity)
        self._fade_anim.start()
        self._hide_timer.start(int(ov.auto_hide_seconds * 1000))

    def _fade_out(self) -> None:
        self._fade_anim.stop()
        self._fade_anim.setStartValue(self.windowOpacity())
        self._fade_anim.setEndValue(0.0)
        self._fade_anim.start()

    def toggle_visibility(self) -> None:
        if self.windowOpacity() > 0.15:
            self._fade_out()
        else:
            self.reveal()

    def update_telemetry(self, telemetry: TrackingTelemetry) -> None:
        label, color = STATE_LABELS.get(telemetry.state, ("READY", "#94A3B8"))
        self.status_label.setText(label)
        self.status_label.setStyleSheet(f"font-weight: 600; font-size: 11px; color: {color};")

        compact = self.config_manager.config.overlay.compact_mode
        self.meta_label.setVisible(not compact)
        self.setFixedWidth(180 if compact else 310)

        hand_text = f"{telemetry.handedness} · {telemetry.gesture.value.replace('_', ' ').title()}" if telemetry.hand_detected else "Hand Not Detected"
        self.meta_label.setText(f"{hand_text}  ·  {telemetry.active_profile.title()}  ·  {telemetry.fps:.0f} fps")

        if telemetry.gesture != self._last_gesture and telemetry.hand_detected:
            self._last_gesture = telemetry.gesture
            self.reveal()

    def mousePressEvent(self, event: QMouseEvent) -> None:
        if event.button() == Qt.MouseButton.LeftButton:
            self._drag_offset = event.globalPosition().toPoint() - self.frameGeometry().topLeft()
            self._hide_timer.stop()

    def mouseMoveEvent(self, event: QMouseEvent) -> None:
        if self._drag_offset is not None:
            new_pos = event.globalPosition().toPoint() - self._drag_offset
            self.move(new_pos)

    def mouseReleaseEvent(self, event: QMouseEvent) -> None:
        if self._drag_offset is not None:
            self._drag_offset = None
            ov = self.config_manager.config.overlay
            ov.pos_x = self.x()
            ov.pos_y = self.y()
            self.config_manager.save()
            self.reveal()
