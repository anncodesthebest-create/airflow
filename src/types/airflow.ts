export enum SystemState {
  INITIALIZING = 'INITIALIZING',
  READY = 'READY',
  ACTIVE = 'ACTIVE',
  SCROLLING = 'SCROLLING',
  PAUSED = 'PAUSED',
  STOPPED = 'STOPPED',
  CAMERA_UNAVAILABLE = 'CAMERA_UNAVAILABLE',
  ERROR = 'ERROR',
}

export enum GestureType {
  NONE = 'NONE',
  INDEX_SCROLL = 'INDEX_SCROLL',
  CLOSED_FIST = 'CLOSED_FIST',
  OPEN_PALM = 'OPEN_PALM',
  PINCH = 'PINCH',
  TWO_FINGERS = 'TWO_FINGERS',
  THUMBS_UP = 'THUMBS_UP',
}

export enum ActionType {
  NONE = 'NONE',
  SCROLL_VERTICAL = 'SCROLL_VERTICAL',
  SCROLL_HORIZONTAL = 'SCROLL_HORIZONTAL',
  PRECISION_SCROLL = 'PRECISION_SCROLL',
  PAUSE_SCROLL = 'PAUSE_SCROLL',
  STOP_CONTROL = 'STOP_CONTROL',
  SHOW_STATUS = 'SHOW_STATUS',
  TOGGLE_OVERLAY = 'TOGGLE_OVERLAY',
  CYCLE_PROFILE = 'CYCLE_PROFILE',
}

export type ScrollProfileKey = 'precision' | 'normal' | 'fast';

export type DashboardTab =
  | 'home'
  | 'gestures'
  | 'scroll'
  | 'camera'
  | 'appearance'
  | 'system'
  | 'desktop';

export type TestAppKey = 'browser' | 'pdf' | 'spreadsheet' | 'explorer';

export interface Point3D {
  x: number;
  y: number;
  z: number;
}

export interface FingerStates {
  thumb: boolean;
  index: boolean;
  middle: boolean;
  ring: boolean;
  pinky: boolean;
}

export interface ProcessedHand {
  landmarks: Point3D[];
  handedness: 'Left' | 'Right';
  confidence: number;
  palmCenter: Point3D;
  indexTip: Point3D;
  thumbTip: Point3D;
  middleTip: Point3D;
  ringTip: Point3D;
  pinkyTip: Point3D;
  handScale: number;
  pinchDistanceNorm: number;
  fingerStates: FingerStates;
  palmAngleDeg: number;
}

export interface GestureClassification {
  rawGesture: GestureType;
  stableGesture: GestureType;
  confidence: number;
  holdProgress: number;
  holdCompleted: boolean;
}

export interface ScrollProfileConfig {
  sensitivity: number;
  maxSpeed: number;
  acceleration: number;
  deceleration: number;
  deadZone: number;
  velocityWeight: number;
  positionWeight: number;
}

export interface GestureBindingConfig {
  enabled: boolean;
  action: ActionType;
  sensitivity: number;
}

export interface ScrollOutput {
  deltaY: number;
  deltaX: number;
  velocityY: number;
  velocityX: number;
  inDeadZone: boolean;
  displacementY: number;
  displacementX: number;
}

export interface CalibrationConfig {
  completed: boolean;
  neutralY: number;
  movementSpan: number;
  pinchThreshold: number;
  adaptiveScale: number;
}

export interface AirflowConfig {
  activeProfile: ScrollProfileKey;
  adaptiveSensitivity: boolean;
  invertScroll: boolean;
  horizontalScrollEnabled: boolean;
  appSpecificProfilesEnabled: boolean;
  scrollProfiles: Record<ScrollProfileKey, ScrollProfileConfig>;
  appProfiles: Record<string, ScrollProfileKey>;
  gestureBindings: Record<Exclude<GestureType, GestureType.NONE>, GestureBindingConfig>;
  camera: {
    deviceId: string;
    resolution: '640x480' | '1280x720';
    fps: 30 | 60;
    mirror: boolean;
    minDetectionConfidence: number;
    minTrackingConfidence: number;
    handednessMode: 'auto' | 'right' | 'left';
  };
  overlay: {
    opacity: number;
    scale: number;
    autoHideSeconds: number;
    compactMode: boolean;
    theme: 'dark' | 'light';
    posX: number;
    posY: number;
  };
  system: {
    launchOnStartup: boolean;
    runInBackground: boolean;
    toggleShortcut: string;
    emergencyStopShortcut: string;
    quickCalibrateShortcut: string;
    audioFeedback: boolean;
    manualOverridePauseMs: number;
    openPalmHoldMs: number;
    gestureCooldownMs: number;
    multiMonitorClamp: boolean;
    largeIndicators: boolean;
  };
  calibration: CalibrationConfig;
}

