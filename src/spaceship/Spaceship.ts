import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { FlightTelemetry } from '../core/types';
import { buildAstra01ProceduralModel } from './Astra01FallbackBuilder';

export interface CockpitMfdMeshes {
  left: THREE.Mesh | null;
  center: THREE.Mesh | null;
  right: THREE.Mesh | null;
}

/**
 * Manages the ASTRA-01 Vanguard 3D spacecraft model, dynamic fusion thruster plumes,
 * engine core lighting, cockpit canopy glass, atmospheric skim plasma, and 3 live MFD meshes.
 */
export class Spaceship {
  public readonly root = new THREE.Group();
  public readonly cockpitAnchor = new THREE.Object3D();
  public readonly mfdMeshes: CockpitMfdMeshes = { left: null, center: null, right: null };

  private readonly plumes: THREE.Mesh[] = [];
  private readonly engineCores: THREE.Mesh[] = [];
  private reentryShieldMesh!: THREE.Mesh;
  private reentryMat!: THREE.ShaderMaterial;
  private engineLight!: THREE.PointLight;
  private navBlinkTime = 0;
  private navTailMesh: THREE.Mesh | null = null;
  private modelLoaded = false;

  constructor(scene: THREE.Scene) {
    this.root.name = 'ASTRA01_ShipRoot';
    this.cockpitAnchor.position.set(0, 1.0, -3.52);
    this.root.add(this.cockpitAnchor);

    const cockpitGlow = new THREE.PointLight(0x7acbff, 2.2, 5.5, 1.5);
    cockpitGlow.position.set(0, 1.18, -4.15);
    this.root.add(cockpitGlow);

    scene.add(this.root);
    this.buildThrusterVfx();
    this.buildReentrySkimVfx();
  }

