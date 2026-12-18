import type { InventorySystem } from '../inventory/InventorySystem';

export type UpgradeId =
  | 'engine'
  | 'thrusters'
  | 'fuel'
  | 'hull'
  | 'scanner'
  | 'hyperdrive';

export interface UpgradeTrackSpec {
  id: UpgradeId;
  name: string;
  description: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
}

export interface ComputedUpgradeMultipliers {
  mainThrustScale: number;
  rcsTorqueScale: number;
  boostCapacityScale: number;
  maxHullScale: number;
  scannerRange: number;
  supercruiseScale: number;
}

export const UPGRADE_CATALOG: UpgradeTrackSpec[] = [
  {
    id: 'engine',
    name: 'Fusion Main Thruster',
    description: '+18% main engine thrust & boost speed per level.',
    maxLevel: 3,
    baseCost: 450,
    costStep: 350,
  },
  {
    id: 'thrusters',
    name: 'RCS Attitude Jets',
    description: '+20% pitch, yaw & roll agility per level.',
    maxLevel: 3,
    baseCost: 380,
    costStep: 300,
  },
  {
    id: 'fuel',
    name: 'Cryo Capacitor Cell',
    description: '+25% boost reserve capacity & recharge speed per level.',
    maxLevel: 3,
    baseCost: 400,
    costStep: 300,
  },
  {
    id: 'hull',
    name: 'Titanium Hull Plating',
    description: '+25% asteroid & high-G structural resistance per level.',
    maxLevel: 3,
    baseCost: 420,
    costStep: 320,
  },
  {
    id: 'scanner',
    name: 'Deep-Space Sensor Array',
    description: '+800m orbital planet & comet scan radius per level.',
    maxLevel: 3,
    baseCost: 360,
    costStep: 280,
  },
  {
    id: 'hyperdrive',
    name: 'Quantum Supercruise Core',
    description: '+25% Supercruise velocity cap per level (up to 4,200 m/s).',
    maxLevel: 3,
    baseCost: 520,
    costStep: 420,
  },
];

export class UpgradeSystem {
  public readonly levels: Record<UpgradeId, number> = {
    engine: 0,
    thrusters: 0,
    fuel: 0,
    hull: 0,
    scanner: 0,
    hyperdrive: 0,
  };

  public getNextCost(id: UpgradeId): number | null {
    const spec = UPGRADE_CATALOG.find((u) => u.id === id);
    if (!spec) return null;
    const lvl = this.levels[id];
    if (lvl >= spec.maxLevel) return null;
    return spec.baseCost + lvl * spec.costStep;
  }

  public purchaseUpgrade(id: UpgradeId, inventory: InventorySystem): boolean {
    const cost = this.getNextCost(id);
    if (cost === null || inventory.credits < cost) return false;
    inventory.credits -= cost;
    this.levels[id] += 1;
    return true;
  }

  public computeMultipliers(): ComputedUpgradeMultipliers {
    return {
      mainThrustScale: 1 + this.levels.engine * 0.18,
      rcsTorqueScale: 1 + this.levels.thrusters * 0.2,
      boostCapacityScale: 1 + this.levels.fuel * 0.25,
      maxHullScale: 1 + this.levels.hull * 0.25,
      scannerRange: 2800 + this.levels.scanner * 800,
      supercruiseScale: 1 + this.levels.hyperdrive * 0.25,
    };
  }

  public serialize(): Record<UpgradeId, number> {
    return { ...this.levels };
  }

  public restore(saved: Partial<Record<UpgradeId, number>>): void {
    (Object.keys(this.levels) as UpgradeId[]).forEach((k) => {
      const val = saved[k];
      if (typeof val === 'number') {
        this.levels[k] = Math.max(0, Math.min(3, Math.floor(val)));
      }
    });
  }
}
