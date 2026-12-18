import * as THREE from 'three';
import type { MouseSteeringMode } from '../core/InputManager';
import type {
  CelestialBodyData,
  FlightTelemetry,
  PerformanceMetrics,
  SpaceHudState,
} from '../core/types';
import './hud.css';

const FLIGHT_HELP_HTML = `
  <div class="panel-header"><span>DEEP SPACE FLIGHT</span><span>[H] HIDE</span></div>
  <div><kbd>W / S</kbd> Forward / Reverse Thrust</div>
  <div><kbd>A / D</kbd> Lateral Strafe</div>
  <div><kbd>SPC/CTL</kbd> Vertical Thrusters Up / Down</div>
  <div><kbd>Q / E</kbd> Roll Left / Right</div>
  <div><kbd>MOUSE</kbd> Pitch / Yaw (or Arrows)</div>
  <div><kbd>SHIFT</kbd> Fusion Boost</div>
  <div><kbd>J</kbd> Supercruise Drive (4,500 m/s)</div>
  <div><kbd>X</kbd> Space Brake</div>
  <div><kbd>C</kbd> Coupled / Decoupled IFCS</div>
  <div><kbd>M</kbd> Direct / VJoy Mouse Mode</div>
  <div><kbd>R</kbd> Stabilize Spin</div>
  <div><kbd>V</kbd> Chase / Cockpit Camera</div>
  <div><kbd>T</kbd> Cycle Target (Planets / Comets)</div>
  <div><kbd>TAB</kbd> Orbital Scanner Pulse</div>
  <div><kbd>B</kbd> Galaxy Star Map &amp; Hyperjump</div>
  <div><kbd>G / K</kbd> Dock / Station Upgrades</div>
  <div><kbd>I / ESC</kbd> Galactic Atlas / Settings</div>
  <div><kbd>U / F3</kbd> Mute Audio / Performance</div>
`;

/**
 * Minimalist Sci-Fi Space Exploration HUD:
 * Top system/heading bar, galaxy jump flash, orbital flyby strip,
 * dynamic targeting brackets for orbiting worlds & passing comets, and ship telemetry.
 */
export class FlightHUD {
  private readonly root: HTMLElement;
  private readonly systemTagEl: HTMLElement;
  private readonly hyperjumpFlashEl: HTMLElement;
  private readonly speedEl: HTMLElement;
  private readonly gForceEl: HTMLElement;
  private readonly leftSubEl: HTMLElement;
  private readonly creditsEl: HTMLElement;
  private readonly headingEl: HTMLElement;
  private readonly pitchEl: HTMLElement;
  private readonly camBadgeEl: HTMLElement;
  private readonly boostBarEl: HTMLElement;
  private readonly boostPctEl: HTMLElement;
  private readonly fuelBarEl: HTMLElement;
  private readonly fuelPctEl: HTMLElement;
  private readonly hullBarEl: HTMLElement;
  private readonly hullPctEl: HTMLElement;
  private readonly coupledPillEl: HTMLElement;
  private readonly brakePillEl: HTMLElement;
  private readonly boostPillEl: HTMLElement;
  private readonly mousePillEl: HTMLElement;
  private readonly audioPillEl: HTMLElement;
  private readonly reticleEl: HTMLElement;
  private readonly gimbalEl: HTMLElement;
  private readonly horizonEl: HTMLElement;
  private readonly targetBracketEl: HTMLElement;
  private readonly targetBracketLabelEl: HTMLElement;
  private readonly navNameEl: HTMLElement;
  private readonly navTypeEl: HTMLElement;
  private readonly navDistEl: HTMLElement;
  private readonly navGravEl: HTMLElement;
  private readonly navTempEl: HTMLElement;
  private readonly navAtmoEl: HTMLElement;
  private readonly navDescEl: HTMLElement;
  private readonly helpEl: HTMLElement;
  private readonly perfEl: HTMLElement;
  private readonly interactPromptEl: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly planetStripEl: HTMLElement;
  private readonly planetAltEl: HTMLElement;
  private readonly planetVsiEl: HTMLElement;
  private readonly planetGravEl: HTMLElement;
  private readonly planetAtmoEl: HTMLElement;
  private readonly planetStatusEl: HTMLElement;
  private readonly launchOverlayEl: HTMLElement;

