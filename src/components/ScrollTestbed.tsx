import React from 'react';
import { Globe, FileText, Table2, FolderOpen } from 'lucide-react';
import { ScrollProfileKey, TestAppKey } from '../types/airflow';

interface ScrollTestbedProps {
  activeApp: TestAppKey;
  onSelectApp: (app: TestAppKey) => void;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  effectiveProfile: ScrollProfileKey;
  manualOverrideActive: boolean;
  onManualWheel: () => void;
}

const APP_TABS: { key: TestAppKey; label: string; icon: React.ReactNode; defaultProfile: string }[] = [
  { key: 'browser', label: 'Browser', icon: <Globe className="w-3.5 h-3.5" />, defaultProfile: 'Normal' },
  { key: 'pdf', label: 'PDF Reader', icon: <FileText className="w-3.5 h-3.5" />, defaultProfile: 'Precision' },
  { key: 'spreadsheet', label: 'Spreadsheet', icon: <Table2 className="w-3.5 h-3.5" />, defaultProfile: 'Precision + H-Scroll' },
  { key: 'explorer', label: 'File Explorer', icon: <FolderOpen className="w-3.5 h-3.5" />, defaultProfile: 'Fast' },
];

const ARTICLE_SECTIONS = [
  {
    heading: '01. Ergonomic Anchoring Without Arm Fatigue',
    body: 'Conventional gesture prototypes track absolute hand altitude across the entire camera frame, forcing users to hold their arm painfully high to reach the top of a document. AIRFLOW instead establishes a neutral fingertip reference point at the exact instant the index finger rises. Moving just a few centimeters upward or downward smoothly accelerates page travel while returning inside the dead zone halts motion immediately.',
  },
  {
    heading: '02. Hybrid Position and Velocity Kinematics',
    body: 'Purely position-based scrolling feels sluggish when skimming long specifications, whereas purely velocity-based flicking makes stopping on a single paragraph unreliable. AIRFLOW blends calibrated displacement curves with damped fingertip velocity and direction stabilization so short nudges move line-by-line and extended sweeps glide smoothly down hundred-page documents.',
  },
  {
    heading: '03. Temporal Consensus Filtering',
    body: 'Single-frame computer vision classifiers flicker whenever fingers briefly pass through intermediate angles during transitions. By voting over a five-frame sliding window and requiring a deliberate 650 millisecond hold for an Open Palm stop command, AIRFLOW eliminates accidental triggers while still honoring a Closed Fist pause immediately.',
  },
  {
    heading: '04. Precision Pinch Mode for Dense Documents',
    body: 'Bringing the thumb and index fingertip together while elevated switches the adaptive scrolling engine into Precision Mode, scaling output to 45% sensitivity with higher deceleration damping. Releasing the pinch returns cleanly to the active profile without jumping the viewport.',
  },
  {
    heading: '05. Non-Intrusive System-Wide Win32 Injection',
    body: 'On Windows, AIRFLOW dispatches native MOUSEEVENTF_WHEEL and MOUSEEVENTF_HWHEEL events directly through user32.SendInput without relocating the mouse pointer or stealing keyboard focus. Simultaneously, GetLastInputInfo detects physical mouse or keyboard input and suspends gesture output for 1.2 seconds so manual control always takes priority.',
  },
  {
    heading: '06. Local-First Vision Privacy Architecture',
    body: 'Every camera frame stays strictly inside volatile memory during MediaPipe 21-landmark inference and is discarded immediately afterward. No frames are recorded to disk, no biometric templates are persisted, and a hardware camera kill-switch releases the video stream on demand.',
  },
];

const PDF_PAGES = Array.from({ length: 6 }, (_, i) => ({
  page: i + 1,
  title: [
    'Section 1 — Optical Coordinate Normalization',
    'Section 2 — Finite-State Transition Matrix',
    'Section 3 — Dead-Zone & Jump-Clamp Bounds',
    'Section 4 — Multi-Monitor Clamping Protocol',
    'Section 5 — Background Thread Synchronization',
    'Section 6 — Windows UIPI Compatibility Notes',
  ][i],
  excerpt:
    'Normalized landmark coordinates (x, y, z) are filtered using a velocity-adaptive exponential filter (alpha = 0.42 base, scaling up to 0.88 during rapid displacement). Scale invariance is computed relative to wrist-to-middle-MCP Euclidean span so tracking remains identical whether the operator sits 45 cm or 85 cm from the display.',
}));

const SPREADSHEET_ROWS = Array.from({ length: 28 }, (_, i) => ({
  id: `AF-${String(101 + i).padStart(4, '0')}`,
  app: ['chrome.exe', 'acrobat.exe', 'excel.exe', 'winword.exe', 'notion.exe', 'explorer.exe'][i % 6],
  profile: ['Normal', 'Precision', 'Precision', 'Precision', 'Normal', 'Fast'][i % 6],
  deadZone: (0.026 + (i % 4) * 0.004).toFixed(3),
  maxSpeed: (12 + (i % 5) * 6).toFixed(1),
  latencyMs: (8.4 + (i % 7) * 0.9).toFixed(1),
  hScroll: i % 3 === 0 ? 'Enabled' : 'Vertical Only',
  manualOverride: '1200 ms',
  status: 'Verified',
}));

