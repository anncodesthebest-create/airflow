"""
AIRFLOW Initial Calibration Wizard (PySide6)
Guides first-time users through webcam selection, comfortable hand placement,
index/fist/palm verification, and adaptive sensitivity calibration.
"""

from __future__ import annotations

from PySide6.QtWidgets import QLabel, QPushButton, QVBoxLayout, QWizard, QWizardPage

from ..core.configuration import ConfigurationManager
from ..vision.calibration import CalibrationSession


class CalibrationWizard(QWizard):
    def __init__(self, config_manager: ConfigurationManager) -> None:
        super().__init__()
        self.config_manager = config_manager
        self.session = CalibrationSession()
        self.setWindowTitle("AIRFLOW — Setup & Hand Calibration")
        self.resize(560, 400)

        self.addPage(self._make_page("1. Local Camera & Privacy", "AIRFLOW processes all camera frames locally on your computer. No footage is ever recorded or uploaded."))
        self.addPage(self._make_page("2. Comfortable Hand Position", "Hold your hand comfortably in front of your webcam with your index finger raised to establish your neutral reference point."))
        self.addPage(self._make_page("3. Verify Gestures", "Practice Index Finger (Scroll), Closed Fist (Pause), Open Palm (Stop), and Pinch (Precision Mode)."))
        self.addPage(self._make_page("4. Save Adaptive Profile", "Your personalized sensitivity range is stored strictly locally in your user configuration folder."))

        self.finished.connect(self._on_finished)

    @staticmethod
    def _make_page(title: str, body: str) -> QWizardPage:
        page = QWizardPage()
        page.setTitle(title)
        layout = QVBoxLayout(page)
        label = QLabel(body)
        label.setWordWrap(True)
        layout.addWidget(label)
        return page

    def _on_finished(self, result: int) -> None:
        if result == QWizard.DialogCode.Accepted:
            self.config_manager.config.calibration = self.session.compute_calibration()
            self.config_manager.save()
