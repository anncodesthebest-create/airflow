import { useCallback, useEffect, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import {
  ActionType,
  AirflowConfig,
  GestureType,
  ScrollProfileKey,
  SystemState,
  TelemetrySnapshot,
} from '../types/airflow';
import { AirflowStateMachine } from '../engine/stateMachine';
import {
  HAND_CONNECTIONS,
  LandmarkProcessor,
  TemporalGestureClassifier,
} from '../engine/landmarkAndGesture';
import { AdaptiveScrollEngine } from '../engine/scrollEngine';
import { playHapticTone } from '../engine/soundFeedback';

const WASM_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export interface CameraOption {
  deviceId: string;
  label: string;
}

interface UseAirflowVisionOptions {
  config: AirflowConfig;
  effectiveProfileKey: ScrollProfileKey;
  onScrollDelta: (deltaX: number, deltaY: number) => void;
  onCycleProfile: () => void;
  onToggleOverlay: () => void;
  onRevealOverlay: () => void;
  onQuickCalibrate: () => void;
}

const INITIAL_TELEMETRY: TelemetrySnapshot = {
  state: SystemState.INITIALIZING,
  cameraActive: false,
  cameraError: null,
  handDetected: false,
  handedness: 'None',
  gesture: GestureType.NONE,
  rawGesture: GestureType.NONE,
  confidence: 0,
  holdProgress: 0,
  scroll: {
    deltaY: 0,
    deltaX: 0,
    velocityY: 0,
    velocityX: 0,
    inDeadZone: true,
    displacementY: 0,
    displacementX: 0,
  },
  anchor: null,
  indexTip: null,
  fps: 0,
  latencyMs: 0,
  manualOverrideActive: false,
  lastNotification: null,
  fingerStates: null,
  pinchDistanceNorm: 1,
};

export function useAirflowVision({
  config,
  effectiveProfileKey,
  onScrollDelta,
  onCycleProfile,
  onToggleOverlay,
  onRevealOverlay,
  onQuickCalibrate,
}: UseAirflowVisionOptions) {
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(INITIAL_TELEMETRY);
  const [cameras, setCameras] = useState<CameraOption[]>([]);
  const [modelStatus, setModelStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const rafRef = useRef<number>(0);

  const configRef = useRef(config);
  const effectiveProfileRef = useRef(effectiveProfileKey);
  const onScrollDeltaRef = useRef(onScrollDelta);
  const onCycleProfileRef = useRef(onCycleProfile);
  const onToggleOverlayRef = useRef(onToggleOverlay);
  const onRevealOverlayRef = useRef(onRevealOverlay);
  const onQuickCalibrateRef = useRef(onQuickCalibrate);

  configRef.current = config;
  effectiveProfileRef.current = effectiveProfileKey;
  onScrollDeltaRef.current = onScrollDelta;
  onCycleProfileRef.current = onCycleProfile;
  onToggleOverlayRef.current = onToggleOverlay;
  onRevealOverlayRef.current = onRevealOverlay;
  onQuickCalibrateRef.current = onQuickCalibrate;

  const fsmRef = useRef(new AirflowStateMachine(config.system.gestureCooldownMs));
  const processorRef = useRef(new LandmarkProcessor(0.42));
  const classifierRef = useRef(new TemporalGestureClassifier());
  const scrollEngineRef = useRef(new AdaptiveScrollEngine());

  const missingFramesRef = useRef(0);
  const lastVideoTimeRef = useRef(-1);
  const fpsCounterRef = useRef({ frames: 0, windowStart: performance.now(), fps: 0 });
  const manualOverrideUntilRef = useRef(0);
  const lastThumbsUpTsRef = useRef(0);
  const lastNotificationRef = useRef<string | null>(null);
  const lastUiPushRef = useRef(0);
  const cameraActiveRef = useRef(false);

  const enumerateCameras = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices
        .filter((d) => d.kind === 'videoinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Webcam ${idx + 1}`,
        }));
      setCameras(videoInputs);
    } catch {
      // Ignore permission restriction before camera starts
    }
  }, []);

  const ensureModelLoaded = useCallback(async (): Promise<HandLandmarker | null> => {
    if (landmarkerRef.current) return landmarkerRef.current;
    setModelStatus('loading');
    try {
      const vision = await FilesetResolver.forVisionTasks(WASM_CDN);
      const landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: MODEL_URL,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: configRef.current.camera.minDetectionConfidence,
        minHandPresenceConfidence: configRef.current.camera.minDetectionConfidence,
        minTrackingConfidence: configRef.current.camera.minTrackingConfidence,
      });
      landmarkerRef.current = landmarker;
      setModelStatus('ready');
      return landmarker;
    } catch {
      // Fallback to CPU delegate if WebGL GPU delegate is unavailable
      try {
        const vision = await FilesetResolver.forVisionTasks(WASM_CDN);
        const landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MODEL_URL,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: configRef.current.camera.minDetectionConfidence,
          minHandPresenceConfidence: configRef.current.camera.minDetectionConfidence,
          minTrackingConfidence: configRef.current.camera.minTrackingConfidence,
        });
        landmarkerRef.current = landmarker;
        setModelStatus('ready');
        return landmarker;
      } catch {
        setModelStatus('error');
        return null;
      }
    }
  }, []);

  const stopCamera = useCallback((reason = 'Camera stopped by user (Privacy Mode)') => {
    cancelAnimationFrame(rafRef.current);
    cameraActiveRef.current = false;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    scrollEngineRef.current.stopImmediately();
    processorRef.current.reset();
    classifierRef.current.reset();
    fsmRef.current.markCameraUnavailable(reason);
    lastNotificationRef.current = reason;
    setTelemetry((prev) => ({
      ...prev,
      state: fsmRef.current.state,
      cameraActive: false,
      handDetected: false,
      handedness: 'None',
      gesture: GestureType.NONE,
      rawGesture: GestureType.NONE,
      fps: 0,
      latencyMs: 0,
      anchor: null,
      indexTip: null,
      lastNotification: reason,
    }));
  }, []);

  const drawFrame = useCallback(
    (
      video: HTMLVideoElement,
      landmarks: { x: number; y: number; z: number }[] | null,
      anchor: { x: number; y: number } | null,
      deadZone: number,
      state: SystemState,
      mirror: boolean
    ) => {
      const canvas = previewCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = video.videoWidth || 640;
      const h = video.videoHeight || 480;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      ctx.save();
      if (mirror) {
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0, w, h);
      ctx.restore();

      // Subtle vignette scrim for clean landmark legibility
      ctx.fillStyle = 'rgba(11, 14, 20, 0.24)';
      ctx.fillRect(0, 0, w, h);

      const mapX = (nx: number) => (mirror ? (1 - nx) * w : nx * w);
      const mapY = (ny: number) => ny * h;

      // Draw neutral reference anchor and dead-zone ring when scrolling
      if (anchor && state === SystemState.SCROLLING) {
        const ax = mapX(anchor.x);
        const ay = mapY(anchor.y);
        const dzRadius = deadZone * h;

        ctx.save();
        ctx.strokeStyle = 'rgba(96, 165, 250, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(ax, ay, dzRadius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(59, 130, 246, 0.16)';
        ctx.beginPath();
        ctx.arc(ax, ay, dzRadius, 0, Math.PI * 2);
        ctx.fill();

        // Crosshair center
        ctx.strokeStyle = '#93C5FD';
        ctx.beginPath();
        ctx.moveTo(ax - 7, ay);
        ctx.lineTo(ax + 7, ay);
        ctx.moveTo(ax, ay - 7);
        ctx.lineTo(ax, ay + 7);
        ctx.stroke();
        ctx.restore();
      }

      if (!landmarks) return;

      // Draw 21-point hand skeleton connections
      ctx.save();
      ctx.strokeStyle =
        state === SystemState.SCROLLING
          ? 'rgba(59, 130, 246, 0.92)'
          : state === SystemState.PAUSED
            ? 'rgba(245, 158, 11, 0.85)'
            : state === SystemState.STOPPED
              ? 'rgba(148, 163, 184, 0.7)'
              : 'rgba(34, 197, 94, 0.88)';
      ctx.lineWidth = 2;

      for (const [start, end] of HAND_CONNECTIONS) {
        const a = landmarks[start];
        const b = landmarks[end];
        ctx.beginPath();
        ctx.moveTo(mapX(a.x), mapY(a.y));
        ctx.lineTo(mapX(b.x), mapY(b.y));
        ctx.stroke();
      }

      // Draw displacement line from anchor to index tip
      if (anchor && state === SystemState.SCROLLING) {
        const tip = landmarks[8];
        ctx.strokeStyle = '#60A5FA';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(mapX(anchor.x), mapY(anchor.y));
        ctx.lineTo(mapX(tip.x), mapY(tip.y));
        ctx.stroke();
      }

      // Draw all 21 joints with highlighted fingertips
      const fingertips = new Set([4, 8, 12, 16, 20]);
      landmarks.forEach((pt, idx) => {
        const px = mapX(pt.x);
        const py = mapY(pt.y);
        const isIndexTip = idx === 8;
        ctx.beginPath();
        ctx.arc(px, py, isIndexTip ? 6 : fingertips.has(idx) ? 4.5 : 3, 0, Math.PI * 2);
        ctx.fillStyle = isIndexTip ? '#3B82F6' : fingertips.has(idx) ? '#F8FAFC' : '#94A3B8';
        ctx.fill();
        if (isIndexTip) {
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#FFFFFF';
          ctx.stroke();
        }
      });
      ctx.restore();
    },
    []
  );

  const runLoop = useCallback(() => {
    if (!cameraActiveRef.current) return;
    const video = videoRef.current;
    const landmarker = landmarkerRef.current;
    const cfg = configRef.current;

    if (video && video.readyState >= 2) {
      const now = performance.now();
      // Never process the same video frame twice
      if (video.currentTime !== lastVideoTimeRef.current) {
        lastVideoTimeRef.current = video.currentTime;

        fpsCounterRef.current.frames += 1;
        const fpsElapsed = now - fpsCounterRef.current.windowStart;
        if (fpsElapsed >= 800) {
          fpsCounterRef.current.fps = Math.round((fpsCounterRef.current.frames * 1000) / fpsElapsed);
          fpsCounterRef.current.frames = 0;
          fpsCounterRef.current.windowStart = now;
        }

        let latencyMs = 0;
        let processed = null;

        if (landmarker) {
          const t0 = performance.now();
          const result = landmarker.detectForVideo(video, now);
          latencyMs = performance.now() - t0;

          if (result.landmarks && result.landmarks.length > 0) {
            const rawLms = result.landmarks[0];
            const rawHand = (result.handednesses?.[0]?.[0]?.categoryName === 'Left' ? 'Left' : 'Right') as
              | 'Left'
              | 'Right';
            const score = result.handednesses?.[0]?.[0]?.score ?? 0.9;
            processed = processorRef.current.process(rawLms, rawHand, score, cfg.camera.mirror);
            missingFramesRef.current = 0;
          } else {
            missingFramesRef.current += 1;
            if (missingFramesRef.current === 1) {
              scrollEngineRef.current.stopImmediately();
            }
            if (missingFramesRef.current === 8) {
              processorRef.current.reset();
              if (fsmRef.current.state === SystemState.SCROLLING) {
                fsmRef.current.transition(SystemState.ACTIVE, 'Hand exited frame', true, now);
              }
            }
          }
        }

        // Sync live classifier/FSM parameters
        fsmRef.current.cooldownMs = cfg.system.gestureCooldownMs;
        classifierRef.current.minConfidence = cfg.camera.minTrackingConfidence;
        classifierRef.current.pinchThreshold = cfg.calibration.pinchThreshold;
        classifierRef.current.openPalmHoldMs = cfg.system.openPalmHoldMs;

        const classification = classifierRef.current.update(processed, now);
        const manualOverrideActive = now < manualOverrideUntilRef.current;

        const profile = cfg.scrollProfiles[effectiveProfileRef.current] ?? cfg.scrollProfiles.normal;
        const adaptiveScale = cfg.adaptiveSensitivity ? cfg.calibration.adaptiveScale : 1.0;

        let scrollOut = {
          deltaY: 0,
          deltaX: 0,
          velocityY: 0,
          velocityX: 0,
          inDeadZone: true,
          displacementY: 0,
          displacementX: 0,
        };

        if (processed && classification.stableGesture !== GestureType.NONE) {
          const g = classification.stableGesture;
          const binding = cfg.gestureBindings[g];

          if (binding && binding.enabled) {
            const action = binding.action;

            if (action === ActionType.STOP_CONTROL && classification.holdCompleted) {
              scrollEngineRef.current.stopImmediately();
              if (fsmRef.current.state !== SystemState.STOPPED) {
                fsmRef.current.transition(SystemState.STOPPED, 'Open palm stop gesture', true, now);
                lastNotificationRef.current = 'Gesture control stopped — press Ctrl+Shift+A to resume';
                playHapticTone('stop', cfg.system.audioFeedback);
                onRevealOverlayRef.current();
              }
            } else if (fsmRef.current.state !== SystemState.STOPPED) {
              if (action === ActionType.PAUSE_SCROLL) {
                scrollEngineRef.current.stopImmediately();
                if (fsmRef.current.state === SystemState.SCROLLING || fsmRef.current.state === SystemState.ACTIVE) {
                  fsmRef.current.transition(SystemState.PAUSED, 'Closed fist pause', true, now);
                  lastNotificationRef.current = 'Scrolling paused';
                  playHapticTone('pause', cfg.system.audioFeedback);
                  onRevealOverlayRef.current();
                }
              } else if (action === ActionType.SHOW_STATUS || action === ActionType.TOGGLE_OVERLAY || action === ActionType.CYCLE_PROFILE) {
                if (now - lastThumbsUpTsRef.current > 1400) {
                  lastThumbsUpTsRef.current = now;
                  playHapticTone('confirm', cfg.system.audioFeedback);
                  if (action === ActionType.TOGGLE_OVERLAY) {
                    onToggleOverlayRef.current();
                    lastNotificationRef.current = 'Toggled floating overlay';
                  } else if (action === ActionType.CYCLE_PROFILE) {
                    onCycleProfileRef.current();
                    lastNotificationRef.current = 'Cycled scrolling profile';
                    onRevealOverlayRef.current();
                  } else {
                    lastNotificationRef.current = `AIRFLOW Active · ${effectiveProfileRef.current.toUpperCase()} profile`;
                    onRevealOverlayRef.current();
                  }
                }
              } else if (
                action === ActionType.SCROLL_VERTICAL ||
                action === ActionType.PRECISION_SCROLL ||
                action === ActionType.SCROLL_HORIZONTAL
              ) {
                if (fsmRef.current.state === SystemState.READY || fsmRef.current.state === SystemState.PAUSED) {
                  if (fsmRef.current.transition(SystemState.ACTIVE, `Resumed via ${g}`, false, now)) {
                    playHapticTone('activate', cfg.system.audioFeedback);
                  }
                }
                if (fsmRef.current.state === SystemState.ACTIVE) {
                  if (fsmRef.current.transition(SystemState.SCROLLING, `Scroll mode (${g})`, false, now)) {
                    scrollEngineRef.current.setAnchor(processed.indexTip.x, processed.indexTip.y, now);
                  }
                }
                if (fsmRef.current.state === SystemState.SCROLLING && !manualOverrideActive) {
                  const precisionMultiplier =
                    action === ActionType.PRECISION_SCROLL ? 0.45 : binding.sensitivity;
                  const horizontalMode =
                    action === ActionType.SCROLL_HORIZONTAL && cfg.horizontalScrollEnabled;

                  scrollOut = scrollEngineRef.current.update(
                    processed.indexTip.x,
                    processed.indexTip.y,
                    now,
                    profile,
                    {
                      adaptiveScale,
                      invertScroll: cfg.invertScroll,
                      precisionMultiplier,
                      horizontalMode,
                    }
                  );

                  if (scrollOut.deltaY !== 0 || scrollOut.deltaX !== 0) {
                    onScrollDeltaRef.current(scrollOut.deltaX, scrollOut.deltaY);
                  }
                }
              }
            }
          }
        }

        drawFrame(
          video,
          processed ? processed.landmarks : null,
          scrollEngineRef.current.anchor,
          profile.deadZone,
          fsmRef.current.state,
          cfg.camera.mirror
        );

        // Throttle React state pushes to ~25Hz while rendering canvas at full camera FPS
        if (now - lastUiPushRef.current >= 40) {
          lastUiPushRef.current = now;
          setTelemetry({
            state: fsmRef.current.state,
            cameraActive: true,
            cameraError: null,
            handDetected: Boolean(processed),
            handedness: processed ? processed.handedness : 'None',
            gesture: classification.stableGesture,
            rawGesture: classification.rawGesture,
            confidence: Math.round(classification.confidence * 100),
            holdProgress: classification.holdProgress,
            scroll: scrollOut,
            anchor: scrollEngineRef.current.anchor,
            indexTip: processed ? { x: processed.indexTip.x, y: processed.indexTip.y } : null,
            fps: fpsCounterRef.current.fps,
            latencyMs: Math.round(latencyMs * 10) / 10,
            manualOverrideActive,
            lastNotification: lastNotificationRef.current,
            fingerStates: processed ? processed.fingerStates : null,
            pinchDistanceNorm: processed ? processed.pinchDistanceNorm : 1,
          });
        }
      }
    }

    rafRef.current = requestAnimationFrame(runLoop);
  }, [drawFrame]);

  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      const msg = 'Browser camera API is unavailable in this environment.';
      fsmRef.current.markCameraUnavailable(msg);
      setTelemetry((prev) => ({
        ...prev,
        state: SystemState.CAMERA_UNAVAILABLE,
        cameraActive: false,
        cameraError: msg,
      }));
      return;
    }

    stopCamera('Restarting camera...');
    const cfg = configRef.current;
    const [width, height] = cfg.camera.resolution.split('x').map(Number);

    try {
      const constraints: MediaStreamConstraints = {
        audio: false,
        video: {
          deviceId: cfg.camera.deviceId ? { exact: cfg.camera.deviceId } : undefined,
          width: { ideal: width || 640 },
          height: { ideal: height || 480 },
          frameRate: { ideal: cfg.camera.fps },
        },
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      // Monitor physical camera disconnect
      stream.getVideoTracks().forEach((track) => {
        track.onended = () => {
          stopCamera('Camera disconnected');
        };
      });

      if (!videoRef.current) {
        const vid = document.createElement('video');
        vid.playsInline = true;
        vid.muted = true;
        videoRef.current = vid;
      }
      videoRef.current.srcObject = stream;
      await videoRef.current.play();

      await enumerateCameras();
      await ensureModelLoaded();

      cameraActiveRef.current = true;
      fsmRef.current.transition(SystemState.READY, 'Webcam initialized locally', true);
      fsmRef.current.transition(SystemState.ACTIVE, 'AIRFLOW tracking active', true);
      lastNotificationRef.current = 'Camera active (100% local processing)';
      playHapticTone('activate', cfg.system.audioFeedback);

      setTelemetry((prev) => ({
        ...prev,
        state: fsmRef.current.state,
        cameraActive: true,
        cameraError: null,
        lastNotification: lastNotificationRef.current,
      }));

      onRevealOverlayRef.current();
      rafRef.current = requestAnimationFrame(runLoop);
    } catch (err) {
      const message =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Camera permission denied. Allow webcam access in your browser to enable hand tracking.'
          : 'No active webcam detected. Connect a camera or check device permissions.';
      fsmRef.current.markCameraUnavailable(message);
      setTelemetry((prev) => ({
        ...prev,
        state: SystemState.CAMERA_UNAVAILABLE,
        cameraActive: false,
        cameraError: message,
      }));
    }
  }, [ensureModelLoaded, enumerateCameras, runLoop, stopCamera]);

  const resumeControl = useCallback(() => {
    if (!cameraActiveRef.current) {
      startCamera();
      return;
    }
    fsmRef.current.transition(SystemState.ACTIVE, 'Resumed by user', true);
    lastNotificationRef.current = 'Gesture control resumed';
    playHapticTone('activate', configRef.current.system.audioFeedback);
    onRevealOverlayRef.current();
    setTelemetry((prev) => ({
      ...prev,
      state: fsmRef.current.state,
      lastNotification: lastNotificationRef.current,
    }));
  }, [startCamera]);

  const pauseControl = useCallback(() => {
    scrollEngineRef.current.stopImmediately();
    fsmRef.current.transition(SystemState.PAUSED, 'Paused by user', true);
    lastNotificationRef.current = 'Scrolling paused';
    playHapticTone('pause', configRef.current.system.audioFeedback);
    onRevealOverlayRef.current();
    setTelemetry((prev) => ({
      ...prev,
      state: fsmRef.current.state,
      lastNotification: lastNotificationRef.current,
    }));
  }, []);

  const stopControl = useCallback(() => {
    scrollEngineRef.current.stopImmediately();
    fsmRef.current.emergencyStop('Stopped by user');
    lastNotificationRef.current = 'Gesture control stopped';
    playHapticTone('stop', configRef.current.system.audioFeedback);
    onRevealOverlayRef.current();
    setTelemetry((prev) => ({
      ...prev,
      state: fsmRef.current.state,
      lastNotification: lastNotificationRef.current,
    }));
  }, []);

  const triggerManualOverride = useCallback(() => {
    manualOverrideUntilRef.current = performance.now() + configRef.current.system.manualOverridePauseMs;
    scrollEngineRef.current.stopImmediately();
  }, []);

  // Global keyboard shortcuts (Ctrl+Shift+A, Ctrl+Shift+Escape, Ctrl+Shift+C)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        if (
          fsmRef.current.state === SystemState.STOPPED ||
          fsmRef.current.state === SystemState.PAUSED ||
          fsmRef.current.state === SystemState.READY
        ) {
          resumeControl();
        } else {
          pauseControl();
        }
      } else if (e.ctrlKey && e.shiftKey && e.key === 'Escape') {
        e.preventDefault();
        stopControl();
      } else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        onQuickCalibrateRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pauseControl, resumeControl, stopControl]);

  useEffect(() => {
    enumerateCameras();
    return () => {
      cancelAnimationFrame(rafRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (landmarkerRef.current) {
        landmarkerRef.current.close();
      }
    };
  }, [enumerateCameras]);

  return {
    telemetry,
    cameras,
    modelStatus,
    previewCanvasRef,
    startCamera,
    stopCamera,
    resumeControl,
    pauseControl,
    stopControl,
    triggerManualOverride,
  };
}
