import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Sliders,
  Hand,
  Home,
  Palette,
  Settings,
  Download,
  Play,
  Pause,
  Square,
  VideoOff,
  Crosshair,
  Eye,
  Menu,
  X,
} from 'lucide-react';
import {
  AirflowConfig,
  CalibrationConfig,
  DashboardTab,
  DEFAULT_CONFIG,
  GESTURE_LABELS,
  GestureType,
  ScrollProfileKey,
  SystemState,
  TestAppKey,
} from './types/airflow';
import { useAirflowVision } from './hooks/useAirflowVision';
import { FloatingOverlay } from './components/FloatingOverlay';
import { CalibrationWizard } from './components/CalibrationWizard';
import { ScrollTestbed } from './components/ScrollTestbed';
import { SettingsPanels } from './components/SettingsPanels';
import { WindowsDesktopView } from './components/WindowsDesktopView';

const CONFIG_STORAGE_KEY = 'airflow_local_config_v1';

function loadSavedConfig(): AirflowConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AirflowConfig>;
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      scrollProfiles: { ...DEFAULT_CONFIG.scrollProfiles, ...(parsed.scrollProfiles ?? {}) },
      appProfiles: { ...DEFAULT_CONFIG.appProfiles, ...(parsed.appProfiles ?? {}) },
      gestureBindings: { ...DEFAULT_CONFIG.gestureBindings, ...(parsed.gestureBindings ?? {}) },
      camera: { ...DEFAULT_CONFIG.camera, ...(parsed.camera ?? {}) },
      overlay: { ...DEFAULT_CONFIG.overlay, ...(parsed.overlay ?? {}) },
      system: { ...DEFAULT_CONFIG.system, ...(parsed.system ?? {}) },
      calibration: { ...DEFAULT_CONFIG.calibration, ...(parsed.calibration ?? {}) },
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

const TEST_APP_TO_PROFILE_MAP: Record<TestAppKey, string> = {
  browser: 'Google Chrome (Browser)',
  pdf: 'Adobe Acrobat (PDF Reader)',
  spreadsheet: 'Microsoft Excel (Spreadsheet)',
  explorer: 'Windows File Explorer',
};

const NAV_ITEMS: { id: DashboardTab; label: string; icon: React.ReactNode }[] = [
  { id: 'home', label: 'Home', icon: <Home className="w-4 h-4" /> },
  { id: 'gestures', label: 'Gesture Studio', icon: <Hand className="w-4 h-4" /> },
  { id: 'scroll', label: 'Scroll Settings', icon: <Sliders className="w-4 h-4" /> },
  { id: 'camera', label: 'Camera & Privacy', icon: <Camera className="w-4 h-4" /> },
  { id: 'appearance', label: 'Appearance', icon: <Palette className="w-4 h-4" /> },
  { id: 'system', label: 'System Settings', icon: <Settings className="w-4 h-4" /> },
  { id: 'desktop', label: 'Windows Desktop', icon: <Download className="w-4 h-4" /> },
];

const TAB_BREADCRUMBS: Record<DashboardTab, string> = {
  home: 'Live Vision & Control',
  gestures: 'Gesture Studio',
  scroll: 'Adaptive Scroll Engine',
  camera: 'Camera & Privacy',
  appearance: 'Appearance & Floating Overlay',
  system: 'System & Shortcuts',
  desktop: 'Windows Desktop Package',
};

const STATE_TEXT_COLORS: Record<SystemState, string> = {
  [SystemState.INITIALIZING]: 'text-slate-500 dark:text-slate-400',
  [SystemState.READY]: 'text-blue-600 dark:text-blue-400',
  [SystemState.ACTIVE]: 'text-emerald-600 dark:text-emerald-400',
  [SystemState.SCROLLING]: 'text-blue-600 dark:text-blue-400',
  [SystemState.PAUSED]: 'text-amber-600 dark:text-amber-400',
  [SystemState.STOPPED]: 'text-slate-500 dark:text-slate-400',
  [SystemState.CAMERA_UNAVAILABLE]: 'text-rose-600 dark:text-rose-400',
  [SystemState.ERROR]: 'text-rose-600 dark:text-rose-400',
};

