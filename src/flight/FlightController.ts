import * as THREE from 'three';
import type { OrbitalAtmosphereSample } from '../atmosphere/AtmosphereSystem';
import type {
  FlightTelemetry,
  InputState,
  LandingStatus,
  PlanetaryFlightState,
  ShipSpecs,
} from '../core/types';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import type { ComputedUpgradeMultipliers } from '../resources/UpgradeSystem';
import type { ClosestPlanetInfluence } from '../planet/StarSystem';

export const ASTRA01_SPECS: ShipSpecs = {
  name: 'ASTRA-01 Vanguard',
  designation: 'EXP-01',
  dryMassKg: 28000,
  mainAccel: 62,
  retroAccel: 46,
  strafeAccel: 36,
  boostMultiplier: 2.2,
  maxSpeedScm: 260,
  maxSpeedBoost: 640,
  pitchTorqueAccel: 1.45,
  yawTorqueAccel: 1.35,
  rollTorqueAccel: 2.1,
  maxAngularSpeed: 2.25,
  coupledLinearDamping: 2.8,
  coupledAngularDamping: 8.5,
  decoupledAngularDamping: 2.6,
  boostDrainPerSec: 20,
  boostRechargePerSec: 15,
};

export interface OrbitalFlightContext {
  influence: ClosestPlanetInfluence;
  atmosphere: OrbitalAtmosphereSample;
  worldOffset: THREE.Vector3;
}

const MIN_ORBITAL_FLYBY_ALTITUDE = 42;

/**
 * 6DOF Deep Space & Orbital Flyby Flight Controller (IFCS):
 *  - Coupled IFCS & Decoupled Newtonian 6DOF flight
 *  - Boost & Supercruise (2,400 m/s, upgradeable + protected from G-force hull damage)
 *  - Planetary SOI gravity pull, upper-atmosphere skim heating & safe flyby floor
 */
export class FlightController {
  public readonly specs: ShipSpecs;
  private readonly baseSpecs: ShipSpecs;
  public coupledMode = true;
  public landingGearDown = false;
  public isLanded = false;
  public supercruiseActive = false;
  public boostCharge = 100;
  public fuelPercent = 100;
  public hullIntegrity = 100;
  public oxygenPercent = 100;
  private hullDamageScale = 1.0;
  private supercruiseMaxSpeed = 4500;
  private supercruiseDamperTimer = 0;

  private readonly prevVel = new THREE.Vector3();
  private smoothedGForce = 0;
  private lastThrottleOutput = 0;
  private lastRcsActivity = 0;
  private lastBoostActive = false;
  private lastBrakeActive = false;
  private pendingImpactIntensity = 0;

  private latestPlanetary: PlanetaryFlightState = {
    inSOI: false,
    planetName: '',
    altitudeAGL: 9999,
    verticalSpeed: 0,
    gravityG: 0,
    atmoDensity: 0,
    reentryHeat: 0,
    surfaceSlopeDeg: 0,
    isOceanBelow: false,
    landingZoneValid: false,
    isLanded: false,
    landingStatus: 'SPACE',
  };

  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpInvQuat = new THREE.Quaternion();
  private readonly tmpVel = new THREE.Vector3();
  private readonly tmpLocalVel = new THREE.Vector3();
  private readonly tmpAngVel = new THREE.Vector3();
  private readonly tmpLocalAng = new THREE.Vector3();
  private readonly tmpLocalAccel = new THREE.Vector3();
  private readonly tmpWorldAccel = new THREE.Vector3();
  private readonly tmpDeltaVel = new THREE.Vector3();
  private readonly tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly tmpWorldPos = new THREE.Vector3();

  constructor(specs: ShipSpecs = ASTRA01_SPECS) {
    this.baseSpecs = { ...specs };
    this.specs = { ...specs };
  }

