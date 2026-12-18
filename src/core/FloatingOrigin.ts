import * as THREE from 'three';

/**
 * Floating Origin Manager
 * Maintains double-precision logical universe coordinates while rebasing
 * Three.js / Rapier3D render-space coordinates whenever the player moves
 * beyond `thresholdMeters`, eliminating float32 vertex jitter at space scales.
 */
export class FloatingOrigin {
  public readonly worldOffset = new THREE.Vector3(0, 0, 0);
  public shiftCount = 0;
  private readonly thresholdMeters: number;

  constructor(thresholdMeters = 4000) {
    this.thresholdMeters = thresholdMeters;
  }

  /**
   * Checks if the local ship position exceeds threshold.
   * If so, returns the shift delta (Vector3) that callers must subtract from
   * all local scene & physics positions; otherwise returns null.
   */
  public checkAndComputeShift(localPlayerPos: THREE.Vector3): THREE.Vector3 | null {
    if (localPlayerPos.length() < this.thresholdMeters) {
      return null;
    }
    const shift = localPlayerPos.clone();
    this.worldOffset.add(shift);
    this.shiftCount += 1;
    return shift;
  }

  /** Convert local render position to true double-precision world coordinates */
  public localToWorld(localPos: THREE.Vector3, target = new THREE.Vector3()): THREE.Vector3 {
    return target.copy(localPos).add(this.worldOffset);
  }

  /** Convert true world coordinates into current local render coordinates */
  public worldToLocal(worldPos: THREE.Vector3, target = new THREE.Vector3()): THREE.Vector3 {
    return target.copy(worldPos).sub(this.worldOffset);
  }
}