  private helpVisible = true;
  private perfVisible = true;
  private readonly tmpProj = new THREE.Vector3();

  constructor(container: HTMLElement, onLaunch: () => void) {
    this.root = container;
    this.root.innerHTML = `
      <div class="hyperjump-flash" id="hyperjump-flash"></div>

      <div class="hud-top-bar">
        <span class="hud-tag" id="hud-system-name">AURELIA SOLAR SYSTEM</span>
        <span class="hud-heading-val" id="hud-heading">HDG 000°</span>
        <span class="hud-tag" id="hud-pitch">PIT +00°</span>
        <span class="hud-tag" id="hud-cam">EXT CHASE</span>
        <span class="hud-tag cr-gold" id="hud-credits">1,500 CR</span>
      </div>

      <div class="hud-help" id="hud-help">${FLIGHT_HELP_HTML}</div>

      <div class="hud-perf" id="hud-perf">
        <div id="perf-fps">-- FPS</div>
        <div id="perf-draw">DRAW: -- | TRIS: --</div>
        <div id="perf-pos">POS: 0, 0, 0</div>
      </div>

      <div class="hud-toast" id="hud-toast"></div>

      <div class="hud-planetary-strip" id="hud-planetary-strip">
        <div class="planet-metric"><span>FLYBY ALT</span><strong id="p-alt">0 m</strong></div>
        <div class="planet-metric"><span>VSI</span><strong id="p-vsi">+0.0 m/s</strong></div>
        <div class="planet-metric"><span>GRAV</span><strong id="p-grav">1.00 G</strong></div>
        <div class="planet-metric"><span>ATMO</span><strong id="p-atmo">0%</strong></div>
        <div class="planet-status-badge" id="p-status">ORBITAL FLYBY</div>
      </div>

      <div class="hud-reticle" id="hud-reticle">
        <div class="reticle-horizon" id="hud-horizon"><span></span><span></span></div>
        <div class="reticle-center"></div>
        <div class="reticle-gimbal" id="hud-gimbal"></div>
      </div>

      <div class="target-bracket" id="target-bracket">
        <div class="target-bracket-box">
          <div class="target-bracket-label" id="target-bracket-label">AURELIA II</div>
        </div>
      </div>

      <div class="hud-interact-prompt" id="hud-interact-prompt"></div>

      <div class="hud-panel hud-left">
        <div class="panel-header">
          <span>ASTRA-01 VANGUARD</span>
          <span id="hud-left-sub">6DOF IFCS</span>
        </div>
        <div class="speed-readout">
          <div>
            <span class="speed-value" id="hud-speed">0</span>
            <span class="speed-unit">m/s</span>
          </div>
          <div class="gforce-badge" id="hud-gforce">0.0 G</div>
        </div>

        <div class="bar-row">
          <div class="bar-label"><span>BOOST CAPACITOR</span><span id="hud-boost-pct">100%</span></div>
          <div class="bar-track"><div class="bar-fill boost" id="hud-boost-bar" style="width:100%"></div></div>
        </div>
        <div class="bar-row">
          <div class="bar-label"><span>FUSION FUEL</span><span id="hud-fuel-pct">100%</span></div>
          <div class="bar-track"><div class="bar-fill fuel" id="hud-fuel-bar" style="width:100%"></div></div>
        </div>
        <div class="bar-row">
          <div class="bar-label"><span>HULL INTEGRITY</span><span id="hud-hull-pct">100%</span></div>
          <div class="bar-track"><div class="bar-fill" id="hud-hull-bar" style="width:100%"></div></div>
        </div>

        <div class="status-pills">
          <span class="pill active-cyan" id="pill-coupled">COUPLED</span>
          <span class="pill active-cyan" id="pill-mouse">STEER: DIRECT</span>
          <span class="pill active-cyan" id="pill-audio">AUDIO: ON</span>
          <span class="pill" id="pill-boost">BOOST</span>
          <span class="pill" id="pill-brake">BRAKE</span>
        </div>
      </div>

      <div class="hud-panel hud-right">
        <div class="panel-header">
          <span>NAVIGATION TARGET</span>
          <span>[T] CYCLE</span>
        </div>
        <div class="nav-body-name" id="nav-name">AURELIA II</div>
        <div class="nav-body-type" id="nav-type">TERRESTRIAL CLASS</div>
        <div class="nav-grid">
          <div><span>DISTANCE</span><strong id="nav-dist">0.00 km</strong></div>
          <div><span>GRAVITY</span><strong id="nav-grav">1.02 G</strong></div>
          <div><span>MEAN TEMP</span><strong id="nav-temp">+16 °C</strong></div>
          <div><span>ATMOSPHERE</span><strong id="nav-atmo">1.04 ATM</strong></div>
        </div>
        <div class="nav-desc" id="nav-desc"></div>
      </div>

      <div class="launch-overlay" id="launch-overlay">
        <div class="launch-card">
          <div class="launch-kicker">PROJECT ASTRA // DEEP UNIVERSE EDITION</div>
          <div class="launch-title">PROJECT ASTRA</div>
          <div class="launch-sub">REALISTIC SPACE EXPLORATION SIMULATOR</div>
          <div class="launch-meta">
            <div><span>STAR SYSTEMS</span>3 + BLACK HOLE</div>
            <div><span>PHENOMENA</span>ORBITS, COMETS, BELTS</div>
            <div><span>PROPULSION</span>6DOF + HYPERJUMP</div>
          </div>
          <button class="launch-btn" id="btn-launch">INITIATE FLIGHT SYSTEMS</button>
          <div class="launch-hint">Supercruise [J] • Scan Worlds &amp; Comets [Tab] • Galaxy Map [B] • Station Upgrades [G / K]</div>
        </div>
      </div>
    `;

    this.systemTagEl = this.q('#hud-system-name');
    this.hyperjumpFlashEl = this.q('#hyperjump-flash');
    this.speedEl = this.q('#hud-speed');
    this.gForceEl = this.q('#hud-gforce');
    this.leftSubEl = this.q('#hud-left-sub');
    this.creditsEl = this.q('#hud-credits');
    this.headingEl = this.q('#hud-heading');
    this.pitchEl = this.q('#hud-pitch');
    this.camBadgeEl = this.q('#hud-cam');
    this.boostBarEl = this.q('#hud-boost-bar');
    this.boostPctEl = this.q('#hud-boost-pct');
    this.fuelBarEl = this.q('#hud-fuel-bar');
    this.fuelPctEl = this.q('#hud-fuel-pct');
    this.hullBarEl = this.q('#hud-hull-bar');
    this.hullPctEl = this.q('#hud-hull-pct');
    this.coupledPillEl = this.q('#pill-coupled');
    this.brakePillEl = this.q('#pill-brake');
    this.boostPillEl = this.q('#pill-boost');
    this.mousePillEl = this.q('#pill-mouse');
    this.audioPillEl = this.q('#pill-audio');
    this.reticleEl = this.q('#hud-reticle');
    this.gimbalEl = this.q('#hud-gimbal');
    this.horizonEl = this.q('#hud-horizon');
    this.targetBracketEl = this.q('#target-bracket');
    this.targetBracketLabelEl = this.q('#target-bracket-label');
    this.navNameEl = this.q('#nav-name');
    this.navTypeEl = this.q('#nav-type');
    this.navDistEl = this.q('#nav-dist');
    this.navGravEl = this.q('#nav-grav');
    this.navTempEl = this.q('#nav-temp');
    this.navAtmoEl = this.q('#nav-atmo');
    this.navDescEl = this.q('#nav-desc');
    this.helpEl = this.q('#hud-help');
    this.perfEl = this.q('#hud-perf');
    this.interactPromptEl = this.q('#hud-interact-prompt');
    this.toastEl = this.q('#hud-toast');
    this.planetStripEl = this.q('#hud-planetary-strip');
    this.planetAltEl = this.q('#p-alt');
    this.planetVsiEl = this.q('#p-vsi');
    this.planetGravEl = this.q('#p-grav');
    this.planetAtmoEl = this.q('#p-atmo');
    this.planetStatusEl = this.q('#p-status');
    this.launchOverlayEl = this.q('#launch-overlay');

    const launchBtn = this.q('#btn-launch');
    launchBtn.addEventListener('click', () => {
      this.dismissLaunchOverlay();
      onLaunch();
    });
  }