  public applyUpgrades(mult: ComputedUpgradeMultipliers): void {
    this.specs.mainAccel = this.baseSpecs.mainAccel * mult.mainThrustScale;
    this.specs.retroAccel = this.baseSpecs.retroAccel * mult.mainThrustScale;
    this.specs.strafeAccel = this.baseSpecs.strafeAccel * mult.mainThrustScale;
    this.specs.maxSpeedBoost = this.baseSpecs.maxSpeedBoost * (0.85 + mult.mainThrustScale * 0.15);
    this.specs.pitchTorqueAccel = this.baseSpecs.pitchTorqueAccel * mult.rcsTorqueScale;
    this.specs.yawTorqueAccel = this.baseSpecs.yawTorqueAccel * mult.rcsTorqueScale;
    this.specs.rollTorqueAccel = this.baseSpecs.rollTorqueAccel * mult.rcsTorqueScale;
    this.specs.boostDrainPerSec = this.baseSpecs.boostDrainPerSec / mult.boostCapacityScale;
    this.specs.boostRechargePerSec = this.baseSpecs.boostRechargePerSec * mult.boostCapacityScale;
    this.hullDamageScale = 1 / mult.maxHullScale;
    this.supercruiseMaxSpeed = 4500 * mult.supercruiseScale;
  }

  public toggleSupercruise(tooCloseToBody: boolean): { active: boolean; reason?: string } {
    if (tooCloseToBody) {
      if (this.supercruiseActive) this.supercruiseDamperTimer = 2.0;
      this.supercruiseActive = false;
      return { active: false, reason: 'Clear planetary atmosphere before engaging Supercruise' };
    }
    if (this.supercruiseActive) {
      this.supercruiseDamperTimer = 2.0;
    }
    this.supercruiseActive = !this.supercruiseActive;
    return { active: this.supercruiseActive };
  }

  public setSupercruise(active: boolean): void {
    if (this.supercruiseActive && !active) {
      this.supercruiseDamperTimer = 2.0;
    }
    this.supercruiseActive = active;
  }

  /** Resets G-force differentiator reference after instant teleports (Hyperjump / Dock / Undock). */
  public syncVelocityReference(vel: THREE.Vector3): void {
    this.prevVel.copy(vel);
    this.smoothedGForce = 0;
    this.supercruiseDamperTimer = Math.max(this.supercruiseDamperTimer, 0.5);
  }

  public toggleCoupledMode(): boolean {
    this.coupledMode = !this.coupledMode;
    return this.coupledMode;
  }

  public stabilizeSpin(physics: PhysicsWorld): void {
    physics.setShipAngularVelocity(new THREE.Vector3(0, 0, 0));
  }

  public repairSystems(): void {
    this.hullIntegrity = 100;
    this.boostCharge = 100;
    this.fuelPercent = 100;
    this.oxygenPercent = 100;
  }

  public triggerImpact(intensity: number): void {
    if (intensity <= 0) return;
    this.hullIntegrity = Math.max(15, this.hullIntegrity - intensity * 12 * this.hullDamageScale);
    this.pendingImpactIntensity = Math.max(this.pendingImpactIntensity, intensity);
  }

  public consumeImpactIntensity(): number {
    const val = this.pendingImpactIntensity;
    this.pendingImpactIntensity = 0;
    return val;
  }