  private buildReentrySkimVfx(): void {
    this.reentryMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uHeat: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uHeat;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float forwardMask = smoothstep(0.15, 0.95, vUv.y);
          float shimmer = 0.80 + 0.20 * sin(vUv.y * 32.0 + uTime * 28.0) * cos(vUv.x * 18.0 - uTime * 19.0);
          vec3 col = mix(vec3(1.0, 0.32, 0.05), vec3(1.0, 0.88, 0.62), forwardMask);
          float alpha = forwardMask * shimmer * uHeat * 0.62;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col * 1.6, alpha);
        }
      `,
    });
    const shieldGeo = new THREE.SphereGeometry(3.4, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.55);
    shieldGeo.scale(1.15, 0.62, 2.8);
    shieldGeo.rotateX(-Math.PI * 0.5);
    this.reentryShieldMesh = new THREE.Mesh(shieldGeo, this.reentryMat);
    this.reentryShieldMesh.position.set(0, 0.05, -2.5);
    this.reentryShieldMesh.visible = false;
    this.root.add(this.reentryShieldMesh);
  }

  public async loadModel(): Promise<boolean> {
    const loader = new GLTFLoader();
    let model: THREE.Group;
    let source = 'Blender GLB';

    try {
      const gltf = await loader.loadAsync('./assets/models/ASTRA01_Vanguard.glb');
      model = gltf.scene;
      model.name = 'ASTRA01_GLB_Model';
    } catch {
      source = 'Procedural Hard-Surface Fallback';
      model = buildAstra01ProceduralModel();
    }

    model.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.frustumCulled = false;

        if (mesh.name === 'MFD_Left') this.mfdMeshes.left = mesh;
        if (mesh.name === 'MFD_Center') this.mfdMeshes.center = mesh;
        if (mesh.name === 'MFD_Right') this.mfdMeshes.right = mesh;
        if (mesh.name.startsWith('Engine_Core')) this.engineCores.push(mesh);
        if (mesh.name === 'SM_NavLight_Tail') this.navTailMesh = mesh;

        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (mesh.name === 'SM_Canopy_Glass' && mat) {
          mat.transparent = true;
          mat.opacity = 0.22;
          mat.roughness = 0.08;
          mat.metalness = 0.12;
          mat.depthWrite = false;
          mat.side = THREE.DoubleSide;
        }
      }
    });

    this.root.add(model);
    this.modelLoaded = true;
    console.info(`[Spaceship] Loaded ASTRA-01 Vanguard (${source})`);
    return true;
  }

  private buildThrusterVfx(): void {
    const plumeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uIntensity: { value: 0.2 },
        uBoost: { value: 0.0 },
        uTime: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uIntensity;
        uniform float uBoost;
        uniform float uTime;
        varying vec2 vUv;

        void main() {
          float fade = pow(vUv.y, 1.85);
          float shimmer = 0.90 + 0.10 * sin(vUv.y * 28.0 - uTime * 36.0);
          vec3 baseBlue = vec3(0.24, 0.68, 1.0);
          vec3 boostCyan = vec3(0.58, 0.92, 1.0);
          vec3 coreWhite = vec3(0.95, 0.98, 1.0);

          vec3 col = mix(baseBlue, boostCyan, uBoost);
          col = mix(col, coreWhite, smoothstep(0.68, 0.98, vUv.y));
          float alpha = fade * shimmer * uIntensity;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col * 1.8, alpha);
        }
      `,
    });

    const nozzleConfigs = [
      { pos: new THREE.Vector3(-3.65, 0.02, 9.45), radius: 0.62, length: 4.8 },
      { pos: new THREE.Vector3(3.65, 0.02, 9.45), radius: 0.62, length: 4.8 },
      { pos: new THREE.Vector3(0.0, 0.15, 8.95), radius: 0.36, length: 3.1 },
    ];

    for (const cfg of nozzleConfigs) {
      const geo = new THREE.ConeGeometry(cfg.radius, cfg.length, 20, 1, true);
      geo.translate(0, -cfg.length * 0.5, 0);
      geo.rotateX(-Math.PI * 0.5);

      const plume = new THREE.Mesh(geo, plumeMat.clone());
      plume.position.copy(cfg.pos);
      this.root.add(plume);
      this.plumes.push(plume);
    }

    this.engineLight = new THREE.PointLight(0x4cb8ff, 4.0, 26, 1.8);
    this.engineLight.position.set(0, 0.1, 10.6);
    this.root.add(this.engineLight);
  }

  public isLoaded(): boolean {
    return this.modelLoaded;
  }

  public syncTransform(position: THREE.Vector3, quaternion: THREE.Quaternion): void {
    this.root.position.copy(position);
    this.root.quaternion.copy(quaternion);
  }

  public updateVfx(telemetry: FlightTelemetry, dt: number, elapsedSec: number): void {
    const forwardLoad = Math.max(0, telemetry.throttleOutput);
    const superBoost = telemetry.supercruiseActive || telemetry.boostActive;
    const idlePulse = 0.16 + 0.03 * Math.sin(elapsedSec * 9.0);
    const thrustIntensity = Math.min(1.4, idlePulse + forwardLoad * 0.85);
    const lengthScale = 0.28 + forwardLoad * 1.15 + (superBoost ? 0.95 : 0);

    for (const plume of this.plumes) {
      plume.scale.set(1.0 + (superBoost ? 0.2 : 0), 1.0 + (superBoost ? 0.2 : 0), lengthScale);
      const mat = plume.material as THREE.ShaderMaterial;
      mat.uniforms.uIntensity.value = thrustIntensity;
      mat.uniforms.uBoost.value = superBoost ? 1.0 : 0.0;
      mat.uniforms.uTime.value = elapsedSec;
    }

    this.engineLight.intensity = 2.5 + forwardLoad * 10.0 + (superBoost ? 8.5 : 0);

    for (const core of this.engineCores) {
      const m = core.material as THREE.MeshStandardMaterial;
      if (m && 'emissiveIntensity' in m) {
        m.emissiveIntensity = 1.8 + forwardLoad * 4.5 + (superBoost ? 3.5 : 0);
      }
    }

    const heat = telemetry.planetary.reentryHeat;
    this.reentryShieldMesh.visible = heat > 0.03;
    if (this.reentryShieldMesh.visible) {
      this.reentryMat.uniforms.uHeat.value = heat;
      this.reentryMat.uniforms.uTime.value = elapsedSec;
    }

    this.navBlinkTime += dt;
    if (this.navTailMesh) {
      const m = this.navTailMesh.material as THREE.MeshStandardMaterial;
      if (m && 'emissiveIntensity' in m) {
        const cycle = this.navBlinkTime % 1.8;
        m.emissiveIntensity = cycle < 0.12 || (cycle > 0.22 && cycle < 0.34) ? 6.5 : 0.4;
      }
    }
  }
}
