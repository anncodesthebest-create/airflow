import { SystemState } from '../types/airflow';

const VALID_TRANSITIONS: Record<SystemState, SystemState[]> = {
  [SystemState.INITIALIZING]: [
    SystemState.READY,
    SystemState.CAMERA_UNAVAILABLE,
    SystemState.ERROR,
  ],
  [SystemState.READY]: [
    SystemState.ACTIVE,
    SystemState.STOPPED,
    SystemState.CAMERA_UNAVAILABLE,
    SystemState.ERROR,
  ],
  [SystemState.ACTIVE]: [
    SystemState.SCROLLING,
    SystemState.PAUSED,
    SystemState.STOPPED,
    SystemState.READY,
    SystemState.CAMERA_UNAVAILABLE,
    SystemState.ERROR,
  ],
  [SystemState.SCROLLING]: [
    SystemState.ACTIVE,
    SystemState.PAUSED,
    SystemState.STOPPED,
    SystemState.CAMERA_UNAVAILABLE,
    SystemState.ERROR,
  ],
  [SystemState.PAUSED]: [
    SystemState.ACTIVE,
    SystemState.SCROLLING,
    SystemState.STOPPED,
    SystemState.CAMERA_UNAVAILABLE,
    SystemState.ERROR,
  ],
  [SystemState.STOPPED]: [
    SystemState.ACTIVE,
    SystemState.READY,
    SystemState.CAMERA_UNAVAILABLE,
    SystemState.ERROR,
  ],
  [SystemState.CAMERA_UNAVAILABLE]: [
    SystemState.INITIALIZING,
    SystemState.READY,
    SystemState.ERROR,
  ],
  [SystemState.ERROR]: [
    SystemState.INITIALIZING,
    SystemState.READY,
    SystemState.STOPPED,
  ],
};

export interface StateEvent {
  previous: SystemState;
  current: SystemState;
  reason: string;
  timestamp: number;
}

export class AirflowStateMachine {
  public state: SystemState = SystemState.INITIALIZING;
  public cooldownMs: number;
  private lastTransitionTs = 0;
  public history: StateEvent[] = [];

  constructor(cooldownMs = 250) {
    this.cooldownMs = cooldownMs;
  }

  public canTransition(target: SystemState, bypassCooldown = false, now = performance.now()): boolean {
    if (target === this.state) return false;
    const allowed = VALID_TRANSITIONS[this.state] ?? [];
    if (!allowed.includes(target)) return false;

    const safetyState =
      target === SystemState.PAUSED ||
      target === SystemState.STOPPED ||
      target === SystemState.CAMERA_UNAVAILABLE ||
      target === SystemState.ERROR;

    if (!bypassCooldown && !safetyState && this.lastTransitionTs > 0) {
      if (now - this.lastTransitionTs < this.cooldownMs) {
        return false;
      }
    }
    return true;
  }

  public transition(target: SystemState, reason: string, bypassCooldown = false, now = performance.now()): boolean {
    if (!this.canTransition(target, bypassCooldown, now)) return false;
    const previous = this.state;
    this.state = target;
    this.lastTransitionTs = now;
    this.history.push({ previous, current: target, reason, timestamp: now });
    if (this.history.length > 60) {
      this.history = this.history.slice(-60);
    }
    return true;
  }

  public markCameraUnavailable(reason = 'Camera disconnected', now = performance.now()): boolean {
    return this.transition(SystemState.CAMERA_UNAVAILABLE, reason, true, now);
  }

  public emergencyStop(reason = 'Emergency shutdown shortcut', now = performance.now()): boolean {
    return this.transition(SystemState.STOPPED, reason, true, now);
  }
}