const EXPLORER_ITEMS = Array.from({ length: 34 }, (_, i) => ({
  name: [
    'Q4_Architecture_Spec.pdf',
    'Airflow_Desktop_Build_v1.0.exe',
    'Landmark_Calibration_Notes.docx',
    'Telemetry_Benchmarks_2026.xlsx',
    'Win32_SendInput_Compatibility.md',
    'PySide6_Frosted_Overlay.qss',
  ][i % 6].replace('.', `_${i + 1}.`),
  kind: ['PDF Document', 'Windows Application', 'Word Document', 'Excel Workbook', 'Markdown File', 'Qt Stylesheet'][i % 6],
  size: `${(140 + i * 37).toLocaleString()} KB`,
  modified: `2026-11-${String((i % 28) + 1).padStart(2, '0')} 14:${String((i * 7) % 60).padStart(2, '0')}`,
}));

export const ScrollTestbed: React.FC<ScrollTestbedProps> = ({
  activeApp,
  onSelectApp,
  scrollContainerRef,
  effectiveProfile,
  manualOverrideActive,
  onManualWheel,
}) => {
  return (
    <div className="flex flex-col h-full rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 overflow-hidden">
      {/* Header bar with target application selector */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B0E14]">
          {APP_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => onSelectApp(tab.key)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeApp === tab.key
                  ? 'bg-white dark:bg-[#1C2331] text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 whitespace-nowrap">
          <span className="capitalize">Profile: {effectiveProfile}</span>
          {manualOverrideActive && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-amber-500 font-medium">Manual Override Active</span>
            </>
          )}
        </div>
      </div>

      {/* Live gesture-controlled scrollable surface */}
      <div
        ref={scrollContainerRef}
        onWheel={onManualWheel}
        className="flex-1 overflow-auto p-5 min-h-[360px] max-h-[440px]"
      >
        {activeApp === 'browser' && (
          <article className="max-w-2xl space-y-6">
            <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Live Touchless Scroll Target · Raise Index Finger to Scroll · Close Fist to Pause
              </p>
              <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100 mt-1.5">
                Designing Zero-Contact Desktop Interaction Systems
              </h3>
            </div>
            {ARTICLE_SECTIONS.map((sec) => (
              <section key={sec.heading} className="space-y-2">
                <h4 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  {sec.heading}
                </h4>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {sec.body}
                </p>
              </section>
            ))}
          </article>
        )}

        {activeApp === 'pdf' && (
          <div className="space-y-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              PDF Reader View · Pinch thumb and index finger for fine-grained Precision Scrolling
            </p>
            {PDF_PAGES.map((p) => (
              <div
                key={p.page}
                className="p-5 rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 space-y-2.5"
              >
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>AIRFLOW Technical Manual</span>
                  <span className="font-mono tabular-nums">Page {p.page} / {PDF_PAGES.length}</span>
                </div>
                <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {p.title}
                </h4>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{p.excerpt}</p>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{p.excerpt}</p>
              </div>
            ))}
          </div>
        )}

        {activeApp === 'spreadsheet' && (
          <div className="space-y-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Wide Matrix View · Use Index Finger for vertical rows or Two Fingers (Index + Middle) for horizontal columns
            </p>
            <div className="min-w-[920px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-3 font-medium">Entry ID</th>
                    <th className="py-2.5 px-3 font-medium">Target Process</th>
                    <th className="py-2.5 px-3 font-medium">Profile</th>
                    <th className="py-2.5 px-3 font-medium text-right">Dead Zone</th>
                    <th className="py-2.5 px-3 font-medium text-right">Max Speed</th>
                    <th className="py-2.5 px-3 font-medium text-right">Inference</th>
                    <th className="py-2.5 px-3 font-medium">Horizontal Axis</th>
                    <th className="py-2.5 px-3 font-medium text-right">Override Window</th>
                    <th className="py-2.5 px-3 font-medium">Compatibility</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {SPREADSHEET_ROWS.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-900 dark:text-slate-100">{row.id}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-700 dark:text-slate-300">{row.app}</td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{row.profile}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-700 dark:text-slate-300">{row.deadZone}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-700 dark:text-slate-300">{row.maxSpeed} u/s</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-700 dark:text-slate-300">{row.latencyMs} ms</td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{row.hScroll}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-600 dark:text-slate-300">{row.manualOverride}</td>
                      <td className="py-2.5 px-3 text-emerald-600 dark:text-emerald-400 font-medium">{row.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeApp === 'explorer' && (
          <div className="space-y-2">
            <p className="text-xs text-slate-500 dark:text-slate-400 pb-2">
              File Explorer Directory · Automatically paired with Fast Scroll profile
            </p>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 px-2 font-medium">Name</th>
                  <th className="py-2 px-2 font-medium">Type</th>
                  <th className="py-2 px-2 font-medium text-right">Size</th>
                  <th className="py-2 px-2 font-medium text-right">Date Modified</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {EXPLORER_ITEMS.map((item) => (
                  <tr key={item.name} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                    <td className="py-2 px-2 font-medium text-slate-800 dark:text-slate-200">{item.name}</td>
                    <td className="py-2 px-2 text-slate-500 dark:text-slate-400">{item.kind}</td>
                    <td className="py-2 px-2 font-mono tabular-nums text-right text-slate-600 dark:text-slate-300">{item.size}</td>
                    <td className="py-2 px-2 font-mono tabular-nums text-right text-slate-500 dark:text-slate-400">{item.modified}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