export interface TelemetrySnapshot {
  state: SystemState;
  cameraActive: boolean;
  cameraError: string | null;
  handDetected: boolean;
  handedness: 'Left' | 'Right' | 'None';
  gesture: GestureType;
  rawGesture: GestureType;
  confidence: number;
  holdProgress: number;
  scroll: ScrollOutput;
  anchor: { x: number; y: number } | null;
  indexTip: { x: number; y: number } | null;
  fps: number;
  latencyMs: number;
  manualOverrideActive: boolean;
  lastNotification: string | null;
  fingerStates: FingerStates | null;
  pinchDistanceNorm: number;
}

export const DEFAULT_CONFIG: AirflowConfig = {
  activeProfile: 'normal',
  adaptiveSensitivity: true,
  invertScroll: false,
  horizontalScrollEnabled: true,
  appSpecificProfilesEnabled: true,
  scrollProfiles: {
    precision: {
      sensitivity: 0.55,
      maxSpeed: 10,
      acceleration: 0.16,
      deceleration: 0.26,
      deadZone: 0.038,
      velocityWeight: 0.35,
      positionWeight: 0.65,
    },
    normal: {
      sensitivity: 1.0,
      maxSpeed: 22,
      acceleration: 0.24,
      deceleration: 0.18,
      deadZone: 0.032,
      velocityWeight: 0.45,
      positionWeight: 0.55,
    },
    fast: {
      sensitivity: 1.65,
      maxSpeed: 38,
      acceleration: 0.34,
      deceleration: 0.14,
      deadZone: 0.026,
      velocityWeight: 0.55,
      positionWeight: 0.45,
    },
  },
  appProfiles: {
    'Google Chrome (Browser)': 'normal',
    'Adobe Acrobat (PDF Reader)': 'precision',
    'Microsoft Excel (Spreadsheet)': 'precision',
    'Windows File Explorer': 'fast',
    'Microsoft Word': 'precision',
    'Notion': 'normal',
  },
  gestureBindings: {
    [GestureType.INDEX_SCROLL]: {
      enabled: true,
      action: ActionType.SCROLL_VERTICAL,
      sensitivity: 1.0,
    },
    [GestureType.CLOSED_FIST]: {
      enabled: true,
      action: ActionType.PAUSE_SCROLL,
      sensitivity: 1.0,
    },
    [GestureType.OPEN_PALM]: {
      enabled: true,
      action: ActionType.STOP_CONTROL,
      sensitivity: 1.0,
    },
    [GestureType.PINCH]: {
      enabled: true,
      action: ActionType.PRECISION_SCROLL,
      sensitivity: 0.48,
    },
    [GestureType.TWO_FINGERS]: {
      enabled: true,
      action: ActionType.SCROLL_HORIZONTAL,
      sensitivity: 0.85,
    },
    [GestureType.THUMBS_UP]: {
      enabled: true,
      action: ActionType.SHOW_STATUS,
      sensitivity: 1.0,
    },
  },
  camera: {
    deviceId: '',
    resolution: '640x480',
    fps: 30,
    mirror: true,
    minDetectionConfidence: 0.65,
    minTrackingConfidence: 0.6,
    handednessMode: 'auto',
  },
  overlay: {
    opacity: 0.88,
    scale: 1.0,
    autoHideSeconds: 4.0,
    compactMode: false,
    theme: 'dark',
    posX: 28,
    posY: 84,
  },
  system: {
    launchOnStartup: false,
    runInBackground: true,
    toggleShortcut: 'Ctrl+Shift+A',
    emergencyStopShortcut: 'Ctrl+Shift+Esc',
    quickCalibrateShortcut: 'Ctrl+Shift+C',
    audioFeedback: true,
    manualOverridePauseMs: 1200,
    openPalmHoldMs: 650,
    gestureCooldownMs: 250,
    multiMonitorClamp: true,
    largeIndicators: false,
  },
  calibration: {
    completed: false,
    neutralY: 0.52,
    movementSpan: 0.28,
    pinchThreshold: 0.34,
    adaptiveScale: 1.0,
  },
};

export const GESTURE_LABELS: Record<GestureType, string> = {
  [GestureType.NONE]: 'No Gesture',
  [GestureType.INDEX_SCROLL]: 'Index Finger',
  [GestureType.CLOSED_FIST]: 'Closed Fist',
  [GestureType.OPEN_PALM]: 'Open Palm',
  [GestureType.PINCH]: 'Pinch',
  [GestureType.TWO_FINGERS]: 'Two Fingers',
  [GestureType.THUMBS_UP]: 'Thumbs Up',
};

export const ACTION_LABELS: Record<ActionType, string> = {
  [ActionType.NONE]: 'Unassigned',
  [ActionType.SCROLL_VERTICAL]: 'Vertical Scroll',
  [ActionType.SCROLL_HORIZONTAL]: 'Horizontal Scroll',
  [ActionType.PRECISION_SCROLL]: 'Precision Scroll',
  [ActionType.PAUSE_SCROLL]: 'Pause Scrolling',
  [ActionType.STOP_CONTROL]: 'Stop Gesture Control',
  [ActionType.SHOW_STATUS]: 'Quick Status Notification',
  [ActionType.TOGGLE_OVERLAY]: 'Show / Hide Overlay',
  [ActionType.CYCLE_PROFILE]: 'Cycle Scroll Profile',
};
