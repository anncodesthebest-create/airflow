import { ScrollOutput, ScrollProfileConfig } from '../types/airflow';

export class AdaptiveScrollEngine {
  public anchor: { x: number; y: number } | null = null;
  private lastPos: { x: number; y: number } | null = null;
  private lastTs = 0;
  private velY = 0;
  private velX = 0;
  private prevDirY = 0;
  private dirHoldFrames = 0;

  public setAnchor(x: number, y: number, nowMs = performance.now()): void {
    this.anchor = { x, y };
    this.lastPos = { x, y };
    this.lastTs = nowMs;
    this.velY = 0;
    this.velX = 0;
  }

  public stopImmediately(): ScrollOutput {
    this.anchor = null;
    this.lastPos = null;
    this.lastTs = 0;
    this.velY = 0;
    this.velX = 0;
    this.prevDirY = 0;
    this.dirHoldFrames = 0;
    return {
      deltaY: 0,
      deltaX: 0,
      velocityY: 0,
      velocityX: 0,
      inDeadZone: true,
      displacementY: 0,
      displacementX: 0,
    };
  }

  public update(
    tipX: number,
    tipY: number,
    nowMs: number,
    profile: ScrollProfileConfig,
    options: {
      adaptiveScale: number;
      invertScroll: boolean;
      precisionMultiplier: number;
      horizontalMode: boolean;
    }
  ): ScrollOutput {
    if (!this.anchor || !this.lastPos || this.lastTs === 0) {
      this.setAnchor(tipX, tipY, nowMs);
      return {
        deltaY: 0,
        deltaX: 0,
        velocityY: 0,
        velocityX: 0,
        inDeadZone: true,
        displacementY: 0,
        displacementX: 0,
      };
    }

    const dt = Math.max(0.008, Math.min(0.15, (nowMs - this.lastTs) / 1000));
    const rawDx = tipX - this.lastPos.x;
    const rawDy = tipY - this.lastPos.y;

    // Jump guard blocks sudden single-frame tracking spikes
    if (Math.hypot(rawDx, rawDy) > 0.25) {
      this.lastPos = { x: tipX, y: tipY };
      this.lastTs = nowMs;
      return {
        deltaY: 0,
        deltaX: 0,
        velocityY: this.velY,
        velocityX: this.velX,
        inDeadZone: true,
        displacementY: 0,
        displacementX: 0,
      };
    }

    // Moving index finger UP decreases normalized y => positive dispY => scroll UP
    const dispY = this.anchor.y - tipY;
    const dispX = tipX - this.anchor.x;
    const instVelY = -rawDy / dt;
    const instVelX = rawDx / dt;

    this.lastPos = { x: tipX, y: tipY };
    this.lastTs = nowMs;

    const dead = profile.deadZone;
    const effSens = profile.sensitivity * options.adaptiveScale * options.precisionMultiplier;

    const inDeadY = Math.abs(dispY) <= dead;
    let targetY = 0;
    if (!inDeadY && !options.horizontalMode) {
      const effectiveDispY = Math.sign(dispY) * (Math.abs(dispY) - dead);
      const posComp = Math.sign(effectiveDispY) * Math.pow(Math.abs(effectiveDispY), 1.35) * 115;
      const velComp = Math.max(-20, Math.min(20, instVelY * 8));
      let rawTargetY = (posComp * profile.positionWeight + velComp * profile.velocityWeight) * effSens;

      const desiredDir = rawTargetY > 0 ? 1 : -1;
      if (this.prevDirY !== 0 && desiredDir !== this.prevDirY && Math.abs(dispY) < dead * 1.8) {
        this.dirHoldFrames += 1;
        if (this.dirHoldFrames < 2) {
          rawTargetY = 0;
        } else {
          this.prevDirY = desiredDir;
          this.dirHoldFrames = 0;
        }
      } else {
        this.prevDirY = desiredDir;
        this.dirHoldFrames = 0;
      }

      targetY = Math.max(-profile.maxSpeed, Math.min(profile.maxSpeed, rawTargetY));
    }

    const inDeadX = Math.abs(dispX) <= dead;
    let targetX = 0;
    if (options.horizontalMode && !inDeadX) {
      const effectiveDispX = Math.sign(dispX) * (Math.abs(dispX) - dead);
      const posX = Math.sign(effectiveDispX) * Math.pow(Math.abs(effectiveDispX), 1.3) * 105;
      const velX = Math.max(-16, Math.min(16, instVelX * 7));
      const rawTargetX = (posX * profile.positionWeight + velX * profile.velocityWeight) * effSens;
      targetX = Math.max(-profile.maxSpeed * 0.85, Math.min(profile.maxSpeed * 0.85, rawTargetX));
    }

    const alphaY = Math.abs(targetY) > Math.abs(this.velY) ? profile.acceleration : profile.deceleration;
    const alphaX = Math.abs(targetX) > Math.abs(this.velX) ? profile.acceleration : profile.deceleration;

    this.velY += (targetY - this.velY) * alphaY;
    this.velX += (targetX - this.velX) * alphaX;

    if (Math.abs(this.velY) < 0.08 && targetY === 0) this.velY = 0;
    if (Math.abs(this.velX) < 0.08 && targetX === 0) this.velX = 0;

    const deltaY = options.invertScroll ? -this.velY : this.velY;
    return {
      deltaY,
      deltaX: this.velX,
      velocityY: this.velY,
      velocityX: this.velX,
      inDeadZone: options.horizontalMode ? inDeadX : inDeadY,
      displacementY: dispY,
      displacementX: dispX,
    };
  }
}