  public update(
    physics: PhysicsWorld,
    input: InputState,
    dt: number,
    orbitalCtx?: OrbitalFlightContext
  ): void {
    const quat = physics.getShipRotation(this.tmpQuat);
    const invQuat = this.tmpInvQuat.copy(quat).invert();
    const vel = physics.getShipLinearVelocity(this.tmpVel);
    const angVel = physics.getShipAngularVelocity(this.tmpAngVel);

    const localVel = this.tmpLocalVel.copy(vel).applyQuaternion(invQuat);
    const localAng = this.tmpLocalAng.copy(angVel).applyQuaternion(invQuat);

    if (this.supercruiseDamperTimer > 0) {
      this.supercruiseDamperTimer = Math.max(0, this.supercruiseDamperTimer - dt);
    }

    const closeFlyby =
      orbitalCtx && orbitalCtx.atmosphere.atmoDensity > 0.35;
    if (this.supercruiseActive && (input.brake || closeFlyby)) {
      this.supercruiseActive = false;
      this.supercruiseDamperTimer = 2.0;
    }

    const hasLinearInput =
      Math.abs(input.throttleForward) > 0.01 ||
      Math.abs(input.strafeRight) > 0.01 ||
      Math.abs(input.strafeUp) > 0.01;
    const boostActive =
      input.boost && this.boostCharge > 1 && hasLinearInput && !input.brake && !this.supercruiseActive;

    if (boostActive) {
      this.boostCharge = Math.max(0, this.boostCharge - this.specs.boostDrainPerSec * dt);
    } else {
      this.boostCharge = Math.min(100, this.boostCharge + this.specs.boostRechargePerSec * dt);
    }

    const boostMult = boostActive ? this.specs.boostMultiplier : 1.0;
    const localAccel = this.tmpLocalAccel.set(0, 0, 0);

    if (input.brake) {
      const brakeStrength = this.specs.retroAccel * 2.1;
      const speed = localVel.length();
      if (speed > 0.08) {
        const stopAccel = Math.min(brakeStrength, speed / Math.max(dt, 0.001));
        localAccel.copy(localVel).normalize().multiplyScalar(-stopAccel);
      } else {
        vel.set(0, 0, 0);
        localVel.set(0, 0, 0);
      }
      this.lastThrottleOutput = -Math.min(1, speed / 40);
    } else if (this.supercruiseActive) {
      const targetCruiseZ = -this.supercruiseMaxSpeed;
      const dz = targetCruiseZ - localVel.z;
      localAccel.z = Math.max(-1450, Math.min(1450, dz * 3.2));
      localAccel.x = -localVel.x * 4.5 + input.strafeRight * this.specs.strafeAccel;
      localAccel.y = -localVel.y * 4.5 + input.strafeUp * this.specs.strafeAccel;
      this.lastThrottleOutput = 1.65;
    } else {
      if (input.throttleForward > 0) {
        localAccel.z -= input.throttleForward * this.specs.mainAccel * boostMult;
      } else if (input.throttleForward < 0) {
        localAccel.z -= input.throttleForward * this.specs.retroAccel * boostMult;
      }

      localAccel.x += input.strafeRight * this.specs.strafeAccel * boostMult;
      localAccel.y += input.strafeUp * this.specs.strafeAccel * boostMult;

      if (this.coupledMode) {
        const damp = this.specs.coupledLinearDamping;
        if (Math.abs(input.strafeRight) < 0.02) {
          localAccel.x += -localVel.x * (damp * 1.45);
        }
        if (Math.abs(input.strafeUp) < 0.02) {
          localAccel.y += -localVel.y * (damp * 1.45);
        }
        if (Math.abs(input.throttleForward) < 0.02) {
          localAccel.z += -localVel.z * (damp * 0.85);
        }
      }

      this.lastThrottleOutput = input.throttleForward * (boostActive ? 1.35 : 1.0);
    }

    const worldAccel = this.tmpWorldAccel.copy(localAccel).applyQuaternion(quat);

    // Subtle orbital gravity & upper-atmosphere drag inside planetary SOI
    if (orbitalCtx) {
      const atmo = orbitalCtx.atmosphere;
      worldAccel.addScaledVector(atmo.gravityAccel, 0.35);
      if (atmo.atmoDensity > 0.02) {
        const speedMag = vel.length();
        worldAccel.addScaledVector(vel, -atmo.atmoDensity * speedMag * 0.0012);
      }
    }

    const nextVel = vel.clone().addScaledVector(worldAccel, dt);

    if (
      this.coupledMode &&
      !hasLinearInput &&
      !input.brake &&
      !this.supercruiseActive &&
      nextVel.lengthSq() < 0.0025
    ) {
      nextVel.set(0, 0, 0);
    }

    const maxSpeed = this.supercruiseActive
      ? this.supercruiseMaxSpeed
      : boostActive
        ? this.specs.maxSpeedBoost
        : this.specs.maxSpeedScm;
    const speedMag = nextVel.length();
    if (speedMag > maxSpeed) {
      const targetSpeed = THREE.MathUtils.lerp(speedMag, maxSpeed, Math.min(1, dt * 3.5));
      nextVel.multiplyScalar(targetSpeed / speedMag);
    }

    physics.setShipLinearVelocity(nextVel);

    // Rotational 6DOF Dynamics
    const targetPitchRate = input.brake ? 0 : input.pitch * this.specs.pitchTorqueAccel;
    const targetYawRate = input.brake ? 0 : input.yaw * this.specs.yawTorqueAccel;
    const targetRollRate = input.brake ? 0 : input.roll * this.specs.rollTorqueAccel;

    if (this.coupledMode || input.brake) {
      const response = input.brake ? 14.0 : this.specs.coupledAngularDamping;
      const alpha = 1 - Math.exp(-response * dt);
      localAng.x = THREE.MathUtils.lerp(localAng.x, targetPitchRate, alpha);
      localAng.y = THREE.MathUtils.lerp(localAng.y, targetYawRate, alpha);
      localAng.z = THREE.MathUtils.lerp(localAng.z, targetRollRate, alpha);
    } else {
      const torqueScale = 2.4;
      localAng.x += input.pitch * this.specs.pitchTorqueAccel * torqueScale * dt;
      localAng.y += input.yaw * this.specs.yawTorqueAccel * torqueScale * dt;
      localAng.z += input.roll * this.specs.rollTorqueAccel * torqueScale * dt;

      const drag = Math.exp(-this.specs.decoupledAngularDamping * dt);
      if (Math.abs(input.pitch) < 0.02) localAng.x *= drag;
      if (Math.abs(input.yaw) < 0.02) localAng.y *= drag;
      if (Math.abs(input.roll) < 0.02) localAng.z *= drag;
    }

    localAng.x = THREE.MathUtils.clamp(localAng.x, -this.specs.maxAngularSpeed, this.specs.maxAngularSpeed);
    localAng.y = THREE.MathUtils.clamp(localAng.y, -this.specs.maxAngularSpeed, this.specs.maxAngularSpeed);
    localAng.z = THREE.MathUtils.clamp(localAng.z, -this.specs.maxAngularSpeed, this.specs.maxAngularSpeed);
    physics.setShipAngularVelocity(localAng.clone().applyQuaternion(quat));

    // Safe orbital flyby envelope so ship never clips inside planets/stars/black hole
    if (orbitalCtx) {
      const { influence, atmosphere, worldOffset } = orbitalCtx;
      const localPos = physics.getShipPosition();
      this.tmpWorldPos.copy(localPos).add(worldOffset);

      if (influence.altitudeAboveSurface < MIN_ORBITAL_FLYBY_ALTITUDE) {
        const clampedWorld = influence.body.position
          .clone()
          .addScaledVector(
            influence.radialUp,
            influence.body.radius + MIN_ORBITAL_FLYBY_ALTITUDE
          );
        physics.setShipPosition(clampedWorld.sub(worldOffset));

        const inward = -nextVel.dot(influence.radialUp);
        if (inward > 0) {
          const bounceVel = nextVel
            .clone()
            .addScaledVector(influence.radialUp, inward * 1.4 + 12);
          physics.setShipLinearVelocity(bounceVel);
          nextVel.copy(bounceVel);
          if (inward > 22) {
            this.triggerImpact(Math.min(1.5, inward / 45));
          }
        }
      }

      const verticalSpeed = nextVel.dot(influence.radialUp);
      const status: LandingStatus =
        atmosphere.atmoDensity > 0.25
          ? 'SKIMMING ATMO'
          : influence.altitudeAboveSurface < 250
            ? 'ORBITAL FLYBY'
            : 'APPROACH';

      this.latestPlanetary = {
        inSOI: true,
        planetName: influence.body.name,
        altitudeAboveSurface: Math.max(0, influence.altitudeAboveSurface),
        altitudeAGL: Math.max(0, influence.altitudeAboveSurface),
        verticalSpeed,
        gravityG: atmosphere.gravityG,
        atmoDensity: atmosphere.atmoDensity,
        reentryHeat: atmosphere.reentryHeat,
        surfaceSlopeDeg: 0,
        isOceanBelow: false,
        landingZoneValid: false,
        isLanded: false,
        landingStatus: status,
      } as PlanetaryFlightState;
    } else {
      this.latestPlanetary = {
        inSOI: false,
        planetName: '',
        altitudeAGL: 9999,
        verticalSpeed: 0,
        gravityG: 0,
        atmoDensity: 0,
        reentryHeat: 0,
        surfaceSlopeDeg: 0,
        isOceanBelow: false,
        landingZoneValid: false,
        isLanded: false,
        landingStatus: 'SPACE',
      };
    }

    // Fuel & inertial-compensated G-force telemetry
    const thrusterEffort =
      Math.abs(input.throttleForward) +
      Math.abs(input.strafeRight) * 0.5 +
      Math.abs(input.strafeUp) * 0.5;
    if (thrusterEffort > 0.01) {
      const burnRate = boostActive ? 0.04 : 0.01;
      this.fuelPercent = Math.max(0, this.fuelPercent - thrusterEffort * burnRate * dt);
    }

    this.tmpDeltaVel.copy(nextVel).sub(this.prevVel);
    const rawInstantG = this.tmpDeltaVel.length() / Math.max(dt, 0.001) / 9.81;
    const scProtected = this.supercruiseActive || this.supercruiseDamperTimer > 0;
    const instantG = scProtected ? Math.min(rawInstantG * 0.08, 3.2) : rawInstantG;
    this.smoothedGForce = THREE.MathUtils.lerp(this.smoothedGForce, instantG, Math.min(1, dt * 8));

    if (!scProtected && instantG > 22) {
      this.hullIntegrity = Math.max(
        15,
        this.hullIntegrity - (instantG - 20) * 0.12 * this.hullDamageScale
      );
      this.pendingImpactIntensity = Math.max(
        this.pendingImpactIntensity,
        Math.min(1.5, (instantG - 20) / 18)
      );
    }

    this.prevVel.copy(nextVel);
    this.lastBoostActive = boostActive;
    this.lastBrakeActive = input.brake;
    this.lastRcsActivity = Math.min(
      1,
      Math.abs(input.strafeRight) +
        Math.abs(input.strafeUp) +
        Math.abs(input.roll) * 0.6 +
        Math.abs(input.pitch) * 0.4 +
        Math.abs(input.yaw) * 0.4 +
        (input.brake && speedMag > 1 ? 0.8 : 0)
    );
  }

