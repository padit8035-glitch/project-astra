import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CelestialBodyData, CelestialBodyType, StarSystemId } from '../core/types';
import { CometSystem } from './CometSystem';
import {
  createAccretionDiskMaterial,
  createAtmosphereHaloMaterial,
  createBlackHolePhotonRimMaterial,
  createCloudLayerMaterial,
  createPlanetaryRingMaterial,
  createPlanetSurfaceMaterial,
  createSunMaterial,
} from './PlanetShaders';
import {
  STAR_SYSTEM_CATALOG,
  type StarSpec,
  type StarSystemBlueprint,
  type SystemBodyBlueprint,
} from './UniverseCatalog';

interface OrbitNode {
  data: CelestialBodyData;
  blueprint: SystemBodyBlueprint;
  group: THREE.Group;
  surfaceMesh?: THREE.Mesh;
  cloudMesh?: THREE.Mesh;
  surfaceMat?: THREE.ShaderMaterial;
  cloudMat?: THREE.ShaderMaterial;
  ringMat?: THREE.ShaderMaterial;
  accretionMat?: THREE.ShaderMaterial;
  photonRimMat?: THREE.ShaderMaterial;
  orbitAngle: number;
}

interface MovingAsteroid {
  variantIdx: number;
  instanceIdx: number;
  center: THREE.Vector3;
  semiMajor: number;
  semiMinor: number;
  tiltCos: number;
  tiltSin: number;
  angle: number;
  orbitSpeed: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  scale: number;
  worldPos: THREE.Vector3;
}

export interface ClosestPlanetInfluence {
  body: CelestialBodyData;
  altitudeAboveSurface: number;
  radialUp: THREE.Vector3;
  gravityAccel: THREE.Vector3;
  atmoDensity: number;
}

const SHADER_TYPE_MAP: Record<CelestialBodyType, number> = {
  terrestrial: 0,
  ice: 1,
  desert: 2,
  moon: 3,
  'gas-giant': 4,
  'ice-giant': 5,
  volcanic: 6,
  alien: 7,
  'black-hole': 3,
  comet: 1,
  station: 3,
};

/**
 * Multi-System Photorealistic Universe Engine:
 *  - Switches cleanly across 3 distinct Star Systems (Aurelia, Vulcanis Binary, Cygnus-X Black Hole)
 *  - 5,200 spectral stars + system-tinted cosmic nebula clouds
 *  - Continuous orbital mechanics for planets & moons
 *  - 240 dynamically moving & tumbling asteroids with lightweight collision response
 *  - 5 active twin-tailed comets per system via CometSystem
 */
export class StarSystem {
  public readonly worldGroup = new THREE.Group();
  public readonly skyGroup = new THREE.Group();
  public readonly sunDirection = new THREE.Vector3(0.84, 0.28, 0.46).normalize();

  public activeSystemId: StarSystemId = 'aurelia';
  public blueprint: StarSystemBlueprint = STAR_SYSTEM_CATALOG.aurelia;
  public readonly bodies: CelestialBodyData[] = [];
  public extraTargets: CelestialBodyData[] = [];

  private readonly scene: THREE.Scene;
  private readonly orbitNodes: OrbitNode[] = [];
  private readonly nodeById = new Map<string, OrbitNode>();
  private readonly movingAsteroids: MovingAsteroid[] = [];
  private readonly asteroidInstancedMeshes: THREE.InstancedMesh[] = [];
  private readonly sunMaterials: THREE.ShaderMaterial[] = [];

  private asteroidGroup = new THREE.Group();
  private cometSystem: CometSystem | null = null;
  private cachedAsteroidVariants: { geo: THREE.BufferGeometry; mat: THREE.Material }[] | null = null;

  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private secondaryLight: THREE.DirectionalLight | null = null;

  private readonly dummyObj = new THREE.Object3D();
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpGrav = new THREE.Vector3();
  private readonly tmpDelta = new THREE.Vector3();

  constructor(scene: THREE.Scene, initialSystem: StarSystemId = 'aurelia') {
    this.scene = scene;
    this.worldGroup.name = 'UniverseWorldGroup';
    this.skyGroup.name = 'DeepSpaceSkyGroup';

    scene.add(this.skyGroup);
    scene.add(this.worldGroup);

    this.setupLighting();
    this.buildSystemScene(initialSystem);
  }

