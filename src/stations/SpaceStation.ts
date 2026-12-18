import * as THREE from 'three';
import type { CelestialBodyData, StarSystemId } from '../core/types';

/**
 * Orbital Space Station rendered inside each Star System
 * (HELIOS-1, VANGUARD RELAY, ASTRAL OBSERVATORY) with rotating centrifuge ring,
 * solar wings, and illuminated docking gantry [G].
 */
export class SpaceStation {
  public readonly stationId: string;
  public readonly stationName: string;
  public readonly systemId: StarSystemId;
  public readonly position: THREE.Vector3;
  public readonly dockingRangeMeters = 85;
  public readonly dockingBerthLocal = new THREE.Vector3(0, -1.5, 34);

  public readonly group = new THREE.Group();
  private readonly habitatRing = new THREE.Group();
  private readonly dockBeaconMat: THREE.MeshStandardMaterial;

  constructor(
    parentGroup: THREE.Group,
    stationId = 'helios-1',
    stationName = 'HELIOS-1 ORBITAL HUB',
    position = new THREE.Vector3(620, 290, -1550),
    systemId: StarSystemId = 'aurelia'
  ) {
    this.stationId = stationId;
    this.stationName = stationName;
    this.position = position.clone();
    this.systemId = systemId;

    this.group.name = `OrbitalStation_${stationId}`;
    this.group.position.copy(this.position);

    const hullMetal = new THREE.MeshStandardMaterial({
      color: 0x627080,
      metalness: 0.72,
      roughness: 0.36,
    });
    const darkMetal = new THREE.MeshStandardMaterial({
      color: 0x1e252e,
      metalness: 0.6,
      roughness: 0.5,
    });
    const solarMat = new THREE.MeshStandardMaterial({
      color: 0x14335e,
      metalness: 0.85,
      roughness: 0.22,
      emissive: 0x061529,
      emissiveIntensity: 0.6,
    });
    const cyanWindowMat = new THREE.MeshStandardMaterial({
      color: 0x8be2ff,
      emissive: 0x3ec4ff,
      emissiveIntensity: 2.2,
    });
    this.dockBeaconMat = new THREE.MeshStandardMaterial({
      color: 0x3ce88a,
      emissive: 0x25d172,
      emissiveIntensity: 3.0,
    });

    const spine = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 8.5, 62, 12), hullMetal);
    spine.rotation.x = Math.PI * 0.5;
    this.group.add(spine);

    const dome = new THREE.Mesh(new THREE.SphereGeometry(9.2, 16, 12), hullMetal);
    dome.position.set(0, 0, -30);
    this.group.add(dome);

    const ringWindow = new THREE.Mesh(new THREE.CylinderGeometry(9.35, 9.35, 2.2, 16), cyanWindowMat);
    ringWindow.position.set(0, 0, -30);
    ringWindow.rotation.x = Math.PI * 0.5;
    this.group.add(ringWindow);

    const torus = new THREE.Mesh(new THREE.TorusGeometry(28, 3.6, 10, 32), hullMetal);
    this.habitatRing.add(torus);

    const habGlow = new THREE.Mesh(new THREE.TorusGeometry(28, 1.0, 6, 32), cyanWindowMat);
    this.habitatRing.add(habGlow);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(2.2, 54, 2.2), darkMetal);
      spoke.rotation.z = a;
      this.habitatRing.add(spoke);
    }
    this.habitatRing.position.set(0, 0, -6);
    this.group.add(this.habitatRing);

    for (const side of [-1, 1]) {
      const truss = new THREE.Mesh(new THREE.BoxGeometry(28, 1.6, 2.2), darkMetal);
      truss.position.set(side * 22, 0, 12);
      this.group.add(truss);

      const panel = new THREE.Mesh(new THREE.BoxGeometry(24, 0.25, 11), solarMat);
      panel.position.set(side * 25, 0, 12);
      this.group.add(panel);
    }

    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(3.0, 3.4, 22), darkMetal);
      arm.position.set(side * 12, -1.5, 32);
      this.group.add(arm);

      for (let k = 0; k < 3; k++) {
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 8), this.dockBeaconMat);
        beacon.position.set(side * 10.2, -1.5, 24 + k * 7);
        this.group.add(beacon);
      }
    }

    parentGroup.add(this.group);
  }

  public getNavigationData(): CelestialBodyData {
    return {
      id: this.stationId,
      name: this.stationName,
      type: 'station',
      systemId: this.systemId,
      description: 'Orbital supply hub offering repair, refueling, and ASTRA-01 Vanguard upgrades.',
      position: this.position.clone(),
      radius: 42,
      gravityG: 0,
      temperatureC: 21,
      atmosphereLabel: 'PRESSURIZED BAY',
      rotationSpeed: 0,
    };
  }

  public getDockingBayWorldPos(out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(this.dockingBerthLocal).add(this.position);
  }

  public isInDockingRange(shipWorldPos: THREE.Vector3): boolean {
    const bay = this.getDockingBayWorldPos();
    return shipWorldPos.distanceTo(bay) <= this.dockingRangeMeters;
  }

  public getDockTransform(outPos: THREE.Vector3, outQuat: THREE.Quaternion): void {
    outPos.copy(this.dockingBerthLocal).add(this.position);
    outQuat.identity();
  }

  public update(dt: number, elapsedSec: number): void {
    this.habitatRing.rotation.z += dt * 0.14;
    this.dockBeaconMat.emissiveIntensity = 1.8 + Math.sin(elapsedSec * 4.5) * 1.3;
  }

  public dispose(): void {
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material?.dispose();
        }
      }
    });
    this.group.removeFromParent();
  }
}
