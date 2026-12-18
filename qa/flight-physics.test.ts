import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FloatingOrigin } from '../src/core/FloatingOrigin';
import type { FlightTelemetry, InputState } from '../src/core/types';
import { ASTRA01_SPECS, FlightController } from '../src/flight/FlightController';
import { PhysicsWorld } from '../src/physics/PhysicsWorld';
import type { Spaceship } from '../src/spaceship/Spaceship';
import { CameraRig } from '../src/vfx/CameraRig';

function neutralInput(overrides: Partial<InputState> = {}): InputState {
  return {
    throttleForward: 0,
    strafeRight: 0,
    strafeUp: 0,
    pitch: 0,
    yaw: 0,
    roll: 0,
    boost: false,
    brake: false,
    freeLook: false,
    freeLookDeltaX: 0,
    freeLookDeltaY: 0,
    lookDeltaX: 0,
    lookDeltaY: 0,
    sprint: false,
    ...overrides,
  };
}

describe('PROJECT ASTRA Phase 1 — 6DOF Flight Physics & Floating Origin', () => {
  it('accelerates forward (-Z) on throttle and boosts faster while draining boost capacitor', async () => {
    const physics = new PhysicsWorld();
    await physics.init();
    physics.createShipBody(new THREE.Vector3(0, 0, 0), ASTRA01_SPECS.dryMassKg);
    const flight = new FlightController(ASTRA01_SPECS);

    const dt = 1 / 60;
    for (let i = 0; i < 60; i++) {
      flight.update(physics, neutralInput({ throttleForward: 1 }), dt);
      physics.step(dt);
    }
    const normalSpeed = physics.getShipLinearVelocity().length();
    expect(normalSpeed).toBeGreaterThan(40);
    expect(physics.getShipPosition().z).toBeLessThan(-15);

    const chargeBeforeBoost = flight.boostCharge;
    for (let i = 0; i < 60; i++) {
      flight.update(physics, neutralInput({ throttleForward: 1, boost: true }), dt);
      physics.step(dt);
    }
    const boostedSpeed = physics.getShipLinearVelocity().length();
    expect(boostedSpeed).toBeGreaterThan(normalSpeed + 50);
    expect(flight.boostCharge).toBeLessThan(chargeBeforeBoost);

    physics.dispose();
  });

  it('conserves linear momentum in Decoupled mode and damps drift in Coupled mode', async () => {
    const physics = new PhysicsWorld();
    await physics.init();
    physics.createShipBody(new THREE.Vector3(0, 0, 0), ASTRA01_SPECS.dryMassKg);
    const flight = new FlightController(ASTRA01_SPECS);
    flight.toggleCoupledMode(); // switch to DECOUPLED
    expect(flight.coupledMode).toBe(false);

    const dt = 1 / 60;
    for (let i = 0; i < 30; i++) {
      flight.update(physics, neutralInput({ throttleForward: 1, strafeRight: 0.5 }), dt);
      physics.step(dt);
    }
    const speedAfterBurn = physics.getShipLinearVelocity().length();
    expect(speedAfterBurn).toBeGreaterThan(20);

    // Coast 1 second with zero input -> velocity must be conserved in Decoupled mode
    for (let i = 0; i < 60; i++) {
      flight.update(physics, neutralInput(), dt);
      physics.step(dt);
    }
    const coastSpeed = physics.getShipLinearVelocity().length();
    expect(Math.abs(coastSpeed - speedAfterBurn)).toBeLessThan(0.5);

    // Now re-enable COUPLED mode -> IFCS automatically damps velocity down
    flight.toggleCoupledMode();
    expect(flight.coupledMode).toBe(true);
    for (let i = 0; i < 90; i++) {
      flight.update(physics, neutralInput(), dt);
      physics.step(dt);
    }
    const dampedSpeed = physics.getShipLinearVelocity().length();
    expect(dampedSpeed).toBeLessThan(coastSpeed * 0.35);

    physics.dispose();
  });

  it('rapidly halts vessel when Space Brake (X) is engaged', async () => {
    const physics = new PhysicsWorld();
    await physics.init();
    physics.createShipBody(new THREE.Vector3(0, 0, 0), ASTRA01_SPECS.dryMassKg);
    const flight = new FlightController(ASTRA01_SPECS);

    physics.setShipLinearVelocity(new THREE.Vector3(0, 0, -90));
    const dt = 1 / 60;
    for (let i = 0; i < 120; i++) {
      flight.update(physics, neutralInput({ brake: true }), dt);
      physics.step(dt);
    }
    expect(physics.getShipLinearVelocity().length()).toBeLessThan(1.0);

    physics.dispose();
  });

  it('applies pitch, yaw, and roll angular torque and damps rotation cleanly', async () => {
    const physics = new PhysicsWorld();
    await physics.init();
    physics.createShipBody(new THREE.Vector3(0, 0, 0), ASTRA01_SPECS.dryMassKg);
    const flight = new FlightController(ASTRA01_SPECS);

    const dt = 1 / 60;
    for (let i = 0; i < 30; i++) {
      flight.update(physics, neutralInput({ pitch: 1, yaw: 0.8, roll: 1 }), dt);
      physics.step(dt);
    }
    const peakSpin = physics.getShipAngularVelocity().length();
    expect(peakSpin).toBeGreaterThan(0.6);

    for (let i = 0; i < 60; i++) {
      flight.update(physics, neutralInput(), dt);
      physics.step(dt);
    }
    expect(physics.getShipAngularVelocity().length()).toBeLessThan(peakSpin * 0.15);

    physics.dispose();
  });

  it('handles physical collision response with static asteroid obstacle', async () => {
    const physics = new PhysicsWorld();
    await physics.init();
    physics.createShipBody(new THREE.Vector3(0, 0, 0), ASTRA01_SPECS.dryMassKg);
    physics.addStaticSphereObstacle(new THREE.Vector3(0, 0, -25), 10);

    // Launch directly toward the asteroid
    physics.setShipLinearVelocity(new THREE.Vector3(0, 0, -40));
    const dt = 1 / 60;
    for (let i = 0; i < 60; i++) {
      physics.step(dt);
    }

    // Ship must NOT pass through asteroid center (z=-25); velocity should rebound (+Z) or stop
    const finalZ = physics.getShipPosition().z;
    const finalVz = physics.getShipLinearVelocity().z;
    expect(finalZ).toBeGreaterThan(-24);
    expect(finalVz).toBeGreaterThan(-5);

    physics.dispose();
  });

  it('shifts FloatingOrigin accurately when player flies beyond threshold (> 4km)', () => {
    const origin = new FloatingOrigin(4000);
    expect(origin.checkAndComputeShift(new THREE.Vector3(1200, 0, -2000))).toBeNull();

    const farLocal = new THREE.Vector3(0, 500, -12500);
    const shift = origin.checkAndComputeShift(farLocal);
    expect(shift).not.toBeNull();
    expect(origin.shiftCount).toBe(1);

    // After subtracting shift from local pos, localToWorld still recovers exact coordinates
    const rebasedLocal = farLocal.clone().sub(shift!);
    expect(rebasedLocal.length()).toBe(0);
    const recoveredWorld = origin.localToWorld(rebasedLocal);
    expect(recoveredWorld.z).toBeCloseTo(-12500, 3);
    expect(recoveredWorld.y).toBeCloseTo(500, 3);
  });

  it('regression: Chase Camera stays tightly framed at 640 m/s boost and never flips through 360° loops or 180° inverted rolls', () => {
    const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 100000);
    const rig = new CameraRig(cam);

    const fakeRoot = new THREE.Group();
    const fakeAnchor = new THREE.Object3D();
    fakeAnchor.position.set(0, 1.0, -3.52);
    fakeRoot.add(fakeAnchor);
    const fakeShip = { root: fakeRoot, cockpitAnchor: fakeAnchor } as unknown as Spaceship;

    const telemetry: FlightTelemetry = {
      speed: 640,
      forwardSpeed: 640,
      localVelocity: { x: 0, y: 0, z: -640 },
      worldPosition: { x: 0, y: 0, z: 0 },
      throttleOutput: 1.35,
      boostActive: true,
      boostCharge: 80,
      fuelPercent: 99,
      hullIntegrity: 100,
      oxygenPercent: 100,
      gForce: 10,
      coupledMode: true,
      brakeActive: false,
      landingGearDown: false,
      cameraMode: 'chase',
      headingDeg: 0,
      pitchDeg: 0,
      rollDeg: 0,
      rcsActivity: 0,
      mouseGimbalX: 0,
      mouseGimbalY: 0,
      planetary: {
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
      },
    };

    const dt = 1 / 60;
    // Simulate 120 frames at 640 m/s while doing a full 360° pitch loop AND 180° inverted roll
    for (let i = 0; i < 120; i++) {
      fakeRoot.position.z -= 640 * dt;
      const pitchAngle = (i / 60) * Math.PI * 2;
      const rollAngle = (i / 60) * Math.PI;
      fakeRoot.quaternion.setFromEuler(new THREE.Euler(pitchAngle, 0, rollAngle, 'YXZ'));

      rig.update(fakeShip, telemetry, neutralInput({ throttleForward: 1, boost: true }), dt);

      const distToShip = cam.position.distanceTo(fakeRoot.position);
      expect(Number.isFinite(distToShip)).toBe(true);
      // Camera must stay cleanly framed between 16m and 24m (no 85m world-space lag blowup!)
      expect(distToShip).toBeGreaterThan(16.0);
      expect(distToShip).toBeLessThan(24.0);

      // Quaternion must stay valid normalized unit quaternion (zero NaN / gimbal singularity)
      expect(Number.isFinite(cam.quaternion.x)).toBe(true);
      expect(Number.isFinite(cam.quaternion.w)).toBe(true);
      expect(cam.quaternion.length()).toBeCloseTo(1.0, 4);
    }

    // Switch to Cockpit View and confirm exact same-frame lock to cockpitAnchor
    rig.toggleMode();
    telemetry.cameraMode = 'cockpit';
    telemetry.localVelocity = { x: 0, y: 0, z: 0 };
    telemetry.throttleOutput = 0;
    fakeRoot.position.set(120, -45, -3200);
    fakeRoot.quaternion.setFromEuler(new THREE.Euler(0.4, -1.1, 0.8, 'YXZ'));
    rig.update(fakeShip, telemetry, neutralInput(), dt);

    const expectedEye = fakeAnchor.position.clone().applyQuaternion(fakeRoot.quaternion).add(fakeRoot.position);
    expect(cam.position.distanceTo(expectedEye)).toBeLessThan(0.001);
  });

  it('regression: Coupled IFCS smoothly matches target turn rate without runaway spin and stabilizes cleanly on release', async () => {
    const physics = new PhysicsWorld();
    await physics.init();
    physics.createShipBody(new THREE.Vector3(0, 0, 0), ASTRA01_SPECS.dryMassKg);
    const flight = new FlightController(ASTRA01_SPECS);

    const dt = 1 / 60;
    // Hold full yaw right (-1) for 1 second -> should converge smoothly near -yawTorqueAccel (no runaway)
    for (let i = 0; i < 60; i++) {
      flight.update(physics, neutralInput({ yaw: -1 }), dt);
      physics.step(dt);
    }
    const steadyYaw = physics.getShipAngularVelocity().y;
    expect(Math.abs(steadyYaw - -ASTRA01_SPECS.yawTorqueAccel)).toBeLessThan(0.05);

    // Release input for 0.5 seconds -> angular velocity must settle nearly to zero
    for (let i = 0; i < 30; i++) {
      flight.update(physics, neutralInput(), dt);
      physics.step(dt);
    }
    expect(physics.getShipAngularVelocity().length()).toBeLessThan(0.05);

    physics.dispose();
  });
});