  private q(selector: string): HTMLElement {
    const el = this.root.querySelector(selector);
    if (!el) throw new Error(`Missing HUD element: ${selector}`);
    return el as HTMLElement;
  }

  public dismissLaunchOverlay(): void {
    this.launchOverlayEl.classList.add('hidden');
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  public setMouseMode(mode: MouseSteeringMode): void {
    this.mousePillEl.textContent = mode === 'direct' ? 'STEER: DIRECT' : 'STEER: VJOY';
    this.mousePillEl.className = mode === 'direct' ? 'pill active-cyan' : 'pill active-amber';
  }

  public toggleHelp(): void {
    this.helpVisible = !this.helpVisible;
    this.helpEl.style.display = this.helpVisible ? 'block' : 'none';
  }

  public togglePerf(): void {
    this.perfVisible = !this.perfVisible;
    this.perfEl.style.display = this.perfVisible ? 'block' : 'none';
  }

  public update(
    t: FlightTelemetry,
    targetBody: CelestialBodyData | null,
    worldOffset: THREE.Vector3,
    camera: THREE.PerspectiveCamera,
    perf: PerformanceMetrics,
    state: SpaceHudState
  ): void {
    this.systemTagEl.textContent = state.systemName;
    this.creditsEl.textContent = `${state.credits.toLocaleString()} CR`;
    this.hyperjumpFlashEl.style.opacity =
      state.hyperjumpProgress > 0 ? Math.sin(state.hyperjumpProgress * Math.PI).toFixed(2) : '0';

    const hdg = Math.round(t.headingDeg).toString().padStart(3, '0');
    const pitSign = t.pitchDeg >= 0 ? '+' : '';
    this.headingEl.textContent = `HDG ${hdg}°`;
    this.pitchEl.textContent = `PIT ${pitSign}${Math.round(t.pitchDeg)}°`;
    this.camBadgeEl.textContent =
      state.playerMode === 'station-docked'
        ? state.zoneName
        : t.cameraMode === 'cockpit'
          ? 'COCKPIT VIEW'
          : 'EXT CHASE';

    this.leftSubEl.textContent =
      state.hyperjumpProgress > 0
        ? 'HYPERJUMP'
        : t.supercruiseActive
          ? 'SUPERCRUISE'
          : state.playerMode === 'station-docked'
            ? 'DOCKED'
            : '6DOF IFCS';

    this.speedEl.textContent = Math.round(t.speed).toString();
    this.gForceEl.textContent = `${t.gForce.toFixed(1)} G`;

    const boostPct = Math.round(t.boostCharge);
    this.boostBarEl.style.width = `${boostPct}%`;
    this.boostPctEl.textContent = `${boostPct}%`;

    const fuelPct = Math.round(t.fuelPercent);
    this.fuelBarEl.style.width = `${fuelPct}%`;
    this.fuelPctEl.textContent = `${t.fuelPercent.toFixed(1)}%`;

    const hullPct = Math.round(t.hullIntegrity);
    this.hullBarEl.style.width = `${hullPct}%`;
    this.hullPctEl.textContent = `${hullPct}%`;

    this.coupledPillEl.textContent = t.coupledMode ? 'COUPLED' : 'DECOUPLED';
    this.coupledPillEl.className = t.coupledMode ? 'pill active-cyan' : 'pill active-amber';

    this.boostPillEl.textContent = t.supercruiseActive ? 'SUPERCRUISE' : 'BOOST';
    this.boostPillEl.className = t.supercruiseActive || t.boostActive ? 'pill active-amber' : 'pill';

    this.brakePillEl.textContent = 'BRAKE';
    this.brakePillEl.className = t.brakeActive ? 'pill active-red' : 'pill';

    this.audioPillEl.textContent = state.audioMuted ? 'AUDIO: MUTED' : 'AUDIO: ON';
    this.audioPillEl.className = state.audioMuted ? 'pill active-red' : 'pill active-cyan';

    this.reticleEl.style.display = state.playerMode === 'pilot' ? 'block' : 'none';
    const gx = t.mouseGimbalX * 56;
    const gy = t.mouseGimbalY * 56;
    this.gimbalEl.style.transform = `translate(${gx.toFixed(1)}px, ${gy.toFixed(1)}px) rotate(45deg)`;
    this.gimbalEl.style.opacity = Math.hypot(t.mouseGimbalX, t.mouseGimbalY) > 0.03 ? '1' : '0.35';
    this.horizonEl.style.transform = `rotate(${(-t.rollDeg).toFixed(1)}deg)`;

    if (state.interactionHint) {
      this.interactPromptEl.style.display = 'block';
      this.interactPromptEl.textContent = state.interactionHint;
      this.interactPromptEl.className = 'hud-interact-prompt subtle';
    } else {
      this.interactPromptEl.style.display = 'none';
    }

    if (state.toastMessage) {
      this.toastEl.style.display = 'block';
      this.toastEl.textContent = state.toastMessage;
    } else {
      this.toastEl.style.display = 'none';
    }

    const p = t.planetary;
    if (p.inSOI) {
      this.planetStripEl.style.display = 'flex';
      this.planetAltEl.textContent = `${Math.round(p.altitudeAGL)} m`;
      const vsiSign = p.verticalSpeed >= 0 ? '+' : '';
      this.planetVsiEl.textContent = `${vsiSign}${p.verticalSpeed.toFixed(1)} m/s`;
      this.planetGravEl.textContent = `${p.gravityG.toFixed(2)} G`;
      this.planetAtmoEl.textContent = `${Math.round(p.atmoDensity * 100)}%`;
      this.planetStatusEl.textContent = `${p.planetName} • ${p.landingStatus}`;
      this.planetStatusEl.className =
        p.landingStatus === 'SKIMMING ATMO' ? 'planet-status-badge warn' : 'planet-status-badge clear';
    } else {
      this.planetStripEl.style.display = 'none';
    }

    if (targetBody) {
      const shipWorld = new THREE.Vector3(t.worldPosition.x, t.worldPosition.y, t.worldPosition.z);
      const surfaceDist = Math.max(0, shipWorld.distanceTo(targetBody.position) - targetBody.radius);
      const distStr =
        surfaceDist >= 1000
          ? `${(surfaceDist / 1000).toFixed(2)} km`
          : `${Math.round(surfaceDist)} m`;

      this.navNameEl.textContent = targetBody.name;
      this.navTypeEl.textContent = `${targetBody.type.replace('-', ' ').toUpperCase()} CLASS`;
      this.navDistEl.textContent = distStr;
      this.navGravEl.textContent = `${targetBody.gravityG.toFixed(2)} G`;
      this.navTempEl.textContent = `${targetBody.temperatureC >= 0 ? '+' : ''}${targetBody.temperatureC} °C`;
      this.navAtmoEl.textContent = targetBody.atmosphereLabel;
      this.navDescEl.textContent = targetBody.description;

      this.tmpProj.copy(targetBody.position).sub(worldOffset);
      this.tmpProj.project(camera);

      if (this.tmpProj.z < 1.0 && Math.abs(this.tmpProj.x) <= 0.96 && Math.abs(this.tmpProj.y) <= 0.94) {
        const sx = (this.tmpProj.x * 0.5 + 0.5) * window.innerWidth;
        const sy = (-this.tmpProj.y * 0.5 + 0.5) * window.innerHeight;
        this.targetBracketEl.style.display = 'block';
        this.targetBracketEl.style.left = `${sx.toFixed(1)}px`;
        this.targetBracketEl.style.top = `${sy.toFixed(1)}px`;
        this.targetBracketLabelEl.textContent = `${targetBody.name} • ${distStr}`;
      } else {
        this.targetBracketEl.style.display = 'none';
      }
    }

    if (this.perfVisible) {
      const fpsEl = this.perfEl.querySelector('#perf-fps');
      const drawEl = this.perfEl.querySelector('#perf-draw');
      const posEl = this.perfEl.querySelector('#perf-pos');
      if (fpsEl) fpsEl.textContent = `${perf.fps} FPS (${perf.frameTimeMs.toFixed(1)} ms)`;
      if (drawEl) drawEl.textContent = `DRAW: ${perf.drawCalls} | TRIS: ${(perf.triangles / 1000).toFixed(1)}k`;
      if (posEl) {
        posEl.textContent = `POS: ${Math.round(t.worldPosition.x)}, ${Math.round(t.worldPosition.y)}, ${Math.round(t.worldPosition.z)} m`;
      }
    }
  }
}
