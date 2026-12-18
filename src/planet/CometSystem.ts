import * as THREE from 'three';
import type { CelestialBodyData, StarSystemId } from '../core/types';
import { createCometTailMaterial } from './PlanetShaders';

interface ActiveComet {
  data: CelestialBodyData;
  group: THREE.Group;
  nucleus: THREE.Mesh;
  ionTail: THREE.Mesh;
  dustTail: THREE.Mesh;
  ionMat: THREE.ShaderMaterial;
  dustMat: THREE.ShaderMaterial;
  sparklePoints: THREE.Points;
  sparklePositions: Float32Array;
  origin: THREE.Vector3;
  velocity: THREE.Vector3;
  loopDistance: number;
  travelOffset: number;
  spinAxis: THREE.Vector3;
  spinSpeed: number;
}

/**
 * Dynamic Comets System with sweeping trajectories, glowing comas,
 * twin anti-sunward tails (straight cyan Ion Tail + angled Dust Tail),
 * and sparkling ice-grain trails.
 */
export class CometSystem {
  public readonly group = new THREE.Group();
  private readonly comets: ActiveComet[] = [];
  private readonly comaTex: THREE.CanvasTexture | null;

  private readonly tmpDirFromSun = new THREE.Vector3();
  private readonly tmpVelDir = new THREE.Vector3();
  private readonly tmpDustDir = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3(0, 1, 0);
  private readonly tmpOffset = new THREE.Vector3();

  constructor(parentGroup: THREE.Group, systemId: StarSystemId) {
    this.group.name = `CometSystem_${systemId}`;
    this.comaTex = typeof document !== 'undefined' ? this.createGlowTexture() : null;
    this.spawnComets(systemId);
    parentGroup.add(this.group);
  }