export default function App() {
  const [config, setConfig] = useState<AirflowConfig>(loadSavedConfig);
  const [activeTab, setActiveTab] = useState<DashboardTab>('home');
  const [activeTestApp, setActiveTestApp] = useState<TestAppKey>('browser');
  const [overlayVisible, setOverlayVisible] = useState(true);
  const [calibrationOpen, setCalibrationOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const lastGestureRef = useRef<GestureType>(GestureType.NONE);

  // Sync Tailwind dark class on <html> and persist config strictly locally
  useEffect(() => {
    const isDark = config.overlay.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage quota restrictions
    }
  }, [config]);

  const effectiveProfileKey = useMemo<ScrollProfileKey>(() => {
    if (config.appSpecificProfilesEnabled) {
      const appRuleName = TEST_APP_TO_PROFILE_MAP[activeTestApp];
      const mapped = config.appProfiles[appRuleName];
      if (mapped) return mapped;
    }
    return config.activeProfile;
  }, [activeTestApp, config.activeProfile, config.appProfiles, config.appSpecificProfilesEnabled]);

  const scheduleOverlayAutoHide = useCallback(
    (seconds: number) => {
      if (hideTimerRef.current) {
        window.clearTimeout(hideTimerRef.current);
      }
      hideTimerRef.current = window.setTimeout(() => {
        setOverlayVisible(false);
      }, Math.max(1000, seconds * 1000));
    },
    []
  );

  const revealOverlay = useCallback(() => {
    setOverlayVisible(true);
    scheduleOverlayAutoHide(config.overlay.autoHideSeconds);
  }, [config.overlay.autoHideSeconds, scheduleOverlayAutoHide]);

  const toggleOverlay = useCallback(() => {
    setOverlayVisible((prev) => {
      const next = !prev;
      if (next) {
        scheduleOverlayAutoHide(config.overlay.autoHideSeconds);
      }
      return next;
    });
  }, [config.overlay.autoHideSeconds, scheduleOverlayAutoHide]);

  // Initial launch reveal -> auto-hide
  useEffect(() => {
    scheduleOverlayAutoHide(config.overlay.autoHideSeconds);
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [config.overlay.autoHideSeconds, scheduleOverlayAutoHide]);

  const handleScrollDelta = useCallback((deltaX: number, deltaY: number) => {
    const el = scrollContainerRef.current;
    // Positive deltaY means user moved index finger UP => scroll content UP (negative scrollTop)
    const py = -deltaY * 1.45;
    const px = deltaX * 1.45;
    if (el) {
      el.scrollTop += py;
      el.scrollLeft += px;
    } else {
      window.scrollBy({ top: py, left: px, behavior: 'auto' });
    }
  }, []);

  const handleCycleProfile = useCallback(() => {
    const order: ScrollProfileKey[] = ['precision', 'normal', 'fast'];
    setConfig((prev) => {
      const next = order[(order.indexOf(prev.activeProfile) + 1) % order.length];
      return { ...prev, activeProfile: next };
    });
  }, []);

  const vision = useAirflowVision({
    config,
    effectiveProfileKey,
    onScrollDelta: handleScrollDelta,
    onCycleProfile: handleCycleProfile,
    onToggleOverlay: toggleOverlay,
    onRevealOverlay: revealOverlay,
    onQuickCalibrate: () => setCalibrationOpen(true),
  });

  // Automatically reveal floating overlay when a meaningful gesture transition occurs
  useEffect(() => {
    if (vision.telemetry.handDetected && vision.telemetry.gesture !== lastGestureRef.current) {
      lastGestureRef.current = vision.telemetry.gesture;
      if (vision.telemetry.gesture !== GestureType.NONE) {
        revealOverlay();
      }
    }
  }, [revealOverlay, vision.telemetry.gesture, vision.telemetry.handDetected]);

  const handleSaveCalibration = useCallback((calibration: CalibrationConfig) => {
    setConfig((prev) => ({ ...prev, calibration }));
  }, []);

  const handleResetOverlayPosition = useCallback(() => {
    setConfig((prev) => ({
      ...prev,
      overlay: { ...prev.overlay, posX: 28, posY: 84 },
    }));
    revealOverlay();
  }, [revealOverlay]);

  const isTrackingActive =
    vision.telemetry.state === SystemState.ACTIVE || vision.telemetry.state === SystemState.SCROLLING;

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[248px] shrink-0 border-r border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0E131B]">
        <div className="h-16 px-6 flex items-center border-b border-slate-200 dark:border-slate-800/90">
          <div className="flex items-center gap-2.5">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect x="2" y="2" width="20" height="20" rx="6" className="fill-blue-600/15 stroke-blue-500" strokeWidth="1.5" />
              <path d="M7.5 15.5L12 7.5L16.5 15.5" className="stroke-blue-500" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M9.5 13H14.5" className="stroke-slate-400 dark:stroke-slate-300" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <span className="font-display text-base font-bold tracking-wider text-slate-900 dark:text-slate-100 whitespace-nowrap">
              AIRFLOW
            </span>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-100 dark:bg-[#18202E] text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                }`}
              >
                <span className={active ? 'text-blue-600 dark:text-blue-400' : 'opacity-75'}>{item.icon}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800/90 space-y-3">
          <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1">
            <div className="flex items-center justify-between">
              <span>Camera Pipeline</span>
              <span className={vision.telemetry.cameraActive ? 'text-emerald-500 font-medium' : 'text-slate-400'}>
                {vision.telemetry.cameraActive ? 'Local On' : 'Off'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Floating Overlay</span>
              <button
                type="button"
                onClick={toggleOverlay}
                className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
              >
                {overlayVisible ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            Control Without Touch · 100% Local
          </p>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-white dark:bg-[#0E131B] border-r border-slate-200 dark:border-slate-800 p-4 flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <span className="font-display text-base font-bold tracking-wider">AIRFLOW</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="mt-4 space-y-1">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                    activeTab === item.id
                      ? 'bg-slate-100 dark:bg-[#18202E] text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
          </div>
          <div className="flex-1 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary action on right */}
        <header className="h-16 px-4 sm:px-6 lg:px-8 border-b border-slate-200 dark:border-slate-800/90 bg-white/80 dark:bg-[#0B0E14]/90 backdrop-blur-md flex items-center justify-between gap-6 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 dark:text-slate-300 rounded-lg"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-display font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
                AIRFLOW
              </span>
              <span className="text-slate-400" aria-hidden="true">/</span>
              <span className="text-slate-600 dark:text-slate-400 truncate">
                {TAB_BREADCRUMBS[activeTab]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {!vision.telemetry.cameraActive ? (
              <button
                type="button"
                onClick={vision.startCamera}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
              >
                Start Tracking
              </button>
            ) : isTrackingActive ? (
              <button
                type="button"
                onClick={vision.pauseControl}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
              >
                Pause Control
              </button>
            ) : (
              <button
                type="button"
                onClick={vision.resumeControl}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
              >
                Resume Control
              </button>
            )}
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeTab === 'home' && (
            <div className="space-y-6">
              {/* Primary 2-column balanced workspace: Live 21-Landmark Vision + Interactive Scroll Target */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
                {/* Left Column: Live MediaPipe Hand Vision Engine */}
                <div className="xl:col-span-5 flex flex-col rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                      <Camera className="w-3.5 h-3.5 text-blue-500" />
                      <span>21-Landmark Optical Tracker</span>
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {vision.modelStatus === 'loading'
                        ? 'Loading MediaPipe model...'
                        : vision.telemetry.cameraActive
                          ? 'Camera Active · Local Only'
                          : 'Standby'}
                    </span>
                  </div>

                  {/* Video / Landmark Canvas Viewport */}
                  <div className="relative flex-1 bg-[#090C11] min-h-[300px] flex items-center justify-center overflow-hidden">
                    <canvas
                      ref={vision.previewCanvasRef}
                      className={`w-full h-full object-cover ${vision.telemetry.cameraActive ? 'block' : 'hidden'}`}
                    />

                    {!vision.telemetry.cameraActive && (
                      <div className="p-6 text-center max-w-sm space-y-4">
                        <div className="mx-auto w-11 h-11 rounded-xl bg-slate-800/80 border border-slate-700 flex items-center justify-center text-blue-400">
                          <Hand className="w-5 h-5" />
                        </div>
                        <div className="space-y-1.5">
                          <h2 className="font-display text-base font-semibold text-slate-100">
                            Control Without Touch
                          </h2>
                          <p className="text-xs leading-relaxed text-slate-400">
                            {vision.telemetry.cameraError ??
                              'Start your local webcam to track all 21 hand landmarks in real time and scroll the workspace hands-free.'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={vision.startCamera}
                          className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500 transition-colors"
                        >
                          Enable Local Camera
                        </button>
                      </div>
                    )}

                    {/* Subtle live scrim readout when camera is running */}
                    {vision.telemetry.cameraActive && (
                      <div className="absolute inset-x-0 bottom-0 px-4 py-2.5 bg-gradient-to-t from-black/80 via-black/45 to-transparent flex items-center justify-between text-xs text-slate-200">
                        <span className="font-medium">
                          {vision.telemetry.handDetected
                            ? `${GESTURE_LABELS[vision.telemetry.gesture]} · ${vision.telemetry.handedness} Hand`
                            : 'Raise index finger in view'}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-slate-300">
                          {vision.telemetry.handDetected
                            ? `ΔY ${vision.telemetry.scroll.displacementY >= 0 ? '+' : ''}${(vision.telemetry.scroll.displacementY * 100).toFixed(1)}%`
                            : 'No hand'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Control Action Strip */}
                  <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={vision.resumeControl}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-blue-500 transition-colors whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Resume</span>
                      </button>
                      <button
                        type="button"
                        onClick={vision.pauseControl}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-amber-500 transition-colors whitespace-nowrap"
                      >
                        <Pause className="w-3.5 h-3.5" />
                        <span>Pause</span>
                      </button>
                      <button
                        type="button"
                        onClick={vision.stopControl}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-rose-500 transition-colors whitespace-nowrap"
                      >
                        <Square className="w-3.5 h-3.5" />
                        <span>Stop</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCalibrationOpen(true)}
                        title="Hand calibration (Ctrl+Shift+C)"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors whitespace-nowrap"
                      >
                        <Crosshair className="w-3.5 h-3.5" />
                        <span>Calibrate</span>
                      </button>
                      <button
                        type="button"
                        onClick={revealOverlay}
                        title="Reveal translucent floating overlay"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Overlay</span>
                      </button>
                      {vision.telemetry.cameraActive && (
                        <button
                          type="button"
                          onClick={() => vision.stopCamera()}
                          title="Shut down camera hardware completely"
                          className="p-1.5 text-rose-500 hover:bg-rose-500/10 rounded-lg transition-colors"
                        >
                          <VideoOff className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right Column: Live Multi-Application Scroll Testbed */}
                <div className="xl:col-span-7 flex flex-col">
                  <ScrollTestbed
                    activeApp={activeTestApp}
                    onSelectApp={setActiveTestApp}
                    scrollContainerRef={scrollContainerRef}
                    effectiveProfile={effectiveProfileKey}
                    manualOverrideActive={vision.telemetry.manualOverrideActive}
                    onManualWheel={vision.triggerManualOverride}
                  />
                </div>
              </div>

              {/* Full-width 4-column Measured Resource Monitor & State Telemetry Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800">
                <div className="p-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">System State</p>
                  <p className={`font-display text-base font-semibold mt-1 ${STATE_TEXT_COLORS[vision.telemetry.state]}`}>
                    {vision.telemetry.state.replace('_', ' ')}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {vision.telemetry.lastNotification ?? 'Ready for local tracking'}
                  </p>
                </div>

                <div className="p-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Recognized Gesture</p>
                  <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 mt-1">
                    {vision.telemetry.handDetected ? GESTURE_LABELS[vision.telemetry.gesture] : 'Hand Not Detected'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                    {vision.telemetry.handDetected
                      ? `${vision.telemetry.handedness} · ${vision.telemetry.confidence}% confidence`
                      : '21-point landmarker standby'}
                  </p>
                </div>

                <div className="p-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Adaptive Scroll Output</p>
                  <p className="font-mono tabular-nums text-base font-semibold text-slate-900 dark:text-slate-100 mt-1">
                    {vision.telemetry.scroll.velocityY.toFixed(1)} <span className="text-xs font-normal text-slate-400">u/f</span>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 capitalize">
                    {effectiveProfileKey} profile · {vision.telemetry.scroll.inDeadZone ? 'In dead zone' : 'Engaged'}
                  </p>
                </div>

                <div className="p-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Resource Monitor</p>
                  <p className="font-mono tabular-nums text-base font-semibold text-slate-900 dark:text-slate-100 mt-1">
                    {vision.telemetry.fps} <span className="text-xs font-normal text-slate-400">fps</span> · {vision.telemetry.latencyMs.toFixed(1)}{' '}
                    <span className="text-xs font-normal text-slate-400">ms</span>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    On-device WASM/GPU inference
                  </p>
                </div>
              </div>

              {/* Clean Gesture Vocabulary Reference Strip */}
              <div className="rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 p-5">
                <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Gesture Vocabulary
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('gestures')}
                    className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                  >
                    Customize in Gesture Studio
                  </button>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 pt-4 text-xs">
                  {[
                    { name: 'Index Finger', role: 'Vertical Scroll' },
                    { name: 'Closed Fist', role: 'Instant Pause' },
                    { name: 'Open Palm (Hold)', role: 'Stop Control' },
                    { name: 'Pinch', role: 'Precision Mode' },
                    { name: 'Two Fingers', role: 'Horizontal Scroll' },
                    { name: 'Thumbs Up', role: 'Quick Status' },
                  ].map((g) => (
                    <div key={g.name} className="space-y-0.5">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{g.name}</p>
                      <p className="text-slate-500 dark:text-slate-400">{g.role}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {(activeTab === 'gestures' ||
            activeTab === 'scroll' ||
            activeTab === 'camera' ||
            activeTab === 'appearance' ||
            activeTab === 'system') && (
            <SettingsPanels
              section={activeTab}
              config={config}
              telemetry={vision.telemetry}
              cameras={vision.cameras}
              onUpdateConfig={setConfig}
              onStartCamera={vision.startCamera}
              onStopCamera={() => vision.stopCamera()}
              onOpenCalibration={() => setCalibrationOpen(true)}
              onResetOverlayPosition={handleResetOverlayPosition}
              onRevealOverlay={revealOverlay}
            />
          )}

          {activeTab === 'desktop' && <WindowsDesktopView />}
        </main>
      </div>

      {/* Persistent Translucent Floating Overlay */}
      <FloatingOverlay
        visible={overlayVisible}
        telemetry={vision.telemetry}
        config={config}
        effectiveProfile={effectiveProfileKey}
        onHide={() => setOverlayVisible(false)}
        onToggleCompact={() =>
          setConfig((prev) => ({
            ...prev,
            overlay: { ...prev.overlay, compactMode: !prev.overlay.compactMode },
          }))
        }
        onSelectProfile={(profile) => setConfig((prev) => ({ ...prev, activeProfile: profile }))}
        onPositionChange={(x, y) =>
          setConfig((prev) => ({
            ...prev,
            overlay: { ...prev.overlay, posX: x, posY: y },
          }))
        }
      />

      {/* Interactive Hand Calibration Wizard */}
      <CalibrationWizard
        open={calibrationOpen}
        onClose={() => setCalibrationOpen(false)}
        config={config}
        cameras={vision.cameras}
        telemetry={vision.telemetry}
        onSelectCamera={(deviceId) =>
          setConfig((prev) => ({ ...prev, camera: { ...prev.camera, deviceId } }))
        }
        onStartCamera={vision.startCamera}
        onSaveCalibration={handleSaveCalibration}
      />
    </div>
  );
}
