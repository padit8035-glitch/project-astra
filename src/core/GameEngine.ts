import * as THREE from 'three';
import { AtmosphereSystem } from '../atmosphere/AtmosphereSystem';
import { SpaceAudio } from '../audio/SpaceAudio';
import { CockpitInstruments } from '../cockpit/CockpitInstruments';
import { ExplorationSystem } from '../exploration/ExplorationSystem';
import { InventorySystem } from '../inventory/InventorySystem';
import { ASTRA01_SPECS, FlightController } from '../flight/FlightController';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { StarSystem } from '../planet/StarSystem';
import { STAR_SYSTEM_CATALOG } from '../planet/UniverseCatalog';
import { UpgradeSystem } from '../resources/UpgradeSystem';
import { Spaceship } from '../spaceship/Spaceship';
import { SpaceStation } from '../stations/SpaceStation';
import { FlightHUD } from '../ui/FlightHUD';
import { OverlayModals } from '../ui/OverlayModals';
import { CameraRig } from '../vfx/CameraRig';
import { SpaceDust } from '../vfx/SpaceDust';
import { FloatingOrigin } from './FloatingOrigin';
import { InputManager } from './InputManager';
import type {
  CameraMode,
  CelestialBodyData,
  FlightTelemetry,
  GameSettings,
  InputState,
  OverlayModalType,
  PerformanceMetrics,
  PlayerControlMode,
  StarSystemId,
} from './types';

const SAVE_STORAGE_KEY = 'project_astra_universe_v1';

declare global {
  interface Window {
    __ASTRA__?: {
      getTelemetry: () => FlightTelemetry;
      getPerformance: () => PerformanceMetrics;
      getPlayerMode: () => PlayerControlMode;
      getSystemId: () => StarSystemId;
      setCameraMode: (mode: CameraMode) => void;
      toggleCoupled: () => boolean;
      cycleTarget: () => string;
      getActiveTargetName: () => string;
      toggleMute: () => boolean;
      hyperjumpTo: (systemId: StarSystemId) => Promise<void>;
      dockAtStation: () => void;
      setModal: (modal: OverlayModalType) => void;
      getInventory: () => ReturnType<InventorySystem['serialize']>;
      getUpgrades: () => ReturnType<UpgradeSystem['serialize']>;
      getSettings: () => GameSettings;
      dismissLaunch: () => void;
      applyTestThrust: (forward: number, boost: boolean, durationSec: number) => void;
    };
  }
}

const NEUTRAL_INPUT: InputState = {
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
};

/**
 * Main PROJECT ASTRA Engine Orchestrator — Deep Universe Space Exploration Edition:
 * 3 Star Systems, Black Hole, Passing Twin-Tailed Comets, Moving Asteroid Belts,
 * Orbiting Planets & Moons, Supercruise, Interstellar Hyperjump, and Station Upgrades.
 */
