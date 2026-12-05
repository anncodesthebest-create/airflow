import {
  FingerStates,
  GestureClassification,
  GestureType,
  Point3D,
  ProcessedHand,
} from '../types/airflow';

const WRIST = 0;
const THUMB_IP = 3;
const THUMB_TIP = 4;
const INDEX_MCP = 5;
const INDEX_PIP = 6;
const INDEX_TIP = 8;
const MIDDLE_MCP = 9;
const MIDDLE_PIP = 10;
const MIDDLE_TIP = 12;
const RING_MCP = 13;
const RING_PIP = 14;
const RING_TIP = 16;
const PINKY_MCP = 17;
const PINKY_PIP = 18;
const PINKY_TIP = 20;

export const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

function dist2d(a: Point3D, b: Point3D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export class LandmarkProcessor {
  private prev: Point3D[] | null = null;
  private readonly baseAlpha: number;

  constructor(baseAlpha = 0.42) {
    this.baseAlpha = baseAlpha;
  }

  public reset(): void {
    this.prev = null;
  }

  public process(
    raw: Point3D[],
    handedness: 'Left' | 'Right',
    confidence: number,
    mirrored: boolean
  ): ProcessedHand {
    const pts = this.smooth(raw);
    const palmIds = [WRIST, INDEX_MCP, MIDDLE_MCP, RING_MCP, PINKY_MCP];
    const palmCenter: Point3D = {
      x: palmIds.reduce((s, i) => s + pts[i].x, 0) / palmIds.length,
      y: palmIds.reduce((s, i) => s + pts[i].y, 0) / palmIds.length,
      z: palmIds.reduce((s, i) => s + pts[i].z, 0) / palmIds.length,
    };

    const wrist = pts[WRIST];
    const handScale = Math.max(0.04, dist2d(wrist, pts[MIDDLE_MCP]));

    const fingerStates: FingerStates = {
      thumb: this.isThumbExtended(pts, palmCenter, handScale),
      index: this.isFingerExtended(pts[INDEX_MCP], pts[INDEX_PIP], pts[INDEX_TIP], wrist),
      middle: this.isFingerExtended(pts[MIDDLE_MCP], pts[MIDDLE_PIP], pts[MIDDLE_TIP], wrist),
      ring: this.isFingerExtended(pts[RING_MCP], pts[RING_PIP], pts[RING_TIP], wrist),
      pinky: this.isFingerExtended(pts[PINKY_MCP], pts[PINKY_PIP], pts[PINKY_TIP], wrist),
    };

    const pinchDistanceNorm = dist2d(pts[THUMB_TIP], pts[INDEX_TIP]) / handScale;
    const palmAngleDeg = (Math.atan2(pts[MIDDLE_MCP].y - wrist.y, pts[MIDDLE_MCP].x - wrist.x) * 180) / Math.PI;
    const effectiveHand: 'Left' | 'Right' = mirrored
      ? handedness === 'Right'
        ? 'Left'
        : 'Right'
      : handedness;

    return {
      landmarks: pts,
      handedness: effectiveHand,
      confidence,
      palmCenter,
      indexTip: pts[INDEX_TIP],
      thumbTip: pts[THUMB_TIP],
      middleTip: pts[MIDDLE_TIP],
      ringTip: pts[RING_TIP],
      pinkyTip: pts[PINKY_TIP],
      handScale,
      pinchDistanceNorm,
      fingerStates,
      palmAngleDeg,
    };
  }

  private smooth(raw: Point3D[]): Point3D[] {
    if (!this.prev || this.prev.length !== raw.length) {
      this.prev = raw.map((p) => ({ x: p.x, y: p.y, z: p.z }));
      return this.prev;
    }

    const out = raw.map((curr, i) => {
      const p = this.prev![i];
      const delta = dist2d(p, curr);
      const alpha = Math.min(0.88, this.baseAlpha + delta * 3.0);
      return {
        x: p.x + alpha * (curr.x - p.x),
        y: p.y + alpha * (curr.y - p.y),
        z: p.z + alpha * (curr.z - p.z),
      };
    });
    this.prev = out;
    return out;
  }

  private isFingerExtended(mcp: Point3D, pip: Point3D, tip: Point3D, wrist: Point3D): boolean {
    const tipDist = dist2d(tip, wrist);
    const pipDist = dist2d(pip, wrist);
    const mcpDist = dist2d(mcp, wrist);
    return tipDist > pipDist * 1.12 && tipDist > mcpDist * 1.25;
  }

  private isThumbExtended(pts: Point3D[], palmCenter: Point3D, handScale: number): boolean {
    const tipToPalm = dist2d(pts[THUMB_TIP], palmCenter);
    const ipToPalm = dist2d(pts[THUMB_IP], palmCenter);
    const tipToIndexMcp = dist2d(pts[THUMB_TIP], pts[INDEX_MCP]);
    return tipToPalm > ipToPalm * 1.08 && tipToIndexMcp > handScale * 0.48;
  }
}

export class TemporalGestureClassifier {
  private window: GestureType[] = [];
  private stable: GestureType = GestureType.NONE;
  private holdGesture: GestureType = GestureType.NONE;
  private holdStartMs = 0;

  public windowSize = 5;
  public minConfidence = 0.6;
  public pinchThreshold = 0.34;
  public openPalmHoldMs = 650;

  public reset(): void {
    this.window = [];
    this.stable = GestureType.NONE;
    this.holdGesture = GestureType.NONE;
    this.holdStartMs = 0;
  }

  public classifyFrame(hand: ProcessedHand | null): GestureType {
    if (!hand || hand.confidence < this.minConfidence) return GestureType.NONE;

    const { thumb, index, middle, ring, pinky } = hand.fingerStates;

    // Guard pinch so closed fists never falsely register as pinch
    const indexTipDist = dist2d(hand.landmarks[INDEX_TIP], hand.landmarks[WRIST]);
    const indexMcpDist = dist2d(hand.landmarks[INDEX_MCP], hand.landmarks[WRIST]);
    if (
      hand.pinchDistanceNorm <= this.pinchThreshold &&
      indexTipDist > indexMcpDist * 1.15 &&
      !(middle && ring && pinky)
    ) {
      return GestureType.PINCH;
    }

    if (thumb && index && middle && ring && pinky) {
      return GestureType.OPEN_PALM;
    }

    if (!thumb && !index && !middle && !ring && !pinky) {
      return GestureType.CLOSED_FIST;
    }

    if (thumb && !index && !middle && !ring && !pinky) {
      const thumbTip = hand.landmarks[THUMB_TIP];
      const thumbIp = hand.landmarks[THUMB_IP];
      const wrist = hand.landmarks[WRIST];
      if (thumbTip.y < thumbIp.y && thumbTip.y < wrist.y) {
        return GestureType.THUMBS_UP;
      }
      return GestureType.CLOSED_FIST;
    }

    if (index && middle && !ring && !pinky) {
      return GestureType.TWO_FINGERS;
    }

    if (index && !middle && !ring && !pinky) {
      return GestureType.INDEX_SCROLL;
    }

    return GestureType.NONE;
  }

  public update(hand: ProcessedHand | null, nowMs = performance.now()): GestureClassification {
    const rawGesture = this.classifyFrame(hand);
    this.window.push(rawGesture);
    if (this.window.length > this.windowSize) {
      this.window.shift();
    }

    const counts = new Map<GestureType, number>();
    for (const g of this.window) {
      counts.set(g, (counts.get(g) ?? 0) + 1);
    }

    let topGesture = GestureType.NONE;
    let topCount = 0;
    for (const [g, count] of counts.entries()) {
      if (count > topCount) {
        topGesture = g;
        topCount = count;
      }
    }

    const requiredVotes = Math.max(2, Math.floor(this.window.length / 2) + 1);
    if (topCount >= requiredVotes) {
      this.stable = topGesture;
    }

    let holdProgress = 1;
    let holdCompleted = true;

    if (this.stable === GestureType.OPEN_PALM) {
      if (this.holdGesture !== GestureType.OPEN_PALM) {
        this.holdGesture = GestureType.OPEN_PALM;
        this.holdStartMs = nowMs;
      }
      const elapsed = Math.max(0, nowMs - this.holdStartMs);
      holdProgress = Math.min(1, elapsed / Math.max(80, this.openPalmHoldMs));
      holdCompleted = elapsed >= this.openPalmHoldMs;
    } else {
      this.holdGesture = this.stable;
      this.holdStartMs = nowMs;
    }

    const confidence = (hand?.confidence ?? 0) * (topCount / Math.max(1, this.window.length));
    return {
      rawGesture,
      stableGesture: this.stable,
      confidence,
      holdProgress,
      holdCompleted,
    };
  }
}
