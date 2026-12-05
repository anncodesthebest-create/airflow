import React from 'react';
import { ShieldCheck, Video, VideoOff, RotateCcw, Sun, Moon } from 'lucide-react';
import {
  ACTION_LABELS,
  ActionType,
  AirflowConfig,
  GESTURE_LABELS,
  GestureType,
  ScrollProfileKey,
  TelemetrySnapshot,
} from '../types/airflow';
import { CameraOption } from '../hooks/useAirflowVision';

interface SettingsPanelsProps {
  section: 'gestures' | 'scroll' | 'camera' | 'appearance' | 'system';
  config: AirflowConfig;
  telemetry: TelemetrySnapshot;
  cameras: CameraOption[];
  onUpdateConfig: (updater: (prev: AirflowConfig) => AirflowConfig) => void;
  onStartCamera: () => void;
  onStopCamera: () => void;
  onOpenCalibration: () => void;
  onResetOverlayPosition: () => void;
  onRevealOverlay: () => void;
}

const ALL_GESTURES: Exclude<GestureType, GestureType.NONE>[] = [
  GestureType.INDEX_SCROLL,
  GestureType.CLOSED_FIST,
  GestureType.OPEN_PALM,
  GestureType.PINCH,
  GestureType.TWO_FINGERS,
  GestureType.THUMBS_UP,
];

const GESTURE_DESCRIPTIONS: Record<Exclude<GestureType, GestureType.NONE>, string> = {
  [GestureType.INDEX_SCROLL]: 'Raise only index finger to establish neutral anchor and scroll up or down.',
  [GestureType.CLOSED_FIST]: 'Close all fingers into a fist to halt scrolling instantaneously.',
  [GestureType.OPEN_PALM]: 'Extend all five fingers and hold briefly to stop gesture control.',
  [GestureType.PINCH]: 'Bring thumb and index tips together for fine-grained precision navigation.',
  [GestureType.TWO_FINGERS]: 'Extend index and middle fingers to glide horizontally across wide layouts.',
  [GestureType.THUMBS_UP]: 'Extend thumb upward to display quick status or invoke a custom action.',
};

const ALL_ACTIONS: ActionType[] = [
  ActionType.SCROLL_VERTICAL,
  ActionType.PRECISION_SCROLL,
  ActionType.SCROLL_HORIZONTAL,
  ActionType.PAUSE_SCROLL,
  ActionType.STOP_CONTROL,
  ActionType.SHOW_STATUS,
  ActionType.TOGGLE_OVERLAY,
  ActionType.CYCLE_PROFILE,
  ActionType.NONE,
];

