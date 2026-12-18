import * as THREE from 'three';
import type { CelestialBodyData, StarSystemId } from '../core/types';
import type { InventorySystem } from '../inventory/InventorySystem';

export interface ScanPulseResult {
  detectedBodies: CelestialBodyData[];
  newlyDiscovered: CelestialBodyData[];
  creditsEarned: number;
}

/**
 * Orbital Astronomical Scanner System ([Tab]).
 * Emits an expanding 3D radar wave around ASTRA-01 Vanguard and charts
 * planets, moons, ring giants, comets, and black holes within `scannerRange`.
 */
export class ExplorationSystem {
  public scannerRange = 2800;

  private readonly pulseRingMesh: THREE.Mesh;
  private readonly pulseMat: THREE.MeshBasicMaterial;
  private pulseAge = 99;
  private readonly pulseDuration = 1.4;

  constructor(scene: THREE.Scene) {
    const geo = new THREE.RingGeometry(0.92, 1.0, 64);
    geo.rotateX(Math.PI * 0.5);
    this.pulseMat = new THREE.MeshBasicMaterial({
      color: 0x5ef2ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.pulseRingMesh = new THREE.Mesh(geo, this.pulseMat);
    this.pulseRingMesh.visible = false;
    this.pulseRingMesh.name = 'OrbitalScannerPulseVFX';
    scene.add(this.pulseRingMesh);
  }

  public triggerScanPulse(
    shipWorldPos: THREE.Vector3,
    bodies: ReadonlyArray<CelestialBodyData>,
    systemId: StarSystemId,
    systemName: string,
    inventory: InventorySystem,
    worldOffset: THREE.Vector3
  ): ScanPulseResult {
    this.pulseRingMesh.position.copy(shipWorldPos).sub(worldOffset);
    this.pulseRingMesh.scale.setScalar(8);
    this.pulseRingMesh.visible = true;
    this.pulseAge = 0;

    const detectedBodies: CelestialBodyData[] = [];
    const newlyDiscovered: CelestialBodyData[] = [];
    let creditsEarned = 0;

    for (const body of bodies) {
      if (body.type === 'station') continue;
      // Measure gap to surface so huge gas giants & black holes register realistically on flyby
      const gapToBody = Math.max(0, body.position.distanceTo(shipWorldPos) - body.radius);
      if (gapToBody <= this.scannerRange) {
        detectedBodies.push(body);
        const res = inventory.recordDiscovery({
          id: body.id,
          systemId,
          systemName,
          name: body.name,
          type: body.type,
          gravityG: body.gravityG,
          temperatureC: body.temperatureC,
          atmosphereLabel: body.atmosphereLabel,
          description: body.description,
        });
        if (res.isNew) {
          newlyDiscovered.push(body);
          creditsEarned += res.rewardCredits;
        }
      }
    }

    return { detectedBodies, newlyDiscovered, creditsEarned };
  }

  public update(dt: number): void {
    if (!this.pulseRingMesh.visible) return;
    this.pulseAge += dt;
    const t = this.pulseAge / this.pulseDuration;
    if (t >= 1) {
      this.pulseRingMesh.visible = false;
      return;
    }
    const radius = 12 + t * 240;
    this.pulseRingMesh.scale.setScalar(radius);
    this.pulseMat.opacity = (1 - t) * 0.7;
  }

  public shiftOrigin(delta: THREE.Vector3): void {
    if (this.pulseRingMesh.visible) {
      this.pulseRingMesh.position.sub(delta);
    }
  }
}