  private setupLighting(): void {
    this.sunLight = new THREE.DirectionalLight(0xfff5e4, 2.9);
    this.sunLight.position.copy(this.sunDirection).multiplyScalar(2000);
    this.scene.add(this.sunLight);

    this.hemiLight = new THREE.HemisphereLight(0x5d82ad, 0x101522, 0.36);
    this.scene.add(this.hemiLight);

    this.rimLight = new THREE.DirectionalLight(0x4c79a8, 0.4);
    this.rimLight.position.copy(this.sunDirection).multiplyScalar(-1200);
    this.scene.add(this.rimLight);
  }

  public async loadSystem(systemId: StarSystemId): Promise<void> {
    this.disposeSystemContents();
    this.buildSystemScene(systemId);
    await this.populateMovingAsteroids();
  }

  private buildSystemScene(systemId: StarSystemId): void {
    this.activeSystemId = systemId;
    this.blueprint = STAR_SYSTEM_CATALOG[systemId];

    const starPos = new THREE.Vector3(...this.blueprint.primaryStar.position);
    this.sunDirection.copy(starPos).normalize();
    this.sunLight.color.setHex(this.blueprint.primaryStar.lightColor);
    this.sunLight.intensity = this.blueprint.primaryStar.lightIntensity;
    this.sunLight.position.copy(this.sunDirection).multiplyScalar(2000);
    this.rimLight.position.copy(this.sunDirection).multiplyScalar(-1200);

    if (this.blueprint.secondaryStar) {
      if (!this.secondaryLight) {
        this.secondaryLight = new THREE.DirectionalLight(
          this.blueprint.secondaryStar.lightColor,
          this.blueprint.secondaryStar.lightIntensity
        );
        this.scene.add(this.secondaryLight);
      }
      this.secondaryLight.color.setHex(this.blueprint.secondaryStar.lightColor);
      this.secondaryLight.intensity = this.blueprint.secondaryStar.lightIntensity;
      this.secondaryLight.position
        .set(...this.blueprint.secondaryStar.position)
        .normalize()
        .multiplyScalar(1800);
    } else if (this.secondaryLight) {
      this.scene.remove(this.secondaryLight);
      this.secondaryLight.dispose();
      this.secondaryLight = null;
    }

    this.buildStarfieldAndNebula(this.blueprint.nebulaColors);
    this.buildStarMesh(this.blueprint.primaryStar);
    if (this.blueprint.secondaryStar) {
      this.buildStarMesh(this.blueprint.secondaryStar);
    }

    this.asteroidGroup = new THREE.Group();
    this.asteroidGroup.name = `AsteroidBelt_${systemId}`;
    this.worldGroup.add(this.asteroidGroup);

    this.buildOrbitalBodies();
    this.cometSystem = new CometSystem(this.worldGroup, systemId);
  }

  private buildStarfieldAndNebula(nebulaColors: [number, number, number]): void {
    const starCount = 5200;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);

    let seed = 13379 + this.activeSystemId.length * 7919;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const spectralPalette = [
      new THREE.Color(0x9bbcff),
      new THREE.Color(0xdbe8ff),
      new THREE.Color(0xffffff),
      new THREE.Color(0xfff1d6),
      new THREE.Color(0xffd2a1),
    ];

