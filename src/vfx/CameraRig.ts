import * as THREE from 'three';
import type { CameraMode, FlightTelemetry, InputState } from '../core/types';
import type { Spaceship } from '../spaceship/Spaceship';

/**
 * Dual-mode gimbal-free spacecraft camera rig:
 * - Third-Person Chase Camera: pure Quaternion-Slerp ship-relative spring arm.
 *   Never gimbal-locks or flips during 360° loops/rolls, and never falls behind
 *   at high speeds (ship stays hero-framed at 17–21m even at 640 m/s boost).
 * - First-Person Cockpit Camera: locked synchronously to current-frame ship transform
 *   with subtle bounded G-force head sway and zero 1-frame jitter.
 */
export class CameraRig {
  public mode: CameraMode = 'chase';
  private readonly camera: THREE.PerspectiveCamera;

  private readonly baseChaseOffset = new THREE.Vector3(0, 4.4, 17.5);
  private readonly chaseQuat = new THREE.Quaternion();
  private readonly chasePitchTilt = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(1, 0, 0),
    -0.095 // gentle downward look framing ship & horizon cleanly
  );

  private smoothedPullback = 0;
  private smoothedLagX = 0;
  private smoothedLagY = 0;
  private freeLookYaw = 0;
  private freeLookPitch = 0;
  private currentFov = 60;
  private initialized = false;

  // Scratch objects
  private readonly tmpOffset = new THREE.Vector3();
  private readonly tmpFreeQuat = new THREE.Quaternion();
  private readonly tmpFinalQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
  }

  public toggleMode(): CameraMode {
    this.mode = this.mode === 'chase' ? 'cockpit' : 'chase';
    this.freeLookYaw = 0;
    this.freeLookPitch = 0;
    this.initialized = false;
    return this.mode;
  }

  public shiftOrigin(delta: THREE.Vector3): void {
    this.camera.position.sub(delta);
  }

  public update(
    ship: Spaceship,
    telemetry: FlightTelemetry,
    input: InputState,
    dt: number
  ): void {
    // Handle Alt free-look orbit / cockpit head-turn
    if (input.freeLook) {
      this.freeLookYaw -= input.freeLookDeltaX * 0.004;
      this.freeLookPitch -= input.freeLookDeltaY * 0.004;
      const maxPitch = this.mode === 'cockpit' ? 0.65 : 1.15;
      const maxYaw = this.mode === 'cockpit' ? 1.25 : Math.PI;
      this.freeLookPitch = THREE.MathUtils.clamp(this.freeLookPitch, -maxPitch, maxPitch);
      this.freeLookYaw = THREE.MathUtils.clamp(this.freeLookYaw, -maxYaw, maxYaw);
    } else {
      const recenter = Math.exp(-8.0 * dt);
      this.freeLookYaw *= recenter;
      this.freeLookPitch *= recenter;
      if (Math.abs(this.freeLookYaw) < 0.001) this.freeLookYaw = 0;
      if (Math.abs(this.freeLookPitch) < 0.001) this.freeLookPitch = 0;
    }

    // Use exact same-frame ship position & quaternion (zero 1-frame stale matrixWorld lag)
    const shipPos = ship.root.position;
    const shipQuat = ship.root.quaternion;

    // Subtle dynamic FOV boost kick for authentic speed sensation
    const baseFov = this.mode === 'cockpit' ? 66 : 60;
    const speedFovBoost =
      Math.min(8, (telemetry.speed / 320) * 5) + (telemetry.boostActive ? 5.0 : 0);
    this.currentFov = THREE.MathUtils.lerp(
      this.currentFov,
      baseFov + speedFovBoost,
      Math.min(1, dt * 6)
    );
    if (Math.abs(this.camera.fov - this.currentFov) > 0.02) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    if (this.mode === 'cockpit') {
      // Exact pilot eye position inside armored canopy + tiny bounded G-force inertia sway
      const swayX = THREE.MathUtils.clamp(-telemetry.localVelocity.x * 0.0008, -0.035, 0.035);
      const swayY = THREE.MathUtils.clamp(-telemetry.localVelocity.y * 0.0008, -0.025, 0.025);
      const swayZ = THREE.MathUtils.clamp(telemetry.throttleOutput * 0.03, -0.03, 0.04);

      this.tmpOffset.copy(ship.cockpitAnchor.position);
      this.tmpOffset.x += swayX;
      this.tmpOffset.y += swayY;
      this.tmpOffset.z += swayZ;
      this.tmpOffset.applyQuaternion(shipQuat).add(shipPos);

      this.camera.position.copy(this.tmpOffset);

      this.tmpEuler.set(this.freeLookPitch, this.freeLookYaw, 0, 'YXZ');
      this.tmpFreeQuat.setFromEuler(this.tmpEuler);
      this.camera.quaternion.copy(shipQuat).multiply(this.tmpFreeQuat);
      return;
    }

    // =========================================================================
    // THIRD-PERSON CHASE CAMERA (Gimbal-Free Quaternion Slerp + Bounded Offset)
    // =========================================================================
    if (!this.initialized) {
      this.chaseQuat.copy(shipQuat);
      this.smoothedPullback = 0;
      this.smoothedLagX = 0;
      this.smoothedLagY = 0;
      this.initialized = true;
    } else {
      // Pure quaternion slerp handles 360° loops & inverted rolls with ZERO flip/singularity
      const rotAlpha = 1 - Math.exp(-10.5 * dt);
      this.chaseQuat.slerp(shipQuat, rotAlpha);
    }

    // Bounded speed pullback & gentle steering peek (never lets ship fly away or clip camera)
    const targetPullback =
      Math.min(2.6, telemetry.speed * 0.005) + (telemetry.boostActive ? 1.6 : 0);
    const targetLagX = THREE.MathUtils.clamp(-input.yaw * 1.15 - input.strafeRight * 0.7, -1.6, 1.6);
    const targetLagY = THREE.MathUtils.clamp(input.pitch * 0.75 - input.strafeUp * 0.5, -1.1, 1.1);

    const smoothAlpha = 1 - Math.exp(-7.5 * dt);
    this.smoothedPullback = THREE.MathUtils.lerp(this.smoothedPullback, targetPullback, smoothAlpha);
    this.smoothedLagX = THREE.MathUtils.lerp(this.smoothedLagX, targetLagX, smoothAlpha);
    this.smoothedLagY = THREE.MathUtils.lerp(this.smoothedLagY, targetLagY, smoothAlpha);

    // Apply optional Alt free-orbit rotation on top of chaseQuat
    this.tmpEuler.set(this.freeLookPitch, this.freeLookYaw, 0, 'YXZ');
    this.tmpFreeQuat.setFromEuler(this.tmpEuler);
    this.tmpFinalQuat.copy(this.chaseQuat).multiply(this.tmpFreeQuat);

    this.tmpOffset.set(
      this.baseChaseOffset.x + this.smoothedLagX,
      this.baseChaseOffset.y + this.smoothedLagY,
      this.baseChaseOffset.z + this.smoothedPullback
    );
    this.tmpOffset.applyQuaternion(this.tmpFinalQuat).add(shipPos);

    this.camera.position.copy(this.tmpOffset);
    this.camera.quaternion.copy(this.tmpFinalQuat).multiply(this.chasePitchTilt);
  }
}