  private createGlowTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
      grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      grad.addColorStop(0.25, 'rgba(180, 238, 255, 0.72)');
      grad.addColorStop(0.65, 'rgba(90, 175, 255, 0.18)');
      grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
    }
    return new THREE.CanvasTexture(canvas);
  }

  private spawnComets(systemId: StarSystemId): void {
    const specs: Array<{
      suffix: string;
      name: string;
      origin: [number, number, number];
      vel: [number, number, number];
      loopDist: number;
      radius: number;
      ionColor: number;
      dustColor: number;
      tailLen: number;
    }> = [
      {
        suffix: 'halley',
        name: 'COMET C/HALLEY-9',
        origin: [-2400, 420, -3200],
        vel: [52, -8, -16],
        loopDist: 8500,
        radius: 22,
        ionColor: 0x57dbff,
        dustColor: 0xffe4bd,
        tailLen: 640,
      },
      {
        suffix: 'neowise',
        name: 'COMET P/NEOWISE-V',
        origin: [3200, -380, -4800],
        vel: [-48, 12, -20],
        loopDist: 9600,
        radius: 20,
        ionColor: 0x62f2ff,
        dustColor: 0xffd7a3,
        tailLen: 580,
      },
      {
        suffix: 'borisov',
        name: 'COMET 2I/BORISOV-K',
        origin: [-6800, -900, -14500],
        vel: [62, 18, 28],
        loopDist: 14000,
        radius: 28,
        ionColor: 0x45b8ff,
        dustColor: 0xffe9cc,
        tailLen: 820,
      },
      {
        suffix: 'hale-bopp',
        name: 'COMET C/ASTRA-HALE',
        origin: [9400, 1400, -18000],
        vel: [-68, -16, 24],
        loopDist: 16500,
        radius: 32,
        ionColor: 0x7ae6ff,
        dustColor: 0xfff0d4,
        tailLen: 940,
      },
      {
        suffix: 'oumuamua',
        name: 'INTERSTELLAR COMET I-4',
        origin: [1800, 1200, -7800],
        vel: [36, -24, -44],
        loopDist: 11500,
        radius: 19,
        ionColor: 0x997aff,
        dustColor: 0xd4e8ff,
        tailLen: 560,
      },
    ];

    const nucleusGeo = new THREE.DodecahedronGeometry(1, 1);
    const nucleusMat = new THREE.MeshStandardMaterial({
      color: 0x9fb8cc,
      roughness: 0.72,
      metalness: 0.12,
      emissive: 0x16324a,
      emissiveIntensity: 0.5,
    });

    specs.forEach((s, idx) => {
      const cometGroup = new THREE.Group();
      cometGroup.name = `Comet_${s.suffix}`;

      const nucleus = new THREE.Mesh(nucleusGeo, nucleusMat);
      nucleus.scale.set(s.radius, s.radius * 0.78, s.radius * 1.15);
      cometGroup.add(nucleus);

      const comaMat = new THREE.SpriteMaterial({
        ...(this.comaTex ? { map: this.comaTex } : {}),
        color: s.ionColor,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const coma = new THREE.Sprite(comaMat);
      coma.scale.set(s.radius * 7.5, s.radius * 7.5, 1);
      cometGroup.add(coma);

      // Geometry with tip radius ~0.35m at top (+Y), fanning wide to tail tip at bottom (-Y)
      // Shift by -tailLen/2 so UV.y = 1 sits at nucleus and UV.y = 0 fades smoothly out!
      const ionGeo = new THREE.CylinderGeometry(s.radius * 0.5, s.radius * 2.1, s.tailLen, 14, 1, true);
      ionGeo.translate(0, -s.tailLen * 0.5, 0);
      const ionMat = createCometTailMaterial(s.ionColor, 0.58);
      const ionTail = new THREE.Mesh(ionGeo, ionMat);
      cometGroup.add(ionTail);

      const dustLen = s.tailLen * 0.78;
      const dustGeo = new THREE.CylinderGeometry(s.radius * 0.7, s.radius * 3.6, dustLen, 14, 1, true);
      dustGeo.translate(0, -dustLen * 0.5, 0);
      const dustMat = createCometTailMaterial(s.dustColor, 0.42);
      const dustTail = new THREE.Mesh(dustGeo, dustMat);
      cometGroup.add(dustTail);

      // Ice sparkle trail particles inside tail volume
      const sparkleCount = 48;
      const sparklePositions = new Float32Array(sparkleCount * 3);
      for (let k = 0; k < sparkleCount; k++) {
        const frac = (k + 0.5) / sparkleCount;
        const spread = s.radius * (0.6 + frac * 2.4);
        sparklePositions[k * 3] = (Math.sin(k * 7.3 + idx) * 0.5) * spread;
        sparklePositions[k * 3 + 1] = -frac * s.tailLen * 0.75;
        sparklePositions[k * 3 + 2] = (Math.cos(k * 5.1 + idx) * 0.5) * spread;
      }
      const spGeo = new THREE.BufferGeometry();
      spGeo.setAttribute('position', new THREE.BufferAttribute(sparklePositions, 3));
      const spMat = new THREE.PointsMaterial({
        color: 0xe6f9ff,
        size: 3.2,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sparklePoints = new THREE.Points(spGeo, spMat);
      ionTail.add(sparklePoints);

      const origin = new THREE.Vector3(...s.origin);
      const velocity = new THREE.Vector3(...s.vel);
      const travelOffset = idx * 420;
      const startPos = origin.clone().addScaledVector(velocity.clone().normalize(), travelOffset);
      cometGroup.position.copy(startPos);

      const data: CelestialBodyData = {
        id: `${systemId}-comet-${s.suffix}`,
        name: s.name,
        type: 'comet',
        systemId,
        description:
          'Active icy comet trailing twin solar-wind ion & sunlit dust tails across the star system.',
        position: startPos.clone(),
        radius: s.radius * 3.5,
        gravityG: 0.01,
        temperatureC: -185,
        atmosphereLabel: 'SUBLIMATING COMA',
        rotationSpeed: 0.35,
      };

      this.group.add(cometGroup);
      this.comets.push({
        data,
        group: cometGroup,
        nucleus,
        ionTail,
        dustTail,
        ionMat,
        dustMat,
        sparklePoints,
        sparklePositions,
        origin,
        velocity,
        loopDistance: s.loopDist,
        travelOffset,
        spinAxis: new THREE.Vector3(0.4 + idx * 0.1, 0.8, 0.3).normalize(),
        spinSpeed: 0.45 + idx * 0.12,
      });
    });
  }

  public getCometBodies(): CelestialBodyData[] {
    return this.comets.map((c) => c.data);
  }

  public update(dt: number, elapsedSec: number, sunDirection: THREE.Vector3): void {
    // Anti-sunward direction vector: solar wind pushes tails away from the star
    this.tmpDirFromSun.copy(sunDirection).negate().normalize();

    for (const c of this.comets) {
      const speed = c.velocity.length();
      c.travelOffset += speed * dt;
      if (c.travelOffset > c.loopDistance) {
        c.travelOffset -= c.loopDistance;
      }

      const halfSpan = c.loopDistance * 0.5;
      this.tmpVelDir.copy(c.velocity).divideScalar(Math.max(0.001, speed));
      this.tmpOffset.copy(this.tmpVelDir).multiplyScalar(c.travelOffset - halfSpan);
      c.group.position.copy(c.origin).add(this.tmpOffset);
      c.data.position.copy(c.group.position);

      c.nucleus.rotateOnAxis(c.spinAxis, c.spinSpeed * dt);

      // Ion tail points straight away from star (+Y of cylinder points to star so -Y tail streams anti-sunward)
      c.ionTail.quaternion.setFromUnitVectors(this.tmpUp, sunDirection);

      // Dust tail lags slightly opposite velocity vector for authentic curved comet look
      this.tmpDustDir
        .copy(sunDirection)
        .multiplyScalar(0.82)
        .addScaledVector(this.tmpVelDir, 0.34)
        .normalize();
      c.dustTail.quaternion.setFromUnitVectors(this.tmpUp, this.tmpDustDir);

      c.ionMat.uniforms.uTime.value = elapsedSec;
      c.dustMat.uniforms.uTime.value = elapsedSec;
    }
  }

  public dispose(): void {
    this.comaTex?.dispose();
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      } else if ((obj as THREE.Sprite).isSprite) {
        (obj as THREE.Sprite).material?.dispose();
      }
    });
    this.group.clear();
  }
}
