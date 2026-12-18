import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { InputState } from '../src/core/types';
import { ExplorationSystem } from '../src/exploration/ExplorationSystem';
import { ASTRA01_SPECS, FlightController } from '../src/flight/FlightController';
import { InventorySystem } from '../src/inventory/InventorySystem';
import { PhysicsWorld } from '../src/physics/PhysicsWorld';
import { StarSystem } from '../src/planet/StarSystem';
import { ALL_STAR_SYSTEM_IDS } from '../src/planet/UniverseCatalog';
import { UpgradeSystem } from '../src/resources/UpgradeSystem';
import { SpaceStation } from '../src/stations/SpaceStation';

function makeInput(overrides: Partial<InputState> = {}): InputState {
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

describe('PROJECT ASTRA Deep Universe Systems Suite', () => {
  it('constructs all 3 star systems with diverse planets, binary star, black hole & comets', async () => {
    const scene = new THREE.Scene();
    const sys = new StarSystem(scene, 'aurelia');

    for (const id of ALL_STAR_SYSTEM_IDS) {
      await sys.loadSystem(id);
      const targets = sys.getAllTargetableBodies();
      const cometCount = targets.filter((b) => b.type === 'comet').length;
      expect(cometCount).toBe(5);
      expect(sys.bodies.length).toBeGreaterThanOrEqual(5);

      if (id === 'aurelia') {
        expect(sys.bodies.some((b) => b.type === 'gas-giant' && b.name === 'KRONOS PRIME')).toBe(true);
        expect(sys.bodies.some((b) => b.type === 'volcanic' && b.name === 'PYROS')).toBe(true);
      }
      if (id === 'vulcanis') {
        expect(sys.blueprint.secondaryStar).toBeDefined();
        expect(sys.bodies.some((b) => b.type === 'ice-giant' && b.name === 'AETHERIS')).toBe(true);
      }
      if (id === 'cygnus') {
        expect(sys.bodies.some((b) => b.type === 'black-hole' && b.name.includes('CYGNUS-X1'))).toBe(true);
      }

      // Enforce wide planetary separation: no two primary non-moon bodies closer than 5,000m surface-to-surface
      const nonMoons = sys.bodies.filter((b) => {
        const bp = sys.blueprint.bodies.find((x) => x.id === b.id);
        return bp && !bp.parentBodyId;
      });
      for (let i = 0; i < nonMoons.length; i++) {
        for (let j = i + 1; j < nonMoons.length; j++) {
          const surfaceGap =
            nonMoons[i].position.distanceTo(nonMoons[j].position) -
            nonMoons[i].radius -
            nonMoons[j].radius;
          expect(surfaceGap).toBeGreaterThan(5000);
        }
      }
    }
    sys.dispose();
  });

  it('animates orbiting planets/comets, moving/tumbling asteroids, and asteroid collision bounce', async () => {
    const scene = new THREE.Scene();
    const sys = new StarSystem(scene, 'aurelia');
    const astCount = await sys.populateMovingAsteroids();
    expect(astCount).toBeGreaterThan(100);

    const ast0 = sys.getMovingAsteroidSample()[0];
    const startAstPos = ast0.worldPos.clone();
    const startRotY = ast0.rotY;

    const moon = sys.bodies.find((b) => b.id === 'selen-1')!;
    const startMoonPos = moon.position.clone();

    const comet = sys.getAllTargetableBodies().find((b) => b.type === 'comet')!;
    const startCometPos = comet.position.clone();

    sys.update(1.0, 1.0, new THREE.Vector3());

    expect(ast0.worldPos.distanceTo(startAstPos)).toBeGreaterThan(0.01);
    expect(ast0.rotY).not.toBe(startRotY);
    expect(moon.position.distanceTo(startMoonPos)).toBeGreaterThan(0.01);
    expect(comet.position.distanceTo(startCometPos)).toBeGreaterThan(1.0);

    // Verify collision bounce pushes ship velocity outward
    const shipPos = ast0.worldPos.clone().add(new THREE.Vector3(ast0.scale * 0.5, 0, 0));
    const shipVel = new THREE.Vector3(-40, 0, 0);
    const impact = sys.resolveMovingAsteroidCollisions(shipPos, shipVel);
    expect(impact).toBeGreaterThan(0);
    expect(shipVel.x).toBeGreaterThan(0);
    sys.dispose();
  });

  it('charts planets, comets & black hole via Orbital Scanner and awards credits/missions', async () => {
    const scene = new THREE.Scene();
    const sys = new StarSystem(scene, 'cygnus');
    const exploration = new ExplorationSystem(scene);
    const inv = new InventorySystem();

    const bh = sys.bodies.find((b) => b.type === 'black-hole')!;
    const scanPos = bh.position.clone().add(new THREE.Vector3(bh.radius + 500, 0, 0));

    const res = exploration.triggerScanPulse(
      scanPos,
      sys.getAllTargetableBodies(),
      'cygnus',
      sys.blueprint.name,
      inv,
      new THREE.Vector3()
    );
    expect(res.newlyDiscovered.some((b) => b.id === bh.id)).toBe(true);
    // +750 CR for black hole + 1200 CR Event Horizon Survey (+ any passing comets in range)
    expect(inv.credits).toBeGreaterThanOrEqual(3450);

    const saved = inv.serialize();
    const inv2 = new InventorySystem();
    inv2.restore(saved);
    expect(inv2.credits).toBe(inv.credits);
    expect(inv2.discoveries.some((d) => d.id === bh.id)).toBe(true);
    sys.dispose();
  });

  it('supports Supercruise (2,400+ m/s) with zero G-force hull damage & Station Upgrades', async () => {
    const physics = new PhysicsWorld();
    await physics.init();
    physics.createShipBody(new THREE.Vector3(), ASTRA01_SPECS.dryMassKg);

    const fc = new FlightController(ASTRA01_SPECS);
    const inv = new InventorySystem();
    const upgrades = new UpgradeSystem();

    expect(upgrades.purchaseUpgrade('hyperdrive', inv)).toBe(true);
    expect(upgrades.purchaseUpgrade('scanner', inv)).toBe(true);
    const mult = upgrades.computeMultipliers();
    fc.applyUpgrades(mult);
    expect(mult.scannerRange).toBe(3600);

    expect(fc.toggleSupercruise(false).active).toBe(true);
    for (let i = 0; i < 40; i++) {
      fc.update(physics, makeInput(), 1 / 60);
      physics.step(1 / 60);
    }
    const tel1 = fc.buildTelemetry(physics, new THREE.Vector3(), 'chase', 0, 0);
    expect(tel1.speed).toBeGreaterThan(350);
    expect(tel1.hullIntegrity).toBe(100);

    fc.toggleSupercruise(false);
    for (let i = 0; i < 40; i++) {
      fc.update(physics, makeInput(), 1 / 60);
      physics.step(1 / 60);
    }
    const tel2 = fc.buildTelemetry(physics, new THREE.Vector3(), 'chase', 0, 0);
    expect(tel2.hullIntegrity).toBe(100);

    const station = new SpaceStation(new THREE.Group());
    expect(station.isInDockingRange(station.getDockingBayWorldPos())).toBe(true);
    expect(station.isInDockingRange(new THREE.Vector3())).toBe(false);

    physics.dispose();
  });

  it('prevents fake G-force damage on Hyperjump/Undock velocity sync & preserves asteroids across multiple jumps', async () => {
    const physics = new PhysicsWorld();
    await physics.init();
    physics.createShipBody(new THREE.Vector3(), ASTRA01_SPECS.dryMassKg);

    const fc = new FlightController(ASTRA01_SPECS);
    // Simulate high-speed flight at -500 m/s, then instant Hyperjump velocity reset to -45 m/s
    const cruiseVel = new THREE.Vector3(0, 0, -500);
    physics.setShipLinearVelocity(cruiseVel);
    fc.syncVelocityReference(cruiseVel);
    fc.update(physics, makeInput(), 1 / 60);
    physics.step(1 / 60);

    const arrivalVel = new THREE.Vector3(0, 0, -45);
    physics.setShipLinearVelocity(arrivalVel);
    fc.syncVelocityReference(arrivalVel);
    fc.update(physics, makeInput(), 1 / 60);
    physics.step(1 / 60);

    const tel = fc.buildTelemetry(physics, new THREE.Vector3(), 'chase', 0, 0);
    expect(tel.hullIntegrity).toBe(100);
    expect(tel.gForce).toBeLessThan(2);

    // Consecutive Hyperjumps must preserve moving asteroid belt & non-empty vertex buffers
    const scene = new THREE.Scene();
    const sys = new StarSystem(scene, 'aurelia');
    expect(await sys.populateMovingAsteroids()).toBeGreaterThan(100);
    await sys.loadSystem('cygnus');
    expect(sys.getMovingAsteroidSample().length).toBeGreaterThan(100);
    await sys.loadSystem('vulcanis');
    expect(sys.getMovingAsteroidSample().length).toBeGreaterThan(100);
    await sys.loadSystem('aurelia');
    expect(sys.getMovingAsteroidSample().length).toBeGreaterThan(100);

    sys.dispose();
    physics.dispose();
  });
});