  public buildTelemetry(
    physics: PhysicsWorld,
    worldPosition: THREE.Vector3,
    cameraMode: 'chase' | 'cockpit',
    mouseGimbalX: number,
    mouseGimbalY: number
  ): FlightTelemetry {
    const quat = physics.getShipRotation(this.tmpQuat);
    const invQuat = this.tmpInvQuat.copy(quat).invert();
    const vel = physics.getShipLinearVelocity(this.tmpVel);
    const localVel = this.tmpLocalVel.copy(vel).applyQuaternion(invQuat);

    this.tmpEuler.setFromQuaternion(quat, 'YXZ');
    const headingDeg = ((-THREE.MathUtils.radToDeg(this.tmpEuler.y) % 360) + 360) % 360;
    const pitchDeg = THREE.MathUtils.radToDeg(this.tmpEuler.x);
    const rollDeg = THREE.MathUtils.radToDeg(this.tmpEuler.z);

    return {
      speed: vel.length(),
      forwardSpeed: -localVel.z,
      localVelocity: { x: localVel.x, y: localVel.y, z: localVel.z },
      worldPosition: { x: worldPosition.x, y: worldPosition.y, z: worldPosition.z },
      throttleOutput: this.lastThrottleOutput,
      boostActive: this.lastBoostActive,
      boostCharge: this.boostCharge,
      fuelPercent: this.fuelPercent,
      hullIntegrity: this.hullIntegrity,
      oxygenPercent: this.oxygenPercent,
      gForce: this.smoothedGForce,
      coupledMode: this.coupledMode,
      brakeActive: this.lastBrakeActive,
      landingGearDown: false,
      cameraMode,
      headingDeg,
      pitchDeg,
      rollDeg,
      rcsActivity: this.lastRcsActivity,
      mouseGimbalX,
      mouseGimbalY,
      supercruiseActive: this.supercruiseActive,
      planetary: { ...this.latestPlanetary },
    };
  }
}
