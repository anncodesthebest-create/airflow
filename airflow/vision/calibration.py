"""
AIRFLOW Intelligent Calibration Engine
Learns comfortable neutral fingertip elevation and natural vertical movement span
locally in memory without storing any personal imagery or biometric identifiers.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import List

from ..core.configuration import CalibrationData


@dataclass
class CalibrationSession:
    neutral_samples_y: List[float] = field(default_factory=list)
    range_samples_y: List[float] = field(default_factory=list)
    pinch_samples: List[float] = field(default_factory=list)

    def record_neutral(self, index_y: float) -> None:
        self.neutral_samples_y.append(float(index_y))

    def record_movement(self, index_y: float) -> None:
        self.range_samples_y.append(float(index_y))

    def record_pinch(self, pinch_distance_norm: float) -> None:
        self.pinch_samples.append(float(pinch_distance_norm))

    def compute_calibration(self) -> CalibrationData:
        neutral_y = (
            sum(self.neutral_samples_y) / len(self.neutral_samples_y)
            if self.neutral_samples_y
            else 0.52
        )
        if len(self.range_samples_y) >= 4:
            span = max(0.14, min(0.55, max(self.range_samples_y) - min(self.range_samples_y)))
        else:
            span = 0.28

        # Adaptive scale normalizes user's comfortable travel span against a 0.28 baseline
        adaptive_scale = round(max(0.65, min(1.65, 0.28 / span)), 3)

        if self.pinch_samples:
            avg_pinch = sum(self.pinch_samples) / len(self.pinch_samples)
            pinch_threshold = round(max(0.22, min(0.45, avg_pinch * 1.35)), 3)
        else:
            pinch_threshold = 0.34

        return CalibrationData(
            completed=True,
            neutral_y=round(neutral_y, 4),
            movement_span=round(span, 4),
            pinch_threshold=pinch_threshold,
            adaptive_scale=adaptive_scale,
        )
