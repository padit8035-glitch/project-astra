import type { GameSettings, GraphicsQuality, OverlayModalType, StarSystemId } from '../core/types';
import type { InventorySystem } from '../inventory/InventorySystem';
import { ALL_STAR_SYSTEM_IDS, STAR_SYSTEM_CATALOG } from '../planet/UniverseCatalog';
import { UPGRADE_CATALOG, type UpgradeId, type UpgradeSystem } from '../resources/UpgradeSystem';

export interface ModalActions {
  onClose: () => void;
  onHyperjump: (systemId: StarSystemId) => void;
  onRefuelAndRepair: () => void;
  onBuyUpgrade: (id: UpgradeId) => void;
  onUndock: () => void;
  onSettingsChanged: (next: GameSettings) => void;
  onManualSave: () => void;
  onResetSave: () => void;
}

/**
 * Interactive Overlay Modals:
 *  - [B] Galaxy Star Map (3 Star Systems + Interstellar Hyperjump)
 *  - [I] Galactic Atlas & Exploration Missions
 *  - [K] Orbital Station Repair, Refuel & 6 Ship Upgrades
 *  - [Esc] Graphics Quality, Audio, Controls & Save Settings
 */
export class OverlayModals {
  private readonly root: HTMLDivElement;
  private activeModal: OverlayModalType = 'none';
  private atlasTab: 'discoveries' | 'missions' = 'discoveries';

  constructor(
    container: HTMLElement,
    private readonly actions: ModalActions
  ) {
    this.root = document.createElement('div');
    this.root.className = 'astra-modal-backdrop';
    this.root.style.display = 'none';
    container.appendChild(this.root);
  }

  public getActiveModal(): OverlayModalType {
    return this.activeModal;
  }

  public setModal(
    modal: OverlayModalType,
    inventory: InventorySystem,
    upgrades: UpgradeSystem,
    settings: GameSettings,
    hullIntegrity: number,
    fuelPercent: number,
    activeSystemId: StarSystemId,
    stationName: string
  ): void {
    this.activeModal = modal;
    if (modal === 'none') {
      this.root.style.display = 'none';
      this.root.innerHTML = '';
      return;
    }

    this.root.style.display = 'flex';
    this.render(inventory, upgrades, settings, hullIntegrity, fuelPercent, activeSystemId, stationName);
  }

  public refresh(
    inventory: InventorySystem,
    upgrades: UpgradeSystem,
    settings: GameSettings,
    hullIntegrity: number,
    fuelPercent: number,
    activeSystemId: StarSystemId,
    stationName: string
  ): void {
    if (this.activeModal === 'none') return;
    this.render(inventory, upgrades, settings, hullIntegrity, fuelPercent, activeSystemId, stationName);
  }

  private render(
    inventory: InventorySystem,
    upgrades: UpgradeSystem,
    settings: GameSettings,
    hullIntegrity: number,
    fuelPercent: number,
    activeSystemId: StarSystemId,
    stationName: string
  ): void {
    if (this.activeModal === 'galaxy') {
      this.renderGalaxyModal(inventory, activeSystemId);
    } else if (this.activeModal === 'atlas') {
      this.renderAtlasModal(inventory);
    } else if (this.activeModal === 'station') {
      this.renderStationModal(inventory, upgrades, hullIntegrity, fuelPercent, stationName);
    } else if (this.activeModal === 'settings') {
      this.renderSettingsModal(settings);
    }
  }