export class GameEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;

  private readonly floatingOrigin = new FloatingOrigin(4000);
  private readonly physics = new PhysicsWorld();
  private readonly flight = new FlightController(ASTRA01_SPECS);
  private readonly cockpitMfd = new CockpitInstruments();
  private readonly audio = new SpaceAudio();
  private readonly atmosphere = new AtmosphereSystem();
  private readonly inventory = new InventorySystem();
  private readonly upgrades = new UpgradeSystem();
  private exploration!: ExplorationSystem;
  private spaceStation!: SpaceStation;
  private modals!: OverlayModals;
  private readonly hudRoot: HTMLElement;

  private starSystem!: StarSystem;
  private spaceship!: Spaceship;
  private spaceDust!: SpaceDust;
  private cameraRig!: CameraRig;
  private input!: InputManager;
  private hud!: FlightHUD;

  private settings: GameSettings = {
    quality: 'medium',
    masterVolume: 0.7,
    mouseSensitivity: 1.0,
    invertY: false,
  };

  private playerMode: PlayerControlMode = 'pilot';
  private toastMessage: string | null = null;
  private toastTimer = 0;
  private prevBoostActive = false;

  // Hyperjump transition state
  private hyperjumpTarget: StarSystemId | null = null;
  private hyperjumpTimer = 0;
  private hyperjumpSwitched = false;
  private switchingSystem = false;
  private readonly hyperjumpDuration = 1.15;

  private targetIndex = 1; // Default targeting Aurelia II ahead of cockpit
  private rafId = 0;
  private lastFrameTime = 0;
  private physicsAccumulator = 0;
  private elapsedSec = 0;
  private fpsFrames = 0;
  private fpsTimer = 0;
  private latestTelemetry!: FlightTelemetry;
  private perf: PerformanceMetrics = {
    fps: 60,
    frameTimeMs: 16.6,
    drawCalls: 0,
    triangles: 0,
    originShifts: 0,
  };

  private testThrustTimer = 0;
  private testForward = 0;
  private testBoost = false;

  private readonly tmpLocalShipPos = new THREE.Vector3();
  private readonly tmpWorldShipPos = new THREE.Vector3();
  private readonly tmpShipQuat = new THREE.Quaternion();

  constructor(canvas: HTMLCanvasElement, hudRoot: HTMLElement) {
    this.canvas = canvas;
    this.hudRoot = hudRoot;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      logarithmicDepthBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.15));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x020408);

    this.camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / window.innerHeight,
      0.12,
      280000
    );

    this.setupProceduralSpaceIBL();

    this.hud = new FlightHUD(hudRoot, () => {
      this.audio.unlock();
      this.audio.playUiBeep(780, 0.09);
      this.input.requestPointerLock();
    });

    this.modals = new OverlayModals(this.hudRoot, {
      onClose: () => this.openModal('none'),
      onHyperjump: (systemId) => {
        this.initiateHyperjump(systemId);
      },
      onRefuelAndRepair: () => {
        if (this.inventory.credits < 50) {
          this.showToast('INSUFFICIENT CREDITS (50 CR REQUIRED)');
          return;
        }
        this.inventory.credits -= 50;
        this.flight.repairSystems();
        this.audio.playPurchaseSuccess();
        this.showToast('SHIP REPAIRED & REFUELED (100%)');
        this.saveGame();
        this.refreshModal();
      },
      onBuyUpgrade: (id) => {
        if (this.upgrades.purchaseUpgrade(id, this.inventory)) {
          this.applyUpgrades();
          this.audio.playPurchaseSuccess();
          this.showToast(`UPGRADE INSTALLED: ${id.toUpperCase()} LV ${this.upgrades.levels[id]}`);
          this.saveGame();
          this.refreshModal();
        }
      },
      onUndock: () => {
        if (this.playerMode === 'station-docked') {
          this.undockFromStation();
        }
      },
      onSettingsChanged: (next) => {
        this.applySettings(next);
        this.saveGame();
        this.refreshModal();
      },
      onManualSave: () => {
        this.saveGame();
        this.audio.playPurchaseSuccess();
        this.showToast('PROGRESS SAVED TO LOCAL STORAGE');
      },
      onResetSave: () => {
        this.resetSave();
        this.audio.playUiBeep(420, 0.12);
        this.showToast('SAVE DATA RESET');
      },
    });

    window.addEventListener('resize', this.handleResize);
  }

  private setupProceduralSpaceIBL(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x08101c);

    const sunSpot = new THREE.Mesh(
      new THREE.SphereGeometry(4, 16, 12),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(6.0, 5.2, 4.0) })
    );
    sunSpot.position.set(16, 6, -12);
    envScene.add(sunSpot);

    const planetBounce = new THREE.Mesh(
      new THREE.SphereGeometry(6, 16, 12),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 1.05, 1.85) })
    );
    planetBounce.position.set(-6, -4, -18);
    envScene.add(planetBounce);

    const rimSpot = new THREE.Mesh(
      new THREE.SphereGeometry(5, 16, 12),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.55, 0.45) })
    );
    rimSpot.position.set(-14, 10, 12);
    envScene.add(rimSpot);

    const envRT = pmrem.fromScene(envScene, 0.04);
    this.scene.environment = envRT.texture;
    pmrem.dispose();
  }

  public async start(): Promise<void> {
    await this.physics.init();
    this.physics.createShipBody(new THREE.Vector3(0, 0, 0), ASTRA01_SPECS.dryMassKg);

    this.starSystem = new StarSystem(this.scene, 'aurelia');
    this.mountSystemStation('aurelia');
    this.exploration = new ExplorationSystem(this.scene);
    this.spaceship = new Spaceship(this.scene);
    this.spaceDust = new SpaceDust(this.scene);
    this.cameraRig = new CameraRig(this.camera);

    this.input = new InputManager(this.canvas, {
      onFirstUserGesture: () => {
        this.audio.unlock();
      },
      onToggleCamera: () => {
        const mode = this.cameraRig.toggleMode();
        this.audio.playUiBeep(860, 0.06);
        this.showToast(mode === 'cockpit' ? 'COCKPIT CAMERA' : 'EXTERNAL CHASE CAMERA', 1.4);
      },
      onToggleCoupled: () => {
        if (this.playerMode !== 'pilot') return;
        const coupled = this.flight.toggleCoupledMode();
        this.audio.playUiBeep(coupled ? 740 : 480, 0.08);
      },
      onCycleTarget: () => {
        this.cycleTarget();
      },
      onToggleHelp: () => {
        this.hud.toggleHelp();
      },
      onTogglePerf: () => {
        this.hud.togglePerf();
      },
      onToggleMouseMode: (mode) => {
        this.hud.setMouseMode(mode);
        this.audio.playUiBeep(mode === 'direct' ? 820 : 620, 0.07);
      },
      onStabilize: () => {
        if (this.playerMode !== 'pilot') return;
        this.flight.stabilizeSpin(this.physics);
        this.audio.playUiBeep(640, 0.08);
      },
      onDockToggle: () => {
        this.handleDockToggle();
      },
      onToggleMute: () => {
        const muted = this.audio.toggleMute();
        this.showToast(muted ? 'AUDIO MUTED' : 'AUDIO SYSTEMS ONLINE');
      },
      onToggleSupercruise: () => {
        if (this.playerMode !== 'pilot') return;
        this.audio.unlock();
        const closeToBody = (this.latestTelemetry?.planetary?.atmoDensity ?? 0) > 0.3;
        const res = this.flight.toggleSupercruise(closeToBody);
        if (res.reason) {
          this.showToast(res.reason.toUpperCase());
          this.audio.playUiBeep(380, 0.1);
        } else {
          this.audio.playSupercruiseEngage(res.active);
          this.showToast(
            res.active ? 'SUPERCRUISE DRIVE ENGAGED (4,500+ m/s)' : 'SUPERCRUISE DISENGAGED'
          );
        }
      },
      onScannerPing: () => {
        this.handleScannerPing();
      },
      onToggleAtlas: () => {
        const next: OverlayModalType =
          this.modals.getActiveModal() === 'atlas' ? 'none' : 'atlas';
        this.openModal(next);
      },
      onToggleGalaxyMap: () => {
        const next: OverlayModalType =
          this.modals.getActiveModal() === 'galaxy' ? 'none' : 'galaxy';
        this.openModal(next);
      },
      onToggleStationMenu: () => {
        if (this.playerMode !== 'station-docked') {
          this.showToast(`DOCK AT ${this.spaceStation.stationName} [G] FOR UPGRADES`);
          return;
        }
        const next: OverlayModalType =
          this.modals.getActiveModal() === 'station' ? 'none' : 'station';
        this.openModal(next);
      },
      onToggleSettings: () => {
        if (this.modals.getActiveModal() !== 'none') {
          this.openModal('none');
        } else {
          this.openModal('settings');
        }
      },
    });

    await Promise.all([
      this.spaceship.loadModel(),
      this.starSystem.populateMovingAsteroids(),
    ]);

    this.loadGame();
    this.applySettings(this.settings);
    this.applyUpgrades();

    this.cockpitMfd.bindToMeshes(this.spaceship.mfdMeshes);

    this.latestTelemetry = this.flight.buildTelemetry(
      this.physics,
      new THREE.Vector3(0, 0, 0),
      this.cameraRig.mode,
      0,
      0
    );

    this.exposeQaBridge();
    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private mountSystemStation(systemId: StarSystemId): void {
    const bp = STAR_SYSTEM_CATALOG[systemId];
    this.spaceStation = new SpaceStation(
      this.starSystem.worldGroup,
      bp.station.id,
      bp.station.name,
      new THREE.Vector3(...bp.station.position),
      systemId
    );
    this.starSystem.setExtraTargets([this.spaceStation.getNavigationData()]);
    this.targetIndex = Math.min(1, Math.max(0, this.starSystem.bodies.length - 1));
  }

  private initiateHyperjump(targetSystemId: StarSystemId): void {
    if (targetSystemId === this.starSystem.activeSystemId || this.hyperjumpTarget) return;
    this.openModal('none');
    this.audio.unlock();
    this.audio.playHyperjump();
    this.flight.setSupercruise(false);
    this.playerMode = 'pilot';
    this.hyperjumpTarget = targetSystemId;
    this.hyperjumpTimer = 0;
    this.hyperjumpSwitched = false;
    this.showToast(`HYPERJUMP INITIATED -> ${STAR_SYSTEM_CATALOG[targetSystemId].name}`, 2.5);
  }

  private async executeSystemSwitch(systemId: StarSystemId): Promise<void> {
    this.switchingSystem = true;
    try {
      this.spaceStation?.dispose();
      await this.starSystem.loadSystem(systemId);
      this.mountSystemStation(systemId);

      // Reset ship cleanly to deep-space arrival vector looking toward the new system
      const arrivalVel = new THREE.Vector3(0, 0, -45);
      this.floatingOrigin.worldOffset.set(0, 0, 0);
      this.starSystem.worldGroup.position.set(0, 0, 0);
      this.physics.setShipPosition(new THREE.Vector3(0, 0, 0));
      this.physics.setShipRotation(new THREE.Quaternion());
      this.physics.setShipLinearVelocity(arrivalVel);
      this.physics.setShipAngularVelocity(new THREE.Vector3(0, 0, 0));
      this.flight.syncVelocityReference(arrivalVel);

      this.inventory.recordSystemVisit(systemId);
      this.saveGame();
      this.showToast(`ARRIVED IN ${STAR_SYSTEM_CATALOG[systemId].name}`, 3.2);
    } finally {
      this.switchingSystem = false;
    }
  }

  private applyUpgrades(): void {
    const mult = this.upgrades.computeMultipliers();
    this.flight.applyUpgrades(mult);
    this.exploration.scannerRange = mult.scannerRange;
  }

  private applySettings(next: GameSettings): void {
    this.settings = { ...next };
    const ratio =
      next.quality === 'low'
        ? 0.85
        : next.quality === 'high'
          ? Math.min(window.devicePixelRatio, 1.5)
          : Math.min(window.devicePixelRatio, 1.15);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.audio.setMasterVolume(next.masterVolume);
    this.input?.setMouseSensitivity(next.mouseSensitivity);
    this.input?.setInvertPitch(next.invertY);
  }

  private openModal(modal: OverlayModalType): void {
    this.modals.setModal(
      modal,
      this.inventory,
      this.upgrades,
      this.settings,
      this.flight.hullIntegrity,
      this.flight.fuelPercent,
      this.starSystem.activeSystemId,
      this.spaceStation.stationName
    );
    this.input.setModalOpen(modal !== 'none');
    this.audio.playUiBeep(modal === 'none' ? 520 : 780, 0.06);
  }

  private refreshModal(): void {
    this.modals.refresh(
      this.inventory,
      this.upgrades,
      this.settings,
      this.flight.hullIntegrity,
      this.flight.fuelPercent,
      this.starSystem.activeSystemId,
      this.spaceStation.stationName
    );
  }

  private saveGame(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const payload = {
        inventory: this.inventory.serialize(),
        upgrades: this.upgrades.serialize(),
        settings: this.settings,
      };
      localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }

  private loadGame(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        inventory?: ReturnType<InventorySystem['serialize']>;
        upgrades?: ReturnType<UpgradeSystem['serialize']>;
        settings?: Partial<GameSettings>;
      };
      if (parsed.upgrades) this.upgrades.restore(parsed.upgrades);
      if (parsed.inventory) this.inventory.restore(parsed.inventory);
      if (parsed.settings) {
        this.settings = {
          quality: parsed.settings.quality ?? 'medium',
          masterVolume: parsed.settings.masterVolume ?? 0.7,
          mouseSensitivity: parsed.settings.mouseSensitivity ?? 1.0,
          invertY: Boolean(parsed.settings.invertY),
        };
      }
    } catch {
      // Ignore malformed save
    }
  }

  private resetSave(): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(SAVE_STORAGE_KEY);
    }
    this.inventory.restore({
      credits: 1500,
      visitedSystems: ['aurelia'],
      discoveries: [],
      missions: this.inventory.missions.map((m) => ({ ...m, completed: false })),
    });
    this.upgrades.restore({
      engine: 0,
      thrusters: 0,
      fuel: 0,
      hull: 0,
      scanner: 0,
      hyperdrive: 0,
    });
    this.applyUpgrades();
    this.refreshModal();
  }

  private handleDockToggle(): void {
    this.audio.unlock();
    if (this.playerMode === 'station-docked') {
      this.undockFromStation();
      return;
    }

    this.physics.getShipPosition(this.tmpLocalShipPos);
    this.floatingOrigin.localToWorld(this.tmpLocalShipPos, this.tmpWorldShipPos);
    if (this.spaceStation.isInDockingRange(this.tmpWorldShipPos)) {
      this.dockAtStation();
    } else {
      this.showToast(`APPROACH WITHIN 85m OF ${this.spaceStation.stationName} TO DOCK`);
    }
  }

  private dockAtStation(): void {
    const dockPos = new THREE.Vector3();
    const dockQuat = new THREE.Quaternion();
    this.spaceStation.getDockTransform(dockPos, dockQuat);
    const localPos = dockPos.sub(this.floatingOrigin.worldOffset);
    this.flight.setSupercruise(false);
    this.physics.setShipPosition(localPos);
    this.physics.setShipRotation(dockQuat);
    this.physics.setShipLinearVelocity(new THREE.Vector3(0, 0, 0));
    this.physics.setShipAngularVelocity(new THREE.Vector3(0, 0, 0));
    this.flight.syncVelocityReference(new THREE.Vector3(0, 0, 0));
    this.playerMode = 'station-docked';
    this.audio.playDockingClamp();
    this.showToast(`DOCKED AT ${this.spaceStation.stationName}`);
    this.openModal('station');
  }

  private undockFromStation(): void {
    this.openModal('none');
    const bayPos = new THREE.Vector3();
    const bayQuat = new THREE.Quaternion();
    this.spaceStation.getDockTransform(bayPos, bayQuat);
    bayPos.z += 24;
    const localPos = bayPos.sub(this.floatingOrigin.worldOffset);
    const departVel = new THREE.Vector3(0, 0, 10);
    this.physics.setShipPosition(localPos);
    this.physics.setShipLinearVelocity(departVel);
    this.flight.syncVelocityReference(departVel);
    this.playerMode = 'pilot';
    this.audio.playDockingClamp();
    this.showToast(`UNDOCKED FROM ${this.spaceStation.stationName}`);
  }

  private handleScannerPing(): void {
    this.audio.unlock();
    this.physics.getShipPosition(this.tmpLocalShipPos);
    this.floatingOrigin.localToWorld(this.tmpLocalShipPos, this.tmpWorldShipPos);

    const targets = this.starSystem.getAllTargetableBodies();
    const res = this.exploration.triggerScanPulse(
      this.tmpWorldShipPos,
      targets,
      this.starSystem.activeSystemId,
      this.starSystem.blueprint.name,
      this.inventory,
      this.floatingOrigin.worldOffset
    );
    this.audio.playScannerPing();
    if (res.newlyDiscovered.length > 0) {
      this.saveGame();
      this.showToast(
        `SCANNER: CHARTED ${res.newlyDiscovered[0].name} (+${res.creditsEarned} CR)`
      );
    } else if (res.detectedBodies.length > 0) {
      this.showToast(`SCANNER: ${res.detectedBodies.length} CHARTED OBJECT(S) IN ${this.exploration.scannerRange}m`);
    } else {
      this.showToast(`SCANNER PULSE (${this.exploration.scannerRange}m) — FLY CLOSER TO A WORLD OR COMET`);
    }
  }

  private showToast(msg: string, durationSec = 2.4): void {
    this.toastMessage = msg;
    this.toastTimer = durationSec;
  }

  private cycleTarget(): string {
    const allTargets = this.starSystem.getAllTargetableBodies();
    if (allTargets.length === 0) return '';
    this.targetIndex = (this.targetIndex + 1) % allTargets.length;
    this.audio.playUiBeep(920, 0.05);
    return allTargets[this.targetIndex].name;
  }

  private getActiveTarget(): CelestialBodyData | null {
    const allTargets = this.starSystem.getAllTargetableBodies();
    if (allTargets.length === 0) return null;
    if (this.targetIndex >= allTargets.length) this.targetIndex = 0;
    return allTargets[this.targetIndex] ?? null;
  }

  private exposeQaBridge(): void {
    window.__ASTRA__ = {
      getTelemetry: () => ({ ...this.latestTelemetry }),
      getPerformance: () => ({ ...this.perf }),
      getPlayerMode: () => this.playerMode,
      getSystemId: () => this.starSystem.activeSystemId,
      setCameraMode: (mode: CameraMode) => {
        if (this.cameraRig.mode !== mode) {
          this.cameraRig.toggleMode();
        }
      },
      toggleCoupled: () => this.flight.toggleCoupledMode(),
      cycleTarget: () => this.cycleTarget(),
      getActiveTargetName: () => this.getActiveTarget()?.name ?? '',
      toggleMute: () => this.audio.toggleMute(),
      hyperjumpTo: async (systemId: StarSystemId) => {
        await this.executeSystemSwitch(systemId);
      },
      dockAtStation: () => this.dockAtStation(),
      setModal: (modal: OverlayModalType) => this.openModal(modal),
      getInventory: () => this.inventory.serialize(),
      getUpgrades: () => this.upgrades.serialize(),
      getSettings: () => ({ ...this.settings }),
      dismissLaunch: () => this.hud.dismissLaunchOverlay(),
      applyTestThrust: (forward: number, boost: boolean, durationSec: number) => {
        this.testForward = forward;
        this.testBoost = boost;
        this.testThrustTimer = durationSec;
      },
    };
  }

  private handleResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(rawDt, 0.05);
    this.elapsedSec += dt;

    if (this.toastTimer > 0) {
      this.toastTimer = Math.max(0, this.toastTimer - dt);
      if (this.toastTimer === 0) this.toastMessage = null;
    }

    // Handle active Hyperjump transition
    let hyperjumpProgress = 0;
    if (this.hyperjumpTarget) {
      this.hyperjumpTimer += dt;
      hyperjumpProgress = Math.min(1, this.hyperjumpTimer / this.hyperjumpDuration);
      if (!this.hyperjumpSwitched && hyperjumpProgress >= 0.5) {
        this.hyperjumpSwitched = true;
        const target = this.hyperjumpTarget;
        void this.executeSystemSwitch(target);
      }
      if (hyperjumpProgress >= 1) {
        this.hyperjumpTarget = null;
        hyperjumpProgress = 0;
      }
    }

    const inputState = this.input.sample(dt);
    if (this.testThrustTimer > 0) {
      this.testThrustTimer = Math.max(0, this.testThrustTimer - dt);
      inputState.throttleForward = this.testForward;
      inputState.boost = this.testBoost;
    }

    const flightInput = this.playerMode === 'pilot' ? inputState : NEUTRAL_INPUT;

    this.physics.getShipPosition(this.tmpLocalShipPos);
    this.floatingOrigin.localToWorld(this.tmpLocalShipPos, this.tmpWorldShipPos);
    const shipVel = this.physics.getShipLinearVelocity();

    const influence = this.starSystem.getClosestPlanetInfluence(this.tmpWorldShipPos);
    const atmoSample = this.atmosphere.sampleFromInfluence(
      influence,
      shipVel,
      this.starSystem.sunDirection
    );

    const fixedDt = 1 / 60;
    this.physicsAccumulator += dt;
    let steps = 0;
    while (this.physicsAccumulator >= fixedDt && steps < 4) {
      if (this.playerMode === 'station-docked') {
        const dockWorld = new THREE.Vector3();
        const dockQuat = new THREE.Quaternion();
        this.spaceStation.getDockTransform(dockWorld, dockQuat);
        this.physics.setShipPosition(dockWorld.sub(this.floatingOrigin.worldOffset));
        this.physics.setShipRotation(dockQuat);
        this.physics.setShipLinearVelocity(new THREE.Vector3(0, 0, 0));
        this.physics.setShipAngularVelocity(new THREE.Vector3(0, 0, 0));
      } else {
        this.flight.update(
          this.physics,
          flightInput,
          fixedDt,
          influence
            ? {
                influence,
                atmosphere: atmoSample,
                worldOffset: this.floatingOrigin.worldOffset,
              }
            : undefined
        );
      }
      this.physics.step(fixedDt);
      this.physicsAccumulator -= fixedDt;
      steps += 1;
    }

    // Check collisions against moving & tumbling asteroids
    if (this.playerMode === 'pilot') {
      const currentVel = this.physics.getShipLinearVelocity();
      this.physics.getShipPosition(this.tmpLocalShipPos);
      this.floatingOrigin.localToWorld(this.tmpLocalShipPos, this.tmpWorldShipPos);
      const astImpact = this.starSystem.resolveMovingAsteroidCollisions(
        this.tmpWorldShipPos,
        currentVel
      );
      if (astImpact > 0) {
        this.physics.setShipPosition(this.tmpWorldShipPos.clone().sub(this.floatingOrigin.worldOffset));
        this.physics.setShipLinearVelocity(currentVel);
        this.flight.triggerImpact(astImpact);
      }
    }

    const impactIntensity = this.flight.consumeImpactIntensity();
    if (impactIntensity > 0) {
      this.audio.playHullImpact(impactIntensity);
    }

    this.physics.getShipPosition(this.tmpLocalShipPos);
    const shift = this.floatingOrigin.checkAndComputeShift(this.tmpLocalShipPos);
    if (shift) {
      this.physics.shiftOrigin(shift);
      this.starSystem.shiftOrigin(shift);
      this.cameraRig.shiftOrigin(shift);
      this.spaceDust.shiftOrigin(shift);
      this.exploration.shiftOrigin(shift);
      this.physics.getShipPosition(this.tmpLocalShipPos);
    }

    this.physics.getShipRotation(this.tmpShipQuat);
    this.spaceship.syncTransform(this.tmpLocalShipPos, this.tmpShipQuat);
    this.spaceship.root.updateMatrixWorld(true);
    this.floatingOrigin.localToWorld(this.tmpLocalShipPos, this.tmpWorldShipPos);

    this.latestTelemetry = this.flight.buildTelemetry(
      this.physics,
      this.tmpWorldShipPos,
      this.cameraRig.mode,
      this.input.mouseGimbalX,
      this.input.mouseGimbalY
    );

    if (this.playerMode === 'pilot' && !this.prevBoostActive && this.latestTelemetry.boostActive) {
      this.audio.playBoostIgnition();
    }
    this.prevBoostActive = this.latestTelemetry.boostActive;

    this.cameraRig.update(this.spaceship, this.latestTelemetry, inputState, dt);
    this.spaceship.updateVfx(this.latestTelemetry, dt, this.elapsedSec);
    this.spaceDust.update(
      this.tmpLocalShipPos,
      this.latestTelemetry.speed,
      dt,
      hyperjumpProgress > 0
    );
    this.starSystem.update(dt, this.elapsedSec, this.camera.position);
    if (!this.switchingSystem) {
      this.spaceStation.update(dt, this.elapsedSec);
    }
    this.exploration.update(dt);

    this.atmosphere.applySceneAtmosphere(
      this.scene,
      atmoSample,
      this.starSystem.skyGroup
    );

    const allTargets = this.starSystem.getAllTargetableBodies();
    const activeTarget = this.getActiveTarget();
    this.cockpitMfd.update(
      dt,
      this.latestTelemetry,
      allTargets,
      activeTarget,
      this.tmpWorldShipPos,
      this.tmpShipQuat
    );

    this.audio.update({
      telemetry: this.latestTelemetry,
      playerMode: this.playerMode,
      elapsedSec: this.elapsedSec,
    });

    this.renderer.render(this.scene, this.camera);

    this.fpsFrames += 1;
    this.fpsTimer += rawDt;
    if (this.fpsTimer >= 0.5) {
      this.perf = {
        fps: Math.round(this.fpsFrames / this.fpsTimer),
        frameTimeMs: (this.fpsTimer / this.fpsFrames) * 1000,
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        originShifts: this.floatingOrigin.shiftCount,
      };
      this.fpsFrames = 0;
      this.fpsTimer = 0;
    }

    let interactionHint: string | null = null;
    if (this.playerMode === 'station-docked') {
      interactionHint = '[K] STATION SERVICES & UPGRADES  •  [G] UNDOCK';
    } else if (!this.switchingSystem && this.spaceStation.isInDockingRange(this.tmpWorldShipPos)) {
      interactionHint = `${this.spaceStation.stationName} DOCKING BAY — PRESS [G] TO DOCK`;
    } else {
      interactionHint = '[TAB] SCAN NEARBY WORLD  •  [B] GALAXY HYPERJUMP';
    }

    this.hud.update(
      this.latestTelemetry,
      activeTarget,
      this.floatingOrigin.worldOffset,
      this.camera,
      this.perf,
      {
        playerMode: this.playerMode,
        systemName: this.starSystem.blueprint.name,
        zoneName: this.spaceStation.stationName,
        interactionHint,
        audioMuted: this.audio.isMuted(),
        toastMessage: this.toastMessage,
        activeModal: this.modals.getActiveModal(),
        credits: this.inventory.credits,
        discoveredCount: this.inventory.discoveries.length,
        totalBodiesInSystem: this.starSystem.blueprint.bodies.length,
        hyperjumpProgress,
      }
    );
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.input?.dispose();
    this.audio.dispose();
    this.starSystem.dispose();
    this.physics.dispose();
    this.renderer.dispose();
  }
}
