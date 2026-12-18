import * as THREE from 'three';
import type { CelestialBodyData } from '../core/types';
import type { ClosestPlanetInfluence } from '../planet/StarSystem';

export interface OrbitalAtmosphereSample {
  inSOI: boolean;
  planetName: string;
  altitudeAboveSurface: number;
  radialUp: THREE.Vector3;
  gravityAccel: THREE.Vector3;
  gravityG: number;
  atmoDensity: number;
  reentryHeat: number;
  daylightFactor: number;
  skyColorHex: number;
}

/**
 * Orbital Atmosphere, Gravity & Upper-Atmosphere Skim System.
 * Smoothly blends deep space into subtle Rayleigh rim glow when buzzing
 * low over planetary atmospheres across any star system.
 */
export class AtmosphereSystem {
  private readonly deepSpaceColor = new THREE.Color(0x020408);
  private readonly activeSkyColor = new THREE.Color(0x020408);
  private readonly bodyAtmoColor = new THREE.Color(0x4b85bf);

  public sampleFromInfluence(
    influence: ClosestPlanetInfluence | null,
    shipVelocity: THREE.Vector3,
    sunDirection: THREE.Vector3
  ): OrbitalAtmosphereSample {
    if (!influence) {
      return {
        inSOI: false,
        planetName: '',
        altitudeAboveSurface: 9999,
        radialUp: new THREE.Vector3(0, 1, 0),
        gravityAccel: new THREE.Vector3(),
        gravityG: 0,
        atmoDensity: 0,
        reentryHeat: 0,
        daylightFactor: 0,
        skyColorHex: 0x020408,
      };
    }

    const speed = shipVelocity.length();
    let reentryHeat = 0;
    if (influence.atmoDensity > 0.08 && speed > 110) {
      reentryHeat = Math.min(1, ((speed - 110) / 180) * influence.atmoDensity * 1.8);
    }

    const sunDot = influence.radialUp.dot(sunDirection);
    const daylightFactor = THREE.MathUtils.smoothstep(sunDot, -0.2, 0.35);

    return {
      inSOI: true,
      planetName: influence.body.name,
      altitudeAboveSurface: influence.altitudeAboveSurface,
      radialUp: influence.radialUp,
      gravityAccel: influence.gravityAccel,
      gravityG: influence.gravityAccel.length() / 9.81,
      atmoDensity: influence.atmoDensity,
      reentryHeat,
      daylightFactor,
      skyColorHex: influence.body.atmosphereColor ?? 0x4ca2ff,
    };
  }

  public applySceneAtmosphere(
    scene: THREE.Scene,
    sample: OrbitalAtmosphereSample,
    skyGroup: THREE.Group,
    starColors?: { skyHex?: number }
  ): void {
    skyGroup.visible = true;
    const baseHex = starColors?.skyHex ?? 0x020408;

    if (!sample.inSOI || sample.atmoDensity < 0.03) {
      scene.background = this.deepSpaceColor.setHex(baseHex);
      if (scene.fog) scene.fog = null;
      return;
    }

    // Subtle atmospheric haze tint on close orbital flyby (keeps deep-space stars crisp)
    const tintStrength = sample.atmoDensity * (0.28 + 0.55 * sample.daylightFactor) * 0.45;
    this.bodyAtmoColor.setHex(sample.skyColorHex);
    this.activeSkyColor
      .setHex(baseHex)
      .lerp(this.bodyAtmoColor, Math.min(0.65, tintStrength));
    scene.background = this.activeSkyColor;

    const fogDensity = sample.atmoDensity * 0.00018;
    if (fogDensity > 0.00002) {
      if (!(scene.fog instanceof THREE.FogExp2)) {
        scene.fog = new THREE.FogExp2(this.activeSkyColor.getHex(), fogDensity);
      } else {
        scene.fog.color.copy(this.activeSkyColor);
        scene.fog.density = fogDensity;
      }
    } else {
      scene.fog = null;
    }
  }

  public static isAtmosphereBody(body: CelestialBodyData): boolean {
    return Boolean(body.atmosphereRadius && body.atmosphereColor);
  }
}
