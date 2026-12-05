import React, { useEffect, useState } from 'react';
import { Check, Camera, Hand, Sliders, X } from 'lucide-react';
import {
  AirflowConfig,
  CalibrationConfig,
  GESTURE_LABELS,
  GestureType,
  TelemetrySnapshot,
} from '../types/airflow';
import { CameraOption } from '../hooks/useAirflowVision';

interface CalibrationWizardProps {
  open: boolean;
  onClose: () => void;
  config: AirflowConfig;
  cameras: CameraOption[];
  telemetry: TelemetrySnapshot;
  onSelectCamera: (deviceId: string) => void;
  onStartCamera: () => void;
  onSaveCalibration: (calibration: CalibrationConfig) => void;
}

export const CalibrationWizard: React.FC<CalibrationWizardProps> = ({
  open,
  onClose,
  config,
  cameras,
  telemetry,
  onSelectCamera,
  onStartCamera,
  onSaveCalibration,
}) => {
  const [step, setStep] = useState(1);
  const [neutralSamples, setNeutralSamples] = useState<number[]>([]);
  const [rangeSamples, setRangeSamples] = useState<number[]>([]);
  const [verifiedGestures, setVerifiedGestures] = useState<Record<string, boolean>>({
    INDEX_SCROLL: false,
    CLOSED_FIST: false,
    OPEN_PALM: false,
  });

  useEffect(() => {
    if (!open) return;
    if (step === 2 && telemetry.handDetected && telemetry.indexTip) {
      setNeutralSamples((prev) => (prev.length < 30 ? [...prev, telemetry.indexTip!.y] : prev));
    }
    if (step === 3 && telemetry.handDetected) {
      if (
        telemetry.gesture === GestureType.INDEX_SCROLL ||
        telemetry.gesture === GestureType.CLOSED_FIST ||
        telemetry.gesture === GestureType.OPEN_PALM
      ) {
        setVerifiedGestures((prev) => ({ ...prev, [telemetry.gesture]: true }));
      }
    }
    if (step === 4 && telemetry.handDetected && telemetry.indexTip) {
      setRangeSamples((prev) => (prev.length < 50 ? [...prev, telemetry.indexTip!.y] : prev));
    }
  }, [open, step, telemetry.handDetected, telemetry.indexTip, telemetry.gesture]);

  if (!open) return null;

  const computedNeutral =
    neutralSamples.length > 0
      ? neutralSamples.reduce((a, b) => a + b, 0) / neutralSamples.length
      : config.calibration.neutralY;

  const computedSpan =
    rangeSamples.length >= 6
      ? Math.max(0.14, Math.min(0.55, Math.max(...rangeSamples) - Math.min(...rangeSamples)))
      : 0.28;

  const computedScale = Math.round(Math.max(0.65, Math.min(1.65, 0.28 / computedSpan)) * 100) / 100;

  const handleFinish = () => {
    onSaveCalibration({
      completed: true,
      neutralY: Math.round(computedNeutral * 1000) / 1000,
      movementSpan: Math.round(computedSpan * 1000) / 1000,
      pinchThreshold: config.calibration.pinchThreshold,
      adaptiveScale: computedScale,
    });
    setStep(1);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Hand & Sensitivity Calibration
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Step {step} of 4 · Processed locally in memory — zero footage stored
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg transition-colors"
            aria-label="Close calibration wizard"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 min-h-[280px] flex flex-col justify-between gap-6">
          {step === 1 && (
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <Camera className="w-5 h-5 text-blue-500 mt-0.5 shrink-0" />
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    1. Select Webcam & Verify Local Access
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                    AIRFLOW runs MediaPipe hand landmarking directly on your device. Camera frames never leave your computer.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Input Camera
                </label>
                <select
                  value={config.camera.deviceId}
                  onChange={(e) => onSelectCamera(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
                >
                  <option value="">System Default Webcam</option>
                  {cameras.map((cam) => (
                    <option key={cam.deviceId} value={cam.deviceId}>
                      {cam.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-sm text-slate-600 dark:text-slate-300">
                  Camera Status:{' '}
                  <strong className={telemetry.cameraActive ? 'text-emerald-500' : 'text-amber-500'}>
                    {telemetry.cameraActive ? `Active (${telemetry.fps} fps)` : 'Not started'}
                  </strong>
                </span>
                {!telemetry.cameraActive && (
                  <button
                    type="button"
                    onClick={onStartCamera}
                    className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500 transition-colors"
                  >
                    Enable Local Camera
                  </button>
                )}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <Hand className="w-5 h-5 text-blue-500 mt-0.5 shrink-0" />
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    2. Establish Comfortable Neutral Position
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                    Rest your arm naturally and raise your index finger in front of the camera. Hold steady while AIRFLOW captures your neutral center.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Neutral anchor sampling</span>
                  <span className="font-mono tabular-nums">{Math.min(100, Math.round((neutralSamples.length / 30) * 100))}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-blue-500 transition-all duration-150"
                    style={{ width: `${Math.min(100, Math.round((neutralSamples.length / 30) * 100))}%` }}
                  />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                  {telemetry.handDetected
                    ? `Hand detected (${telemetry.handedness}) · Current Y: ${telemetry.indexTip ? telemetry.indexTip.y.toFixed(3) : '—'}`
                    : 'Bring your hand into camera view to sample automatically, or continue with ergonomic default.'}
                </p>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                3. Verify Core Gestures
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Perform each gesture naturally in front of your webcam. Live status:{' '}
                <span className="font-medium text-blue-500">{GESTURE_LABELS[telemetry.gesture]}</span>
              </p>

              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                {[
                  { key: 'INDEX_SCROLL', title: 'Index Finger Up', desc: 'Enters active scroll mode' },
                  { key: 'CLOSED_FIST', title: 'Closed Fist', desc: 'Immediately pauses all scrolling' },
                  { key: 'OPEN_PALM', title: 'Open Palm', desc: 'Stops gesture control after hold duration' },
                ].map((item) => {
                  const ok = verifiedGestures[item.key];
                  return (
                    <div key={item.key} className="flex items-center justify-between px-4 py-3 bg-slate-50/50 dark:bg-[#0B0E14]/50">
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{item.title}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{item.desc}</p>
                      </div>
                      <span
                        className={`flex items-center gap-1.5 text-xs font-medium ${
                          ok ? 'text-emerald-500' : 'text-slate-400'
                        }`}
                      >
                        {ok && <Check className="w-4 h-4" />}
                        {ok ? 'Verified' : 'Waiting'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <Sliders className="w-5 h-5 text-blue-500 mt-0.5 shrink-0" />
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    4. Adaptive Movement Range
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                    Gently move your index finger up and down through your comfortable travel range. AIRFLOW adapts sensitivity automatically without collecting any personal data.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-1">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Neutral Anchor Y</p>
                  <p className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100 mt-1">
                    {computedNeutral.toFixed(3)}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Travel Span</p>
                  <p className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100 mt-1">
                    {(computedSpan * 100).toFixed(1)}%
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Adaptive Scalar</p>
                  <p className="font-mono tabular-nums text-lg font-semibold text-blue-500 mt-1">
                    {computedScale.toFixed(2)}×
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Wizard Footer Actions */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => (step > 1 ? setStep(step - 1) : onClose())}
              className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              {step === 1 ? 'Cancel' : 'Back'}
            </button>

            <div className="flex items-center gap-3">
              {step < 4 ? (
                <button
                  type="button"
                  onClick={() => setStep(step + 1)}
                  className="px-5 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500 transition-colors"
                >
                  Continue
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinish}
                  className="px-5 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500 transition-colors"
                >
                  Save Local Calibration
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
