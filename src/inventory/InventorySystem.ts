import type { CelestialBodyType, StarSystemId } from '../core/types';

export interface DiscoveryEntry {
  id: string;
  systemId: StarSystemId;
  systemName: string;
  name: string;
  type: CelestialBodyType;
  gravityG: number;
  temperatureC: number;
  atmosphereLabel: string;
  description: string;
  discoveredAtIso: string;
}

export interface MissionState {
  id: string;
  title: string;
  objective: string;
  rewardCredits: number;
  completed: boolean;
}

export interface GalacticSaveData {
  credits: number;
  visitedSystems: StarSystemId[];
  discoveries: DiscoveryEntry[];
  missions: MissionState[];
}

/**
 * Galactic Exploration Progress, Credits, Star Atlas & Cosmic Mission Tracker.
 */
export class InventorySystem {
  public credits = 1500;
  public visitedSystems = new Set<StarSystemId>(['aurelia']);
  public discoveries: DiscoveryEntry[] = [];
  public missions: MissionState[] = [
    {
      id: 'scan-world',
      title: 'Planetary Flyby Survey',
      objective: 'Pulse your Orbital Scanner [Tab] near any planet or moon to chart it.',
      rewardCredits: 400,
      completed: false,
    },
    {
      id: 'scan-comet',
      title: 'Deep-Space Comet Intercept',
      objective: 'Track & scan a passing Comet [Tab] along its orbital tail trajectory.',
      rewardCredits: 600,
      completed: false,
    },
    {
      id: 'hyperjump-system',
      title: 'Interstellar Hyperjump',
      objective: 'Open the Galaxy Star Map [B] and Hyperjump to Vulcanis or Cygnus-X.',
      rewardCredits: 550,
      completed: false,
    },
    {
      id: 'discover-singularity',
      title: 'Event Horizon Survey',
      objective: 'Hyperjump to Cygnus-X Nebula and scan the Cygnus-X1 Black Hole [Tab].',
      rewardCredits: 1200,
      completed: false,
    },
  ];

  public recordSystemVisit(systemId: StarSystemId): void {
    const isNew = !this.visitedSystems.has(systemId);
    this.visitedSystems.add(systemId);
    if (isNew && systemId !== 'aurelia') {
      this.completeMission('hyperjump-system');
    }
  }

  public recordDiscovery(entry: Omit<DiscoveryEntry, 'discoveredAtIso'>): { isNew: boolean; rewardCredits: number } {
    if (this.discoveries.some((d) => d.id === entry.id)) {
      return { isNew: false, rewardCredits: 0 };
    }

    this.discoveries.push({
      ...entry,
      discoveredAtIso: new Date().toISOString(),
    });

    const rewardCredits =
      entry.type === 'black-hole'
        ? 750
        : entry.type === 'comet'
          ? 400
          : 250;
    this.credits += rewardCredits;

    if (entry.type === 'comet') {
      this.completeMission('scan-comet');
    } else if (entry.type === 'black-hole') {
      this.completeMission('discover-singularity');
    } else if (entry.type !== 'station') {
      this.completeMission('scan-world');
    }

    return { isNew: true, rewardCredits };
  }

  public completeMission(id: string): MissionState | null {
    const m = this.missions.find((x) => x.id === id);
    if (!m || m.completed) return null;
    m.completed = true;
    this.credits += m.rewardCredits;
    return m;
  }

  public serialize(): GalacticSaveData {
    return {
      credits: this.credits,
      visitedSystems: Array.from(this.visitedSystems),
      discoveries: [...this.discoveries],
      missions: this.missions.map((m) => ({ ...m })),
    };
  }

  public restore(data: Partial<GalacticSaveData>): void {
    if (typeof data.credits === 'number') this.credits = Math.max(0, data.credits);
    if (Array.isArray(data.visitedSystems)) {
      this.visitedSystems = new Set(data.visitedSystems);
      if (this.visitedSystems.size === 0) this.visitedSystems.add('aurelia');
    }
    if (Array.isArray(data.discoveries)) {
      this.discoveries = data.discoveries;
    }
    if (Array.isArray(data.missions)) {
      for (const savedM of data.missions) {
        const local = this.missions.find((m) => m.id === savedM.id);
        if (local) local.completed = Boolean(savedM.completed);
      }
    }
  }
}