export const SettingsPanels: React.FC<SettingsPanelsProps> = ({
  section,
  config,
  telemetry,
  cameras,
  onUpdateConfig,
  onStartCamera,
  onStopCamera,
  onOpenCalibration,
  onResetOverlayPosition,
  onRevealOverlay,
}) => {
  if (section === 'gestures') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
              Gesture Studio
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Enable, disable, reassign, and tune recognition sensitivity for every hand gesture independently.
            </p>
          </div>
          <div className="text-sm text-slate-600 dark:text-slate-300 whitespace-nowrap">
            Live Recognition:{' '}
            <span className="font-semibold text-blue-600 dark:text-blue-400">
              {telemetry.handDetected ? GESTURE_LABELS[telemetry.gesture] : 'No hand in frame'}
            </span>
            {telemetry.handDetected && (
              <span className="font-mono tabular-nums text-xs text-slate-500 ml-2">
                {telemetry.confidence}%
              </span>
            )}
          </div>
        </div>

        {/* Finger extension state readout for Gesture Training */}
        <div className="p-4 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Live 21-Landmark Finger Extension Trainer
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Hold a pose in front of your webcam to verify each finger extension channel in real time.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono">
            {(['thumb', 'index', 'middle', 'ring', 'pinky'] as const).map((finger) => {
              const up = telemetry.fingerStates?.[finger] ?? false;
              return (
                <div key={finger} className="flex flex-col items-center gap-1">
                  <span
                    className={`w-2.5 h-6 rounded-xs transition-colors ${
                      up ? 'bg-blue-500' : 'bg-slate-200 dark:bg-slate-800'
                    }`}
                  />
                  <span className="capitalize text-[11px] text-slate-500 dark:text-slate-400">{finger}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Configurable gesture binding table */}
        <div className="rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 font-medium">Gesture</th>
                <th className="py-3 px-4 font-medium">Assigned Action</th>
                <th className="py-3 px-4 font-medium">Sensitivity</th>
                <th className="py-3 px-4 font-medium text-right">Enabled</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
              {ALL_GESTURES.map((g) => {
                const binding = config.gestureBindings[g];
                const isLive = telemetry.handDetected && telemetry.gesture === g;
                return (
                  <tr
                    key={g}
                    className={isLive ? 'bg-blue-500/[0.06]' : 'hover:bg-slate-50/70 dark:hover:bg-white/[0.02]'}
                  >
                    <td className="py-3.5 px-4 max-w-xs">
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        {GESTURE_LABELS[g]}
                        {isLive && (
                          <span className="ml-2 text-xs font-normal text-blue-500">· Detected</span>
                        )}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {GESTURE_DESCRIPTIONS[g]}
                      </p>
                    </td>
                    <td className="py-3.5 px-4">
                      <select
                        value={binding.action}
                        onChange={(e) => {
                          const action = e.target.value as ActionType;
                          onUpdateConfig((prev) => ({
                            ...prev,
                            gestureBindings: {
                              ...prev.gestureBindings,
                              [g]: { ...prev.gestureBindings[g], action },
                            },
                          }));
                        }}
                        className="px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                      >
                        {ALL_ACTIONS.map((act) => (
                          <option key={act} value={act}>
                            {ACTION_LABELS[act]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3.5 px-4 min-w-[160px]">
                      <div className="flex items-center gap-2.5">
                        <input
                          type="range"
                          min={0.3}
                          max={1.8}
                          step={0.05}
                          value={binding.sensitivity}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            onUpdateConfig((prev) => ({
                              ...prev,
                              gestureBindings: {
                                ...prev.gestureBindings,
                                [g]: { ...prev.gestureBindings[g], sensitivity: val },
                              },
                            }));
                          }}
                          className="w-24 accent-blue-500"
                        />
                        <span className="font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 w-10">
                          {binding.sensitivity.toFixed(2)}×
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={binding.enabled}
                        onClick={() =>
                          onUpdateConfig((prev) => ({
                            ...prev,
                            gestureBindings: {
                              ...prev.gestureBindings,
                              [g]: { ...prev.gestureBindings[g], enabled: !prev.gestureBindings[g].enabled },
                            },
                          }))
                        }
                        className={`inline-flex items-center w-10 h-5 rounded-full transition-colors p-0.5 ${
                          binding.enabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded-full bg-white transition-transform ${
                            binding.enabled ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (section === 'scroll') {
    const activeKey = config.activeProfile;
    const p = config.scrollProfiles[activeKey];
    const updateProfileField = (field: keyof typeof p, value: number) => {
      onUpdateConfig((prev) => ({
        ...prev,
        scrollProfiles: {
          ...prev.scrollProfiles,
          [activeKey]: {
            ...prev.scrollProfiles[activeKey],
            [field]: value,
          },
        },
      }));
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
              Adaptive Scroll Engine Settings
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Configure Precision, Normal, and Fast kinematic profiles plus per-application scroll overrides.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#131822] border border-slate-200 dark:border-slate-800">
            {(['precision', 'normal', 'fast'] as ScrollProfileKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => onUpdateConfig((prev) => ({ ...prev, activeProfile: key }))}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                  activeKey === key
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {key} Mode
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Kinematic sliders */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 space-y-5">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 capitalize">
              {activeKey} Profile Kinematics
            </h3>

            {[
              { label: 'Scroll Sensitivity', field: 'sensitivity' as const, min: 0.3, max: 2.4, step: 0.05, suffix: '×' },
              { label: 'Maximum Speed', field: 'maxSpeed' as const, min: 5, max: 50, step: 1, suffix: ' px/f' },
              { label: 'Smooth Acceleration', field: 'acceleration' as const, min: 0.08, max: 0.6, step: 0.02, suffix: '' },
              { label: 'Smooth Deceleration', field: 'deceleration' as const, min: 0.08, max: 0.6, step: 0.02, suffix: '' },
              { label: 'Stationary Dead Zone', field: 'deadZone' as const, min: 0.015, max: 0.07, step: 0.002, suffix: '' },
            ].map((ctrl) => (
              <div key={ctrl.field} className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-700 dark:text-slate-300 font-medium">{ctrl.label}</span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {p[ctrl.field].toFixed(ctrl.step < 0.01 ? 3 : ctrl.step < 1 ? 2 : 0)}
                    {ctrl.suffix}
                  </span>
                </div>
                <input
                  type="range"
                  min={ctrl.min}
                  max={ctrl.max}
                  step={ctrl.step}
                  value={p[ctrl.field]}
                  onChange={(e) => updateProfileField(ctrl.field, parseFloat(e.target.value))}
                  className="w-full accent-blue-500"
                />
              </div>
            ))}
          </div>

          {/* Behavioral options & Application-Specific Profiles */}
          <div className="space-y-5">
            <div className="p-5 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 space-y-4">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Adaptive Controls
              </h3>

              {[
                {
                  label: 'Adaptive Sensitivity Calibration',
                  desc: `Applies your locally calibrated movement scalar (${config.calibration.adaptiveScale.toFixed(2)}×).`,
                  checked: config.adaptiveSensitivity,
                  onToggle: () => onUpdateConfig((prev) => ({ ...prev, adaptiveSensitivity: !prev.adaptiveSensitivity })),
                },
                {
                  label: 'Two-Finger Horizontal Scroll',
                  desc: 'Allow index + middle finger horizontal gliding on wide pages and sheets.',
                  checked: config.horizontalScrollEnabled,
                  onToggle: () => onUpdateConfig((prev) => ({ ...prev, horizontalScrollEnabled: !prev.horizontalScrollEnabled })),
                },
                {
                  label: 'Invert Scroll Direction',
                  desc: 'Reverse vertical scroll axis (natural touchpad direction).',
                  checked: config.invertScroll,
                  onToggle: () => onUpdateConfig((prev) => ({ ...prev, invertScroll: !prev.invertScroll })),
                },
                {
                  label: 'Application-Specific Profiles',
                  desc: 'Automatically switch profiles based on the focused application.',
                  checked: config.appSpecificProfilesEnabled,
                  onToggle: () => onUpdateConfig((prev) => ({ ...prev, appSpecificProfilesEnabled: !prev.appSpecificProfilesEnabled })),
                },
              ].map((item) => (
                <div key={item.label} className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{item.label}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{item.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={item.onToggle}
                    className="mt-1 h-4 w-4 accent-blue-600 rounded"
                  />
                </div>
              ))}
            </div>

            <div className="p-5 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Application Profile Rules
              </h3>
              <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {Object.entries(config.appProfiles).map(([appName, prof]) => (
                  <div key={appName} className="py-2 flex items-center justify-between text-xs">
                    <span className="text-slate-700 dark:text-slate-300">{appName}</span>
                    <select
                      value={prof}
                      onChange={(e) => {
                        const nextProf = e.target.value as ScrollProfileKey;
                        onUpdateConfig((prev) => ({
                          ...prev,
                          appProfiles: { ...prev.appProfiles, [appName]: nextProf },
                        }));
                      }}
                      className="px-2 py-1 rounded-md bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 capitalize"
                    >
                      <option value="precision">Precision</option>
                      <option value="normal">Normal</option>
                      <option value="fast">Fast</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'camera') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
              Camera & Privacy Controls
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Configure local webcam capture, mirroring, handedness, and hardware camera shutdown.
            </p>
          </div>
          <div className="flex items-center gap-3">
            {telemetry.cameraActive ? (
              <button
                type="button"
                onClick={onStopCamera}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-rose-600 text-white hover:bg-rose-500 transition-colors whitespace-nowrap"
              >
                <VideoOff className="w-4 h-4" />
                <span>Stop Camera (Privacy)</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartCamera}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500 transition-colors whitespace-nowrap"
              >
                <Video className="w-4 h-4" />
                <span>Start Local Camera</span>
              </button>
            )}
          </div>
        </div>

        {/* Local privacy guarantee */}
        <div className="p-4 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
          <div className="text-sm text-slate-600 dark:text-slate-300 space-y-1">
            <p className="font-medium text-slate-900 dark:text-slate-100">
              Strict On-Device Vision Privacy
            </p>
            <p className="text-xs leading-relaxed">
              Webcam frames are processed strictly in local memory via MediaPipe. AIRFLOW never records video, never writes camera images to disk, never uploads footage, and never activates your camera silently.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-5 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Webcam Device</label>
              <select
                value={config.camera.deviceId}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    camera: { ...prev.camera, deviceId: e.target.value },
                  }))
                }
                className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              >
                <option value="">System Default Camera</option>
                {cameras.map((cam) => (
                  <option key={cam.deviceId} value={cam.deviceId}>
                    {cam.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Resolution</label>
                <select
                  value={config.camera.resolution}
                  onChange={(e) =>
                    onUpdateConfig((prev) => ({
                      ...prev,
                      camera: { ...prev.camera, resolution: e.target.value as '640x480' | '1280x720' },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                >
                  <option value="640x480">640 × 480 (Low Latency)</option>
                  <option value="1280x720">1280 × 720 (HD)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Target FPS</label>
                <select
                  value={config.camera.fps}
                  onChange={(e) =>
                    onUpdateConfig((prev) => ({
                      ...prev,
                      camera: { ...prev.camera, fps: Number(e.target.value) as 30 | 60 },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                >
                  <option value={30}>30 FPS (Balanced)</option>
                  <option value={60}>60 FPS (Ultra Smooth)</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Mirror Webcam Preview</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Corrects left/right handedness for front-facing webcams.
                </p>
              </div>
              <input
                type="checkbox"
                checked={config.camera.mirror}
                onChange={() =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    camera: { ...prev.camera, mirror: !prev.camera.mirror },
                  }))
                }
                className="h-4 w-4 accent-blue-600"
              />
            </div>
          </div>

          <div className="p-5 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 space-y-5">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Detection Confidence</span>
                <span className="font-mono tabular-nums text-slate-500">
                  {Math.round(config.camera.minDetectionConfidence * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={0.95}
                step={0.05}
                value={config.camera.minDetectionConfidence}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    camera: { ...prev.camera, minDetectionConfidence: parseFloat(e.target.value) },
                  }))
                }
                className="w-full accent-blue-500"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Tracking Confidence</span>
                <span className="font-mono tabular-nums text-slate-500">
                  {Math.round(config.camera.minTrackingConfidence * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={0.95}
                step={0.05}
                value={config.camera.minTrackingConfidence}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    camera: { ...prev.camera, minTrackingConfidence: parseFloat(e.target.value) },
                  }))
                }
                className="w-full accent-blue-500"
              />
            </div>

            <div className="pt-2 flex items-center justify-between border-t border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Hand Calibration</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {config.calibration.completed
                    ? `Calibrated (${config.calibration.adaptiveScale.toFixed(2)}× adaptive scalar)`
                    : 'Not calibrated yet'}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenCalibration}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-blue-500 transition-colors whitespace-nowrap"
              >
                Run Calibration
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'appearance') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
              Appearance & Floating Overlay
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Customize translucent glass opacity, auto-hide timing, compact mode, and color theme.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRevealOverlay}
              className="px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500 transition-colors whitespace-nowrap"
            >
              Preview Overlay
            </button>
            <button
              type="button"
              onClick={onResetOverlayPosition}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-500 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Position</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-5 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400">Interface Theme</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateConfig((prev) => ({ ...prev, overlay: { ...prev.overlay, theme: 'dark' } }))}
                  className={`flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border transition-colors ${
                    config.overlay.theme === 'dark'
                      ? 'border-blue-500 bg-blue-500/10 text-blue-500'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Moon className="w-4 h-4" />
                  <span>Dark Glass</span>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateConfig((prev) => ({ ...prev, overlay: { ...prev.overlay, theme: 'light' } }))}
                  className={`flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border transition-colors ${
                    config.overlay.theme === 'light'
                      ? 'border-blue-500 bg-blue-500/10 text-blue-600'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Sun className="w-4 h-4" />
                  <span>Light Clean</span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Compact Overlay Mode</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Show only a minimal one-line AIRFLOW status indicator.
                </p>
              </div>
              <input
                type="checkbox"
                checked={config.overlay.compactMode}
                onChange={() =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    overlay: { ...prev.overlay, compactMode: !prev.overlay.compactMode },
                  }))
                }
                className="h-4 w-4 accent-blue-600"
              />
            </div>
          </div>

          <div className="p-5 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 space-y-5">
            {[
              {
                label: 'Overlay Opacity',
                value: config.overlay.opacity,
                min: 0.45,
                max: 1.0,
                step: 0.05,
                display: `${Math.round(config.overlay.opacity * 100)}%`,
                onChange: (v: number) =>
                  onUpdateConfig((prev) => ({ ...prev, overlay: { ...prev.overlay, opacity: v } })),
              },
              {
                label: 'Widget Scale',
                value: config.overlay.scale,
                min: 0.85,
                max: 1.25,
                step: 0.05,
                display: `${Math.round(config.overlay.scale * 100)}%`,
                onChange: (v: number) =>
                  onUpdateConfig((prev) => ({ ...prev, overlay: { ...prev.overlay, scale: v } })),
              },
              {
                label: 'Intelligent Auto-Hide Duration',
                value: config.overlay.autoHideSeconds,
                min: 1.5,
                max: 12.0,
                step: 0.5,
                display: `${config.overlay.autoHideSeconds.toFixed(1)} s`,
                onChange: (v: number) =>
                  onUpdateConfig((prev) => ({ ...prev, overlay: { ...prev.overlay, autoHideSeconds: v } })),
              },
            ].map((s) => (
              <div key={s.label} className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">{s.label}</span>
                  <span className="font-mono tabular-nums text-slate-500">{s.display}</span>
                </div>
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  step={s.step}
                  value={s.value}
                  onChange={(e) => s.onChange(parseFloat(e.target.value))}
                  className="w-full accent-blue-500"
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // System Settings
  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
          System, Background & Accessibility Settings
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Configure global hotkeys, Windows startup behavior, multi-monitor clamping, and accessibility hold durations.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="p-5 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 space-y-4">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Background & Desktop Integration
          </h3>
          {[
            {
              label: 'Launch on Windows Startup',
              desc: 'Registers AIRFLOW under HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run on desktop.',
              checked: config.system.launchOnStartup,
              key: 'launchOnStartup' as const,
            },
            {
              label: 'Run in Background System Tray',
              desc: 'Keep tracking operational when the dashboard or floating overlay is hidden.',
              checked: config.system.runInBackground,
              key: 'runInBackground' as const,
            },
            {
              label: 'Subtle Audio Haptic Feedback',
              desc: 'Play quiet acoustic confirmation tones when pausing, stopping, or resuming.',
              checked: config.system.audioFeedback,
              key: 'audioFeedback' as const,
            },
            {
              label: 'Multi-Monitor Safe Clamping',
              desc: 'Automatically recover the floating overlay if a secondary monitor disconnects.',
              checked: config.system.multiMonitorClamp,
              key: 'multiMonitorClamp' as const,
            },
          ].map((item) => (
            <div key={item.key} className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{item.label}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{item.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={item.checked}
                onChange={() =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    system: { ...prev.system, [item.key]: !prev.system[item.key] },
                  }))
                }
                className="mt-1 h-4 w-4 accent-blue-600"
              />
            </div>
          ))}
        </div>

        <div className="space-y-5">
          <div className="p-5 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Global Keyboard Shortcuts
            </h3>
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70 text-xs">
              <div className="py-2.5 flex justify-between items-center">
                <span className="text-slate-700 dark:text-slate-300">Toggle / Resume Gesture Control</span>
                <kbd className="font-mono px-2 py-1 rounded bg-slate-100 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200">
                  {config.system.toggleShortcut}
                </kbd>
              </div>
              <div className="py-2.5 flex justify-between items-center">
                <span className="text-slate-700 dark:text-slate-300">Emergency Shutdown Stop</span>
                <kbd className="font-mono px-2 py-1 rounded bg-slate-100 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200">
                  {config.system.emergencyStopShortcut}
                </kbd>
              </div>
              <div className="py-2.5 flex justify-between items-center">
                <span className="text-slate-700 dark:text-slate-300">Quick Calibration Wizard</span>
                <kbd className="font-mono px-2 py-1 rounded bg-slate-100 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200">
                  {config.system.quickCalibrateShortcut}
                </kbd>
              </div>
            </div>
          </div>

          <div className="p-5 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Hold Timers & Manual Override
            </h3>
            {[
              {
                label: 'Open Palm Stop Hold Duration',
                value: config.system.openPalmHoldMs,
                min: 250,
                max: 1500,
                step: 50,
                onChange: (v: number) =>
                  onUpdateConfig((prev) => ({ ...prev, system: { ...prev.system, openPalmHoldMs: v } })),
              },
              {
                label: 'Manual Mouse/Keyboard Override Pause',
                value: config.system.manualOverridePauseMs,
                min: 400,
                max: 3000,
                step: 100,
                onChange: (v: number) =>
                  onUpdateConfig((prev) => ({ ...prev, system: { ...prev.system, manualOverridePauseMs: v } })),
              },
            ].map((s) => (
              <div key={s.label} className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">{s.label}</span>
                  <span className="font-mono tabular-nums text-slate-500">{s.value} ms</span>
                </div>
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  step={s.step}
                  value={s.value}
                  onChange={(e) => s.onChange(Number(e.target.value))}
                  className="w-full accent-blue-500"
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