    const skyRadius = 125000;
    for (let i = 0; i < starCount; i++) {
      const inBand = i < starCount * 0.38;
      const u = rand() * 2 - 1;
      const theta = rand() * Math.PI * 2;
      let y = inBand ? (rand() - 0.5) * 0.30 + (rand() - 0.5) * 0.14 : u;
      y = Math.max(-0.999, Math.min(0.999, y));
      const r = Math.sqrt(1 - y * y);

      const v = new THREE.Vector3(r * Math.cos(theta), y, r * Math.sin(theta));
      if (inBand) {
        v.applyAxisAngle(new THREE.Vector3(0.4, 0, 0.9).normalize(), 0.48);
      }
      v.multiplyScalar(skyRadius);

      positions[i * 3] = v.x;
      positions[i * 3 + 1] = v.y;
      positions[i * 3 + 2] = v.z;

      const baseCol = spectralPalette[Math.floor(rand() * spectralPalette.length)];
      const brightness = Math.pow(rand(), 2.1) * 0.85 + 0.15;
      colors[i * 3] = baseCol.r * brightness;
      colors[i * 3 + 1] = baseCol.g * brightness;
      colors[i * 3 + 2] = baseCol.b * brightness;

      sizes[i] = rand() > 0.96 ? 3.4 : rand() > 0.8 ? 2.1 : 1.25;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    const starMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexColors: true,
      vertexShader: /* glsl */ `
        attribute float aSize;
        varying vec3 vColor;
        void main() {
          vColor = color;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize;
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          float alpha = smoothstep(0.5, 0.08, d);
          if (alpha < 0.02) discard;
          gl_FragColor = vec4(vColor * 1.25, alpha);
        }
      `,
    });

    const stars = new THREE.Points(starGeo, starMat);
    stars.frustumCulled = false;
    this.skyGroup.add(stars);

    const nebulaGeo = new THREE.SphereGeometry(135000, 32, 24);
    const nebulaMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uSunDir: { value: this.sunDirection.clone() },
        uNebA: { value: new THREE.Color(nebulaColors[0]) },
        uNebB: { value: new THREE.Color(nebulaColors[1]) },
        uNebC: { value: new THREE.Color(nebulaColors[2]) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform vec3 uNebA;
        uniform vec3 uNebB;
        uniform vec3 uNebC;
        varying vec3 vDir;

        float hash(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }
        float n3(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x), mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
            mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x), mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y),
            f.z
          );
        }
        float fbm(vec3 p) {
          float v = 0.0; float a = 0.5;
          for (int i = 0; i < 4; i++) { v += a * n3(p); p *= 2.05; a *= 0.5; }
          return v;
        }

        void main() {
          vec3 d = normalize(vDir);
          float plane = abs(dot(d, normalize(vec3(-0.32, 0.88, 0.35))));
          float band = exp(-plane * 5.2);

          float dust = fbm(d * 3.4 + vec3(2.1, -1.3, 0.7));
          float wisps = fbm(d * 7.8 - vec3(1.5));
          float clouds = smoothstep(0.32, 0.85, dust * 0.65 + wisps * 0.45);

          vec3 deepSpace = vec3(0.004, 0.006, 0.012);
          vec3 nebLayer1 = uNebA * band * (0.28 + dust * 0.48);
          vec3 nebLayer2 = mix(uNebB, uNebC, wisps) * (0.14 + band * 0.35) * clouds;

          float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
          vec3 sunHalo = vec3(0.95, 0.78, 0.56) * pow(sunDot, 34.0) * 0.24;

          gl_FragColor = vec4(deepSpace + nebLayer1 + nebLayer2 + sunHalo, 1.0);
        }
      `,
    });
    const nebulaSphere = new THREE.Mesh(nebulaGeo, nebulaMat);
    nebulaSphere.frustumCulled = false;
    this.skyGroup.add(nebulaSphere);
  }

  private buildStarMesh(star: StarSpec): void {
    const sunGroup = new THREE.Group();
    sunGroup.name = `Star_${star.name}`;
    sunGroup.position.set(...star.position);

    const sunMat = createSunMaterial(star.coreColor, star.midColor, star.edgeColor);
    this.sunMaterials.push(sunMat);

    const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(star.radius, 36, 28), sunMat);
    sunGroup.add(sunMesh);

    let coronaTex: THREE.CanvasTexture | undefined;
    if (typeof document !== 'undefined') {
      const coronaCanvas = document.createElement('canvas');
      coronaCanvas.width = 256;
      coronaCanvas.height = 256;
      const ctx = coronaCanvas.getContext('2d');
      if (ctx) {
        const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 128);
        grad.addColorStop(0.0, 'rgba(255, 250, 232, 1.0)');
        grad.addColorStop(0.18, 'rgba(255, 210, 150, 0.75)');
        grad.addColorStop(0.42, 'rgba(255, 145, 82, 0.24)');
        grad.addColorStop(0.75, 'rgba(150, 90, 50, 0.04)');
        grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 256, 256);
      }
      coronaTex = new THREE.CanvasTexture(coronaCanvas);
    }

    const coronaMat = new THREE.SpriteMaterial({
      ...(coronaTex ? { map: coronaTex } : {}),
      color: star.midColor,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const corona = new THREE.Sprite(coronaMat);
    corona.scale.set(star.coronaScale, star.coronaScale, 1);
    sunGroup.add(corona);

    this.skyGroup.add(sunGroup);
  }

  private computeOrbitPosition(bp: SystemBodyBlueprint, angle: number, out: THREE.Vector3): THREE.Vector3 {
    const x = Math.cos(angle) * bp.orbitRadius;
    const z = Math.sin(angle) * bp.orbitRadius;
    const y = Math.sin(angle * 0.9 + 0.4) * Math.sin(bp.orbitTiltRad) * bp.orbitRadius;
    out.set(x, y, z);

    if (bp.parentBodyId) {
      const parent = this.nodeById.get(bp.parentBodyId);
      if (parent) {
        out.add(parent.data.position);
      }
    }
    return out;
  }

  private buildOrbitalBodies(): void {
    this.blueprint.bodies.forEach((bp, idx) => {
      const pos = this.computeOrbitPosition(bp, bp.orbitAngleRad, new THREE.Vector3());
      const body: CelestialBodyData = {
        id: bp.id,
        name: bp.name,
        type: bp.type,
        systemId: this.activeSystemId,
        description: bp.description,
        position: pos,
        radius: bp.radius,
        atmosphereRadius: bp.atmosphereRadius,
        atmosphereColor: bp.atmosphereColor,
        hasRings: bp.hasRings,
        ringColor: bp.ringColor,
        hasClouds: bp.hasClouds,
        primaryColor: bp.primaryColor,
        secondaryColor: bp.secondaryColor,
        gravityG: bp.gravityG,
        temperatureC: bp.temperatureC,
        atmosphereLabel: bp.atmosphereLabel,
        rotationSpeed: bp.rotationSpeed,
      };

      const group = new THREE.Group();
      group.name = `Body_${bp.id}`;
      group.position.copy(body.position);

      let surfaceMesh: THREE.Mesh | undefined;
      let cloudMesh: THREE.Mesh | undefined;
      let surfaceMat: THREE.ShaderMaterial | undefined;
      let cloudMat: THREE.ShaderMaterial | undefined;
      let ringMat: THREE.ShaderMaterial | undefined;
      let accretionMat: THREE.ShaderMaterial | undefined;
      let photonRimMat: THREE.ShaderMaterial | undefined;

      if (bp.type === 'black-hole') {
        // Event Horizon Singularity Sphere
        const horizonGeo = new THREE.SphereGeometry(bp.radius, 48, 36);
        const horizonMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
        surfaceMesh = new THREE.Mesh(horizonGeo, horizonMat);
        group.add(surfaceMesh);

        // Photon Sphere Einstein Ring Rim
        const photonGeo = new THREE.SphereGeometry(bp.radius * 1.24, 48, 36);
        photonRimMat = createBlackHolePhotonRimMaterial();
        group.add(new THREE.Mesh(photonGeo, photonRimMat));

        // Swirling Relativistic Accretion Disk
        const innerR = bp.radius * 1.35;
        const outerR = bp.radius * 3.85;
        const diskGeo = new THREE.RingGeometry(innerR, outerR, 128, 1);
        accretionMat = createAccretionDiskMaterial(innerR, outerR);
        const diskMesh = new THREE.Mesh(diskGeo, accretionMat);
        diskMesh.rotation.x = Math.PI * 0.43;
        diskMesh.rotation.y = 0.22;
        group.add(diskMesh);

        // Relativistic Polar Jets
        const jetMat = new THREE.MeshBasicMaterial({
          color: 0x73c9ff,
          transparent: true,
          opacity: 0.28,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        for (const dirSign of [-1, 1]) {
          const jetGeo = new THREE.CylinderGeometry(bp.radius * 0.08, bp.radius * 0.36, bp.radius * 4.5, 16, 1, true);
          const jet = new THREE.Mesh(jetGeo, jetMat);
          jet.position.y = dirSign * bp.radius * 2.4;
          group.add(jet);
        }
      } else {
        const segW = bp.radius > 700 ? 64 : 44;
        const segH = bp.radius > 700 ? 48 : 32;
        const surfaceGeo = new THREE.SphereGeometry(bp.radius, segW, segH);
        const atmoColor = new THREE.Color(bp.atmosphereColor ?? 0x000000);
        surfaceMat = createPlanetSurfaceMaterial({
          planetType: SHADER_TYPE_MAP[bp.type] ?? 0,
          seed: 1.9 + idx * 4.7,
          sunDirection: this.sunDirection,
          atmoColor,
          atmoStrength: bp.atmosphereRadius ? 0.95 : 0.0,
          primaryColor: bp.primaryColor ? new THREE.Color(bp.primaryColor) : undefined,
          secondaryColor: bp.secondaryColor ? new THREE.Color(bp.secondaryColor) : undefined,
        });
        surfaceMesh = new THREE.Mesh(surfaceGeo, surfaceMat);
        group.add(surfaceMesh);

        if (bp.hasClouds) {
          const cloudGeo = new THREE.SphereGeometry(bp.radius * 1.018, 48, 36);
          cloudMat = createCloudLayerMaterial(
            this.sunDirection,
            bp.cloudTint ? new THREE.Color(bp.cloudTint) : undefined
          );
          cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
          group.add(cloudMesh);
        }

        if (bp.atmosphereRadius && bp.atmosphereColor) {
          const atmoGeo = new THREE.SphereGeometry(bp.atmosphereRadius, 44, 32);
          const atmoMat = createAtmosphereHaloMaterial(
            this.sunDirection,
            new THREE.Color(bp.atmosphereColor),
            bp.type === 'terrestrial' || bp.type === 'alien' ? 1.12 : 0.9
          );
          group.add(new THREE.Mesh(atmoGeo, atmoMat));
        }

        if (bp.hasRings) {
          const innerR = bp.radius * (bp.ringInnerScale ?? 1.35);
          const outerR = bp.radius * (bp.ringOuterScale ?? 2.48);
          const ringGeo = new THREE.RingGeometry(innerR, outerR, 128, 1);
          ringMat = createPlanetaryRingMaterial(
            this.sunDirection,
            innerR,
            outerR,
            bp.radius,
            bp.ringColor ?? 0xb8cade
          );
          const ringMesh = new THREE.Mesh(ringGeo, ringMat);
          ringMesh.rotation.x = Math.PI * 0.42;
          ringMesh.rotation.y = 0.24;
          group.add(ringMesh);
        }
      }

      this.worldGroup.add(group);
      this.bodies.push(body);
      const node: OrbitNode = {
        data: body,
        blueprint: bp,
        group,
        surfaceMesh,
        cloudMesh,
        surfaceMat,
        cloudMat,
        ringMat,
        accretionMat,
        photonRimMat,
        orbitAngle: bp.orbitAngleRad,
      };
      this.orbitNodes.push(node);
      this.nodeById.set(bp.id, node);
    });
  }

  /**
   * Loads Asteroid_Set.glb once (or falls back cleanly to displaced rock geometries) and populates
   * 240 dynamically orbiting + tumbling asteroids.
   */
  public async populateMovingAsteroids(): Promise<number> {
    if (!this.cachedAsteroidVariants) {
      const variants: { geo: THREE.BufferGeometry; mat: THREE.Material }[] = [];
      if (typeof window !== 'undefined') {
        try {
          const loader = new GLTFLoader();
          const gltf = await loader.loadAsync('./assets/models/Asteroid_Set.glb');
          gltf.scene.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const m = child as THREE.Mesh;
              const clonedGeo = m.geometry.clone();
              clonedGeo.center();
              variants.push({
                geo: clonedGeo,
                mat: Array.isArray(m.material) ? m.material[0] : m.material,
              });
            }
          });
        } catch {
          // Fallback displaced rock variant
        }
      }

      if (variants.length === 0) {
        const fallbackGeo = new THREE.DodecahedronGeometry(1, 1);
        const posAttr = fallbackGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < posAttr.count; i++) {
          const x = posAttr.getX(i);
          const y = posAttr.getY(i);
          const z = posAttr.getZ(i);
          const jitter = 0.8 + Math.abs(Math.sin(x * 7.1 + y * 5.3 + z * 3.7)) * 0.42;
          posAttr.setXYZ(i, x * jitter, y * jitter, z * jitter);
        }
        fallbackGeo.computeVertexNormals();
        variants.push({
          geo: fallbackGeo,
          mat: new THREE.MeshStandardMaterial({
            color: 0x5d5a56,
            roughness: 0.9,
            metalness: 0.14,
          }),
        });
      }
      this.cachedAsteroidVariants = variants;
    }

    const variants = this.cachedAsteroidVariants;
    const belt = this.blueprint.asteroidBelt;
    const totalAsteroids = belt.count;
    const perVariant = Math.ceil(totalAsteroids / variants.length);

    this.movingAsteroids.length = 0;
    this.asteroidInstancedMeshes.length = 0;

    const instancedMeshes = variants.map(
      (v) => new THREE.InstancedMesh(v.geo, v.mat, perVariant)
    );
    const counts = new Array<number>(variants.length).fill(0);

    let seed = 88421 + this.activeSystemId.length * 1933;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const beltCenter = new THREE.Vector3(...belt.bandCenter);

    for (let i = 0; i < totalAsteroids; i++) {
      const semiMajor = belt.innerRadius + Math.pow(rand(), 0.78) * (belt.outerRadius - belt.innerRadius);
      const semiMinor = semiMajor * (0.76 + rand() * 0.34);
      const angle = rand() * Math.PI * 2;
      const tilt = (rand() - 0.5) * 0.42;
      const yJitter = (rand() - 0.5) * 260;

      const center = beltCenter.clone().add(new THREE.Vector3(0, yJitter, 0));
      const worldPos = this.computeAsteroidPos(center, semiMajor, semiMinor, Math.cos(tilt), Math.sin(tilt), angle, new THREE.Vector3());

      // Guarantee spawn bubble around (0,0,0) clear of asteroids
      if (worldPos.length() < 120) continue;

      // Avoid embedding inside planets
      let insidePlanet = false;
      for (const b of this.bodies) {
        if (worldPos.distanceTo(b.position) < b.radius + 140) {
          insidePlanet = true;
          break;
        }
      }
      if (insidePlanet) continue;

      const variantIdx = i % variants.length;
      const localIdx = counts[variantIdx];
      if (localIdx >= perVariant) continue;

      const scale = 3.2 + Math.pow(rand(), 2.2) * 26.0;
      const ast: MovingAsteroid = {
        variantIdx,
        instanceIdx: localIdx,
        center,
        semiMajor,
        semiMinor,
        tiltCos: Math.cos(tilt),
        tiltSin: Math.sin(tilt),
        angle,
        orbitSpeed: (0.012 + rand() * 0.028) * (rand() > 0.2 ? 1 : -1),
        rotX: rand() * Math.PI,
        rotY: rand() * Math.PI,
        rotZ: rand() * Math.PI,
        spinX: (rand() - 0.5) * 0.7,
        spinY: (rand() - 0.5) * 0.7,
        spinZ: (rand() - 0.5) * 0.7,
        scale,
        worldPos,
      };

      this.dummyObj.position.copy(worldPos);
      this.dummyObj.rotation.set(ast.rotX, ast.rotY, ast.rotZ);
      this.dummyObj.scale.setScalar(scale);
      this.dummyObj.updateMatrix();
      instancedMeshes[variantIdx].setMatrixAt(localIdx, this.dummyObj.matrix);

      counts[variantIdx] += 1;
      this.movingAsteroids.push(ast);
    }

    instancedMeshes.forEach((im, idx) => {
      im.count = counts[idx];
      im.instanceMatrix.needsUpdate = true;
      im.frustumCulled = false;
      this.asteroidGroup.add(im);
      this.asteroidInstancedMeshes.push(im);
    });

    return this.movingAsteroids.length;
  }

  private computeAsteroidPos(
    center: THREE.Vector3,
    semiMajor: number,
    semiMinor: number,
    tiltCos: number,
    tiltSin: number,
    angle: number,
    out: THREE.Vector3
  ): THREE.Vector3 {
    const x = Math.cos(angle) * semiMajor;
    const flatZ = Math.sin(angle) * semiMinor;
    const y = flatZ * tiltSin;
    const z = flatZ * tiltCos;
    return out.set(center.x + x, center.y + y, center.z + z);
  }

  /**
   * Lightweight spatial bounce & impact detection against all 240 moving asteroids.
   * Returns collision impact intensity (>0 if hit).
   */
  public resolveMovingAsteroidCollisions(
    shipWorldPos: THREE.Vector3,
    shipVelocity: THREE.Vector3,
    shipRadius = 6.5
  ): number {
    for (const ast of this.movingAsteroids) {
      const minDist = shipRadius + ast.scale * 0.9;
      this.tmpDelta.copy(shipWorldPos).sub(ast.worldPos);
      const distSq = this.tmpDelta.lengthSq();
      if (distSq < minDist * minDist && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const normal = this.tmpDelta.divideScalar(dist);
        const overlap = minDist - dist;
        shipWorldPos.addScaledVector(normal, overlap + 0.4);

        const approachSpeed = -shipVelocity.dot(normal);
        if (approachSpeed > 0) {
          shipVelocity.addScaledVector(normal, approachSpeed * 1.45 + 3.0);
        }
        return Math.min(1.5, Math.max(0.2, approachSpeed / 30));
      }
    }
    return 0;
  }

  public getClosestPlanetInfluence(shipWorldPos: THREE.Vector3): ClosestPlanetInfluence | null {
    let best: CelestialBodyData | null = null;
    let bestAlt = Infinity;

    for (const node of this.orbitNodes) {
      const b = node.data;
      const d = shipWorldPos.distanceTo(b.position) - b.radius;
      if (d < bestAlt) {
        bestAlt = d;
        best = b;
      }
    }

    if (!best) return null;
    const soiBand = best.radius * 0.95 + 650;
    if (bestAlt > soiBand) return null;

    this.tmpDir.copy(shipWorldPos).sub(best.position).normalize();
    const rRatio = best.radius / Math.max(best.radius, best.radius + bestAlt);
    const gMag = best.gravityG * 9.81 * rRatio * rRatio;
    this.tmpGrav.copy(this.tmpDir).multiplyScalar(-gMag);

    let atmoDensity = 0;
    if (best.atmosphereRadius && bestAlt < best.atmosphereRadius - best.radius + 160) {
      const atmoSpan = Math.max(120, best.atmosphereRadius - best.radius + 160);
      atmoDensity = Math.max(0, Math.min(1, 1 - bestAlt / atmoSpan));
    }

    return {
      body: best,
      altitudeAboveSurface: bestAlt,
      radialUp: this.tmpDir.clone(),
      gravityAccel: this.tmpGrav.clone(),
      atmoDensity,
    };
  }

  public getMovingAsteroidSample(): ReadonlyArray<MovingAsteroid> {
    return this.movingAsteroids;
  }

  public getAllTargetableBodies(): CelestialBodyData[] {
    const comets = this.cometSystem ? this.cometSystem.getCometBodies() : [];
    return [...this.bodies, ...comets, ...this.extraTargets];
  }

  public setExtraTargets(targets: CelestialBodyData[]): void {
    this.extraTargets = targets;
  }

  public shiftOrigin(delta: THREE.Vector3): void {
    this.worldGroup.position.sub(delta);
  }

  public update(dt: number, elapsedSec: number, cameraPos: THREE.Vector3): void {
    this.skyGroup.position.copy(cameraPos);

    for (const sm of this.sunMaterials) {
      sm.uniforms.uTime.value = elapsedSec;
    }

    // 1. Update planetary orbital motion + axial spin + shader time
    for (const node of this.orbitNodes) {
      node.orbitAngle += node.blueprint.orbitSpeed * dt;
      this.computeOrbitPosition(node.blueprint, node.orbitAngle, node.data.position);
      node.group.position.copy(node.data.position);

      if (node.surfaceMesh) {
        node.surfaceMesh.rotation.y += node.data.rotationSpeed * dt;
      }
      if (node.cloudMesh) {
        node.cloudMesh.rotation.y += 0.0065 * dt;
      }
      if (node.surfaceMat?.uniforms.uTime) {
        node.surfaceMat.uniforms.uTime.value = elapsedSec;
      }
      if (node.cloudMat?.uniforms.uTime) {
        node.cloudMat.uniforms.uTime.value = elapsedSec;
      }
      if (node.ringMat) {
        node.group.getWorldPosition(node.ringMat.uniforms.uPlanetCenter.value);
      }
      if (node.accretionMat) {
        node.accretionMat.uniforms.uTime.value = elapsedSec;
      }
      if (node.photonRimMat) {
        node.photonRimMat.uniforms.uTime.value = elapsedSec;
      }
    }

    // 2. Update 240 moving & tumbling asteroids in real time
    if (this.movingAsteroids.length > 0 && this.asteroidInstancedMeshes.length > 0) {
      for (const ast of this.movingAsteroids) {
        ast.angle += ast.orbitSpeed * dt;
        ast.rotX += ast.spinX * dt;
        ast.rotY += ast.spinY * dt;
        ast.rotZ += ast.spinZ * dt;

        this.computeAsteroidPos(
          ast.center,
          ast.semiMajor,
          ast.semiMinor,
          ast.tiltCos,
          ast.tiltSin,
          ast.angle,
          ast.worldPos
        );

        this.dummyObj.position.copy(ast.worldPos);
        this.dummyObj.rotation.set(ast.rotX, ast.rotY, ast.rotZ);
        this.dummyObj.scale.setScalar(ast.scale);
        this.dummyObj.updateMatrix();
        this.asteroidInstancedMeshes[ast.variantIdx]?.setMatrixAt(ast.instanceIdx, this.dummyObj.matrix);
      }
      for (const im of this.asteroidInstancedMeshes) {
        im.instanceMatrix.needsUpdate = true;
      }
    }

    // 3. Update Comets & twin anti-sunward tails
    this.cometSystem?.update(dt, elapsedSec, this.sunDirection);
  }

  private disposeSystemContents(): void {
    this.cometSystem?.dispose();
    this.cometSystem = null;

    const cachedGeos = new Set(this.cachedAsteroidVariants?.map((v) => v.geo) ?? []);
    const cachedMats = new Set(this.cachedAsteroidVariants?.map((v) => v.mat) ?? []);

    for (const im of this.asteroidInstancedMeshes) {
      im.dispose();
    }

    this.bodies.length = 0;
    this.orbitNodes.length = 0;
    this.nodeById.clear();
    this.movingAsteroids.length = 0;
    this.asteroidInstancedMeshes.length = 0;
    this.sunMaterials.length = 0;

    const clearGroup = (g: THREE.Group) => {
      g.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry && !cachedGeos.has(mesh.geometry)) {
            mesh.geometry.dispose();
          }
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => {
              if (!cachedMats.has(m)) m.dispose();
            });
          } else if (mesh.material && !cachedMats.has(mesh.material)) {
            mesh.material.dispose();
          }
        } else if ((obj as THREE.Sprite).isSprite) {
          (obj as THREE.Sprite).material?.dispose();
        }
      });
      g.clear();
    };

    clearGroup(this.skyGroup);
    clearGroup(this.worldGroup);
  }

  public dispose(): void {
    this.disposeSystemContents();
    if (this.cachedAsteroidVariants) {
      for (const v of this.cachedAsteroidVariants) {
        v.geo.dispose();
        v.mat.dispose();
      }
      this.cachedAsteroidVariants = null;
    }
    this.scene.remove(this.sunLight);
    this.scene.remove(this.hemiLight);
    this.scene.remove(this.rimLight);
    if (this.secondaryLight) {
      this.scene.remove(this.secondaryLight);
    }
  }
}
