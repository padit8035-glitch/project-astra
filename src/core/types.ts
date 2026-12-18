import type * as THREE from 'three';

export type CameraMode = 'chase' | 'cockpit';

export type PlayerControlMode = 'pilot' | 'station-docked';

export type StarSystemId = 'aurelia' | 'vulcanis' | 'cygnus';

export type CelestialBodyType =
  | 'terrestrial'
  | 'ice'
  | 'desert'
  | 'moon'
  | 'gas-giant'
  | 'ice-giant'
  | 'volcanic'
  | 'alien'
  | 'black-hole'
  | 'comet'
  | 'station';

export type PlanetType = CelestialBodyType;

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type OverlayModalType = 'none' | 'atlas' | 'galaxy' | 'station' | 'settings';

export interface GameSettings {
  quality: GraphicsQuality;
  masterVolume: number; // 0..1
  mouseSensitivity: number; // 0.4..2.0
  invertY: boolean;
}

export interface Vector3Like {
  x: number;
  y: number;
  z: number;
}

export interface InputState {
  throttleForward: number; // -1..1 (W/S)
  strafeRight: number;     // -1..1 (D/A)
  strafeUp: number;        // -1..1 (Space/Ctrl)
  pitch: number;           // -1..1
  yaw: number;             // -1..1
  roll: number;            // -1..1 (Q/E)
  boost: boolean;          // Shift
  brake: boolean;          // X
  freeLook: boolean;       // Alt
  freeLookDeltaX: number;
  freeLookDeltaY: number;
  lookDeltaX: number;
  lookDeltaY: number;
  sprint: boolean;
}

export interface ShipSpecs {
  name: string;
  designation: string;
  dryMassKg: number;
  mainAccel: number;        // m/s^2
  retroAccel: number;       // m/s^2
  strafeAccel: number;      // m/s^2
  boostMultiplier: number;
  maxSpeedScm: number;      // m/s (normal cruise)
  maxSpeedBoost: number;    // m/s (boost)
  pitchTorqueAccel: number; // rad/s^2
  yawTorqueAccel: number;   // rad/s^2
  rollTorqueAccel: number;  // rad/s^2
  maxAngularSpeed: number;  // rad/s
  coupledLinearDamping: number;
  coupledAngularDamping: number;
  decoupledAngularDamping: number;
  boostDrainPerSec: number;
  boostRechargePerSec: number;
}

export type LandingStatus =
  | 'SPACE'
  | 'APPROACH'
  | 'ORBITAL FLYBY'
  | 'SKIMMING ATMO'
  | 'SOI BOUNDARY';

export interface PlanetaryFlightState {
  inSOI: boolean;
  planetName: string;
  altitudeAGL: number;
  verticalSpeed: number;
  gravityG: number;
  atmoDensity: number;
  reentryHeat: number;
  surfaceSlopeDeg: number;
  isOceanBelow: boolean;
  landingZoneValid: boolean;
  isLanded: boolean;
  landingStatus: LandingStatus;
}

export interface FlightTelemetry {
  speed: number;               // m/s magnitude
  forwardSpeed: number;        // signed m/s along nose
  localVelocity: Vector3Like;  // velocity in ship local space
  worldPosition: Vector3Like;  // logical double-precision world coordinates (m)
  throttleOutput: number;      // -1..1 active main engine load
  boostActive: boolean;
  boostCharge: number;         // 0..100
  fuelPercent: number;         // 0..100
  hullIntegrity: number;       // 0..100
  oxygenPercent: number;       // 0..100
  gForce: number;              // instantaneous G load
  coupledMode: boolean;
  brakeActive: boolean;
  landingGearDown: boolean;
  cameraMode: CameraMode;
  headingDeg: number;          // 0..360
  pitchDeg: number;            // -90..90
  rollDeg: number;             // -180..180
  rcsActivity: number;         // 0..1 intensity for audio/VFX
  mouseGimbalX: number;        // -1..1 reticle offset
  mouseGimbalY: number;        // -1..1 reticle offset
  supercruiseActive?: boolean;
  planetary: PlanetaryFlightState;
}

export interface CelestialBodyData {
  id: string;
  name: string;
  type: CelestialBodyType;
  description: string;
  position: THREE.Vector3;     // logical world coordinates (meters)
  radius: number;              // meters
  atmosphereRadius?: number;
  atmosphereColor?: number;
  hasRings?: boolean;
  ringColor?: number;
  hasClouds?: boolean;
  primaryColor?: number;
  secondaryColor?: number;
  gravityG: number;
  temperatureC: number;
  atmosphereLabel: string;
  rotationSpeed: number;
  systemId?: StarSystemId;
}

export interface PerformanceMetrics {
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  originShifts: number;
}

export interface SpaceHudState {
  playerMode: PlayerControlMode;
  systemName: string;
  zoneName: string;
  interactionHint: string | null;
  audioMuted: boolean;
  toastMessage: string | null;
  activeModal: OverlayModalType;
  credits: number;
  discoveredCount: number;
  totalBodiesInSystem: number;
  hyperjumpProgress: number; // 0 = inactive, >0..1 = warp flash
}
