"""
AIRFLOW Windows System Tray Integration
Keeps AIRFLOW operational in the background when the overlay or dashboard is
hidden, with distinct actions for hiding UI, pausing gesture control, stopping
the camera, and exiting completely.
"""

from __future__ import annotations

from typing import Callable

from PySide6.QtGui import QAction, QColor, QIcon, QPainter, QPixmap
from PySide6.QtWidgets import QMenu, QSystemTrayIcon


def _create_airflow_icon() -> QIcon:
    pixmap = QPixmap(64, 64)
    pixmap.fill(QColor(0, 0, 0, 0))
    painter = QPainter(pixmap)
    painter.setRenderHint(QPainter.RenderHint.Antialiasing)
    painter.setBrush(QColor("#131822"))
    painter.setPen(QColor("#3B82F6"))
    painter.drawRoundedRect(4, 4, 56, 56, 14, 14)
    painter.setPen(QColor("#F8FAFC"))
    painter.drawText(pixmap.rect(), 0x0084, "AF")
    painter.end()
    return QIcon(pixmap)


class AirflowSystemTray(QSystemTrayIcon):
    def __init__(
        self,
        on_open_dashboard: Callable[[], None],
        on_toggle_overlay: Callable[[], None],
        on_toggle_control: Callable[[], None],
        on_pause_camera: Callable[[], None],
        on_exit: Callable[[], None],
    ) -> None:
        super().__init__(_create_airflow_icon())
        self.setToolTip("AIRFLOW — Control Without Touch")

        menu = QMenu()
        open_action = QAction("Open Dashboard", menu)
        open_action.triggered.connect(on_open_dashboard)
        menu.addAction(open_action)

        overlay_action = QAction("Show / Hide Floating Overlay", menu)
        overlay_action.triggered.connect(on_toggle_overlay)
        menu.addAction(overlay_action)

        menu.addSeparator()

        control_action = QAction("Pause / Resume Gesture Control", menu)
        control_action.triggered.connect(on_toggle_control)
        menu.addAction(control_action)

        cam_action = QAction("Stop Camera (Privacy Mode)", menu)
        cam_action.triggered.connect(on_pause_camera)
        menu.addAction(cam_action)

        menu.addSeparator()

        exit_action = QAction("Exit AIRFLOW Completely", menu)
        exit_action.triggered.connect(on_exit)
        menu.addAction(exit_action)

        self.setContextMenu(menu)
        self.activated.connect(lambda reason: on_open_dashboard() if reason == QSystemTrayIcon.ActivationReason.DoubleClick else None)