  private renderGalaxyModal(inventory: InventorySystem, activeSystemId: StarSystemId): void {
    this.root.innerHTML = `
      <div class="astra-modal-panel wide" data-modal="galaxy">
        <div class="modal-header">
          <div>
            <div class="modal-kicker">ASTRA-01 QUANTUM NAVIGATION // INTERSTELLAR CHART</div>
            <h2>GALAXY STAR MAP — SELECT DESTINATION SYSTEM</h2>
          </div>
          <div class="modal-header-right">
            <span class="cr-gold-pill">${inventory.credits.toLocaleString()} CR</span>
            <button class="modal-close-btn" id="btn-close-modal">CLOSE [B]</button>
          </div>
        </div>
        <div class="modal-body">
          <div class="galaxy-grid">
            ${ALL_STAR_SYSTEM_IDS.map((sysId) => {
              const bp = STAR_SYSTEM_CATALOG[sysId];
              const isHere = sysId === activeSystemId;
              const visited = inventory.visitedSystems.has(sysId);
              const discoveredInSys = inventory.discoveries.filter((d) => d.systemId === sysId).length;
              return `
                <div class="galaxy-card ${isHere ? 'current' : ''}">
                  <div class="galaxy-top">
                    <span class="modal-kicker">${bp.sectorLabel}</span>
                    <span class="mc-badge ${isHere ? 'done' : ''}">${isHere ? 'CURRENT SYSTEM' : visited ? 'CHARTED' : 'UNCHARTED'}</span>
                  </div>
                  <h3>${bp.name}</h3>
                  <div class="galaxy-class">${bp.starClassLabel}</div>
                  <p class="mc-sub">${bp.description}</p>
                  <div class="mc-stat-row">
                    <span>STATION: <b>${bp.station.name}</b></span>
                    <span>CHARTED: <b>${discoveredInSys}/${bp.bodies.length}</b></span>
                  </div>
                  <button class="modal-primary-btn galaxy-jump-btn" data-jump="${sysId}" ${isHere ? 'disabled' : ''}>
                    ${isHere ? 'CURRENTLY IN SYSTEM' : `ENGAGE HYPERJUMP -> ${bp.name}`}
                  </button>
                </div>`;
            }).join('')}
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-close-modal')?.addEventListener('click', () => this.actions.onClose());
    this.root.querySelectorAll('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetSys = (btn as HTMLElement).dataset.jump as StarSystemId;
        if (targetSys) this.actions.onHyperjump(targetSys);
      });
    });
  }

  private renderAtlasModal(inventory: InventorySystem): void {
    const discoveriesHtml =
      inventory.discoveries.length === 0
        ? `<div class="modal-empty">No celestial bodies scanned yet. Fly near any planet, moon, comet, or black hole and press <b>[Tab]</b> to run your Orbital Scanner (+250–750 CR per discovery).</div>`
        : `<div class="modal-list">
            ${inventory.discoveries
              .map(
                (d) => `
              <div class="modal-list-item completed">
                <div>
                  <div class="mc-title">${d.name} <span class="mc-sub">• ${d.systemName}</span></div>
                  <div class="mc-sub">${d.description}</div>
                  <div class="mc-sub">GRAV: ${d.gravityG.toFixed(2)} G • TEMP: ${d.temperatureC}°C • ATMO: ${d.atmosphereLabel}</div>
                </div>
                <div class="mc-badge done">${d.type.toUpperCase()}</div>
              </div>`
              )
              .join('')}
          </div>`;

    const missionsHtml = `
      <div class="modal-list">
        ${inventory.missions
          .map(
            (m) => `
          <div class="modal-list-item ${m.completed ? 'completed' : ''}">
            <div>
              <div class="mc-title">${m.completed ? '✓ ' : '◎ '}${m.title}</div>
              <div class="mc-sub">${m.objective}</div>
            </div>
            <div class="mc-badge ${m.completed ? 'done' : ''}">
              ${m.completed ? 'COMPLETE' : `+${m.rewardCredits} CR`}
            </div>
          </div>`
          )
          .join('')}
      </div>
    `;

    this.root.innerHTML = `
      <div class="astra-modal-panel" data-modal="atlas">
        <div class="modal-header">
          <div>
            <div class="modal-kicker">ASTRA-01 ASTRONOMICAL DATABASE</div>
            <h2>GALACTIC ATLAS &amp; MISSIONS</h2>
          </div>
          <div class="modal-header-right">
            <span class="cr-gold-pill">${inventory.credits.toLocaleString()} CR</span>
            <button class="modal-close-btn" id="btn-close-modal">CLOSE [I]</button>
          </div>
        </div>
        <div class="modal-tabs">
          <button class="modal-tab ${this.atlasTab === 'discoveries' ? 'active' : ''}" data-tab="discoveries">CHARTED BODIES (${inventory.discoveries.length})</button>
          <button class="modal-tab ${this.atlasTab === 'missions' ? 'active' : ''}" data-tab="missions">MISSIONS (${inventory.missions.filter((m) => m.completed).length}/${inventory.missions.length})</button>
        </div>
        <div class="modal-body">
          ${this.atlasTab === 'discoveries' ? discoveriesHtml : missionsHtml}
        </div>
      </div>
    `;

    this.root.querySelector('#btn-close-modal')?.addEventListener('click', () => this.actions.onClose());
    this.root.querySelectorAll('.modal-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = (btn as HTMLElement).dataset.tab as 'discoveries' | 'missions';
        if (t) {
          this.atlasTab = t;
          this.renderAtlasModal(inventory);
        }
      });
    });
  }

  private renderStationModal(
    inventory: InventorySystem,
    upgrades: UpgradeSystem,
    hullIntegrity: number,
    fuelPercent: number,
    stationName: string
  ): void {
    this.root.innerHTML = `
      <div class="astra-modal-panel wide" data-modal="station">
        <div class="modal-header">
          <div>
            <div class="modal-kicker">${stationName} • ORBITAL DOCKING BAY</div>
            <h2>STATION MAINTENANCE &amp; SHIPYARD UPGRADES</h2>
          </div>
          <div class="modal-header-right">
            <span class="cr-gold-pill">${inventory.credits.toLocaleString()} CR</span>
            <button class="modal-primary-btn" id="btn-undock">UNDOCK SHIP [G]</button>
            <button class="modal-close-btn" id="btn-close-modal">CLOSE [K]</button>
          </div>
        </div>
        <div class="modal-body station-columns">
          <div class="station-col">
            <div class="col-heading">VESSEL SERVICE BAY</div>
            <div class="modal-card">
              <div class="mc-title">ASTRA-01 MAINTENANCE BAY</div>
              <div class="mc-stat-row">
                <span>HULL: <b>${Math.round(hullIntegrity)}%</b></span>
                <span>FUEL: <b>${Math.round(fuelPercent)}%</b></span>
              </div>
              <button class="modal-action-btn" id="btn-service-ship" ${hullIntegrity >= 99.5 && fuelPercent >= 99.5 ? 'disabled' : ''}>
                REPAIR &amp; REFUEL SHIP (50 CR)
              </button>
            </div>
            <div class="modal-card">
              <div class="mc-title">SURVEY DISCOVERY PAYOUT</div>
              <div class="mc-sub">Chart planets, moons (+250 CR), comets (+400 CR), and Cygnus-X1 Singularity (+750 CR) with <b>[Tab]</b> Orbital Scanner.</div>
              <div class="mc-stat-row">
                <span>SYSTEMS VISITED: <b>${inventory.visitedSystems.size}/3</b></span>
                <span>DISCOVERED: <b>${inventory.discoveries.length}</b></span>
              </div>
            </div>
          </div>

          <div class="station-col">
            <div class="col-heading">SHIP UPGRADES (6 SPACE SYSTEMS)</div>
            <div class="upgrades-scroll">
              ${UPGRADE_CATALOG.map((u) => {
                const lvl = upgrades.levels[u.id];
                const cost = upgrades.getNextCost(u.id);
                const canAfford = cost !== null && inventory.credits >= cost;
                const pips = Array.from({ length: u.maxLevel }, (_, i) =>
                  `<span class="u-pip ${i < lvl ? 'filled' : ''}"></span>`
                ).join('');
                return `
                  <div class="upgrade-row">
                    <div>
                      <div class="mc-title">${u.name} <span class="u-pips">${pips}</span></div>
                      <div class="mc-sub">${u.description}</div>
                    </div>
                    <button class="mini-buy-btn" data-upgrade="${u.id}" ${!canAfford ? 'disabled' : ''}>
                      ${cost === null ? 'MAXED' : `LV ${lvl + 1} (${cost} CR)`}
                    </button>
                  </div>`;
              }).join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-close-modal')?.addEventListener('click', () => this.actions.onClose());
    this.root.querySelector('#btn-undock')?.addEventListener('click', () => this.actions.onUndock());
    this.root.querySelector('#btn-service-ship')?.addEventListener('click', () => this.actions.onRefuelAndRepair());
    this.root.querySelectorAll('[data-upgrade]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.upgrade as UpgradeId;
        if (id) this.actions.onBuyUpgrade(id);
      });
    });
  }

  private renderSettingsModal(settings: GameSettings): void {
    const qualities: GraphicsQuality[] = ['low', 'medium', 'high'];

    this.root.innerHTML = `
      <div class="astra-modal-panel" data-modal="settings">
        <div class="modal-header">
          <div>
            <div class="modal-kicker">SYSTEM CONFIGURATION</div>
            <h2>GRAPHICS, AUDIO &amp; FLIGHT SETTINGS</h2>
          </div>
          <button class="modal-close-btn" id="btn-close-modal">RESUME [ESC]</button>
        </div>
        <div class="modal-body settings-grid">
          <div class="setting-row">
            <div>
              <div class="mc-title">GRAPHICS QUALITY PRESET</div>
              <div class="mc-sub">LOW maximizes Vega-8 FPS; HIGH renders crisp native pixel density.</div>
            </div>
            <div class="quality-pills">
              ${qualities
                .map(
                  (q) =>
                    `<button class="q-pill ${settings.quality === q ? 'active' : ''}" data-quality="${q}">${q.toUpperCase()}</button>`
                )
                .join('')}
            </div>
          </div>

          <div class="setting-row">
            <div>
              <div class="mc-title">MASTER VOLUME (<span id="val-vol">${Math.round(settings.masterVolume * 100)}%</span>)</div>
              <div class="mc-sub">Controls engines, cabin ambience, hyperjump, and alerts.</div>
            </div>
            <input type="range" id="rng-volume" min="0" max="100" value="${Math.round(settings.masterVolume * 100)}" />
          </div>

          <div class="setting-row">
            <div>
              <div class="mc-title">MOUSE SENSITIVITY (<span id="val-sens">${settings.mouseSensitivity.toFixed(2)}x</span>)</div>
              <div class="mc-sub">Adjusts flight gimbal steering responsiveness.</div>
            </div>
            <input type="range" id="rng-sens" min="40" max="200" value="${Math.round(settings.mouseSensitivity * 100)}" />
          </div>

          <div class="setting-row">
            <div>
              <div class="mc-title">INVERT PITCH AXIS</div>
              <div class="mc-sub">Toggle aircraft-style inverted Y pitch steering.</div>
            </div>
            <button class="q-pill ${settings.invertY ? 'active' : ''}" id="btn-invert-y">
              ${settings.invertY ? 'INVERTED' : 'STANDARD'}
            </button>
          </div>

          <div class="setting-actions">
            <button class="modal-primary-btn" id="btn-save-now">SAVE PROGRESS NOW</button>
            <button class="modal-danger-btn" id="btn-reset-save">RESET SAVE DATA</button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-close-modal')?.addEventListener('click', () => this.actions.onClose());
    this.root.querySelectorAll('[data-quality]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const quality = (btn as HTMLElement).dataset.quality as GraphicsQuality;
        if (quality) this.actions.onSettingsChanged({ ...settings, quality });
      });
    });

    const volInput = this.root.querySelector('#rng-volume') as HTMLInputElement | null;
    volInput?.addEventListener('input', () => {
      const nextVol = Number(volInput.value) / 100;
      const lbl = this.root.querySelector('#val-vol');
      if (lbl) lbl.textContent = `${Math.round(nextVol * 100)}%`;
      this.actions.onSettingsChanged({ ...settings, masterVolume: nextVol });
    });

    const sensInput = this.root.querySelector('#rng-sens') as HTMLInputElement | null;
    sensInput?.addEventListener('input', () => {
      const nextSens = Number(sensInput.value) / 100;
      const lbl = this.root.querySelector('#val-sens');
      if (lbl) lbl.textContent = `${nextSens.toFixed(2)}x`;
      this.actions.onSettingsChanged({ ...settings, mouseSensitivity: nextSens });
    });

    this.root.querySelector('#btn-invert-y')?.addEventListener('click', () => {
      this.actions.onSettingsChanged({ ...settings, invertY: !settings.invertY });
    });
    this.root.querySelector('#btn-save-now')?.addEventListener('click', () => this.actions.onManualSave());
    this.root.querySelector('#btn-reset-save')?.addEventListener('click', () => this.actions.onResetSave());
  }
}
