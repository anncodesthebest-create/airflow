import React, { useEffect, useRef, useState } from 'react';
import { GripHorizontal, Maximize2, Minimize2, EyeOff } from 'lucide-react';
import {
  AirflowConfig,
  GESTURE_LABELS,
  ScrollProfileKey,
  SystemState,
  TelemetrySnapshot,
} from '../types/airflow';

interface FloatingOverlayProps {
  visible: boolean;
  telemetry: TelemetrySnapshot;
  config: AirflowConfig;
  effectiveProfile: ScrollProfileKey;
  onHide: () => void;
  onToggleCompact: () => void;
  onSelectProfile: (profile: ScrollProfileKey) => void;
  onPositionChange: (x: number, y: number) => void;
}

const STATE_META: Record<SystemState, { label: string; colorClass: string; dotClass: string }> = {
  [SystemState.INITIALIZING]: {
    label: 'Initializing',
    colorClass: 'text-slate-300',
    dotClass: 'bg-slate-400',
  },
  [SystemState.READY]: {
    label: 'Ready',
    colorClass: 'text-blue-300',
    dotClass: 'bg-blue-400',
  },
  [SystemState.ACTIVE]: {
    label: 'Active',
    colorClass: 'text-emerald-300',
    dotClass: 'bg-emerald-400',
  },
  [SystemState.SCROLLING]: {
    label: 'Scrolling',
    colorClass: 'text-blue-300',
    dotClass: 'bg-blue-400',
  },
  [SystemState.PAUSED]: {
    label: 'Paused',
    colorClass: 'text-amber-300',
    dotClass: 'bg-amber-400',
  },
  [SystemState.STOPPED]: {
    label: 'Stopped',
    colorClass: 'text-slate-400',
    dotClass: 'bg-slate-500',
  },
  [SystemState.CAMERA_UNAVAILABLE]: {
    label: 'Camera Disconnected',
    colorClass: 'text-rose-300',
    dotClass: 'bg-rose-400',
  },
  [SystemState.ERROR]: {
    label: 'Error',
    colorClass: 'text-rose-300',
    dotClass: 'bg-rose-400',
  },
};

export const FloatingOverlay: React.FC<FloatingOverlayProps> = ({
  visible,
  telemetry,
  config,
  effectiveProfile,
  onHide,
  onToggleCompact,
  onSelectProfile,
  onPositionChange,
}) => {
  const [dragging, setDragging] = useState(false);
  const [hovered, setHovered] = useState(false);
  const dragOffset = useRef({ x: 0, y: 0 });
  const overlayRef = useRef<HTMLDivElement | null>(null);

  const posX = config.overlay.posX;
  const posY = config.overlay.posY;
  const compact = config.overlay.compactMode;

  useEffect(() => {
    if (!dragging) return;
    const onMove = (e: PointerEvent) => {
      const elWidth = overlayRef.current?.offsetWidth ?? 300;
      const elHeight = overlayRef.current?.offsetHeight ?? 110;
      const maxX = Math.max(16, window.innerWidth - elWidth - 16);
      const maxY = Math.max(16, window.innerHeight - elHeight - 16);
      const nextX = Math.min(maxX, Math.max(16, e.clientX - dragOffset.current.x));
      const nextY = Math.min(maxY, Math.max(16, e.clientY - dragOffset.current.y));
      onPositionChange(Math.round(nextX), Math.round(nextY));
    };
    const onUp = () => setDragging(false);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [dragging, onPositionChange]);

  const stateInfo = STATE_META[telemetry.state];
  const isShown = visible || hovered || dragging;

  const displayStatus = !telemetry.cameraActive
    ? 'Camera Disconnected'
    : !telemetry.handDetected && telemetry.state === SystemState.ACTIVE
      ? 'Hand Not Detected'
      : stateInfo.label;

  return (
    <div
      ref={overlayRef}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        transform: `translate3d(${posX}px, ${posY}px, 0) scale(${config.overlay.scale})`,
        opacity: isShown ? config.overlay.opacity : 0,
        pointerEvents: isShown ? 'auto' : 'none',
      }}
      className="fixed top-0 left-0 z-50 origin-top-left transition-opacity duration-300 ease-out select-none"
      aria-label="AIRFLOW floating control overlay"
    >
      <div
        className={`${
          compact ? 'w-[228px] px-3.5 py-2.5' : 'w-[316px] px-4 py-3.5'
        } rounded-2xl bg-zinc-900/80 backdrop-blur-xl border border-white/12 shadow-[0_18px_48px_rgba(0,0,0,0.45)] text-slate-100`}
      >
        {/* Top drag bar + AIRFLOW mark + live state */}
        <div
          onPointerDown={(e) => {
            dragOffset.current = { x: e.clientX - posX, y: e.clientY - posY };
            setDragging(true);
          }}
          className="flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing"
        >
          <div className="flex items-center gap-2 min-w-0">
            <GripHorizontal className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="font-display text-xs font-semibold tracking-wider text-slate-100 whitespace-nowrap">
              AIRFLOW
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="flex items-center gap-1.5 text-xs font-medium whitespace-nowrap">
              <span className={`w-1.5 h-1.5 rounded-full ${stateInfo.dotClass}`} />
              <span className={stateInfo.colorClass}>{displayStatus}</span>
            </span>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleCompact();
              }}
              title={compact ? 'Expand floating widget' : 'Compact mode'}
              className="p-1 text-slate-400 hover:text-slate-100 transition-colors rounded"
            >
              {compact ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onHide();
              }}
              title="Hide overlay (tracking stays active)"
              className="p-1 text-slate-400 hover:text-slate-100 transition-colors rounded"
            >
              <EyeOff className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {!compact && (
          <>
            {/* Recognized gesture + hand + camera telemetry line */}
            <div className="mt-2.5 pt-2.5 border-t border-white/10 flex items-center justify-between text-xs text-slate-300">
              <span className="truncate font-medium text-slate-100">
                {telemetry.handDetected
                  ? GESTURE_LABELS[telemetry.gesture]
                  : telemetry.cameraActive
                    ? 'Awaiting hand'
                    : 'Camera off'}
              </span>
              <span className="font-mono tabular-nums text-[11px] text-slate-400 whitespace-nowrap">
                {telemetry.cameraActive ? `${telemetry.fps} fps · ${telemetry.latencyMs} ms` : 'Local'}
              </span>
            </div>

            {/* Open palm hold progress bar (only visible while holding stop gesture) */}
            {telemetry.holdProgress > 0 && telemetry.holdProgress < 1 && (
              <div className="mt-2">
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <span>Hold Open Palm to Stop</span>
                  <span className="font-mono tabular-nums">{Math.round(telemetry.holdProgress * 100)}%</span>
                </div>
                <div className="h-1 w-full bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-all duration-75"
                    style={{ width: `${Math.round(telemetry.holdProgress * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Quick profile selector */}
            <div className="mt-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 p-0.5 bg-white/6 rounded-lg">
                {(['precision', 'normal', 'fast'] as ScrollProfileKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onSelectProfile(key)}
                    className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap capitalize ${
                      effectiveProfile === key
                        ? 'bg-blue-500 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {key}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-slate-400 whitespace-nowrap">
                {telemetry.cameraActive ? 'Cam On' : 'Cam Off'}
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
