import type { CelestialBodyType, StarSystemId } from '../core/types';

export interface SystemBodyBlueprint {
  id: string;
  name: string;
  type: CelestialBodyType;
  description: string;
  radius: number;
  orbitRadius: number;
  orbitAngleRad: number;
  orbitSpeed: number; // rad/s around star or parent planet
  orbitTiltRad: number;
  parentBodyId?: string;
  atmosphereRadius?: number;
  atmosphereColor?: number;
  hasClouds?: boolean;
  cloudTint?: number;
  hasRings?: boolean;
  ringColor?: number;
  ringInnerScale?: number;
  ringOuterScale?: number;
  primaryColor?: number;
  secondaryColor?: number;
  gravityG: number;
  temperatureC: number;
  atmosphereLabel: string;
  rotationSpeed: number;
}

export interface StarSpec {
  name: string;
  radius: number;
  position: [number, number, number];
  coreColor: number;
  midColor: number;
  edgeColor: number;
  lightColor: number;
  lightIntensity: number;
  coronaScale: number;
}

export interface StarSystemBlueprint {
  id: StarSystemId;
  name: string;
  sectorLabel: string;
  starClassLabel: string;
  description: string;
  primaryStar: StarSpec;
  secondaryStar?: StarSpec;
  nebulaColors: [number, number, number];
  station: {
    id: string;
    name: string;
    position: [number, number, number];
  };
  asteroidBelt: {
    count: number;
    innerRadius: number;
    outerRadius: number;
    bandCenter: [number, number, number];
  };
  bodies: SystemBodyBlueprint[];
}

export const STAR_SYSTEM_CATALOG: Record<StarSystemId, StarSystemBlueprint> = {
  aurelia: {
    id: 'aurelia',
    name: 'AURELIA SOLAR SYSTEM',
    sectorLabel: 'SECTOR 01 // SOL-ANALOGUE CORE',
    starClassLabel: 'G2V YELLOW DWARF + 5 PLANETS + 4 MOONS',
    description:
      'Rich terrestrial cradle featuring volcanic Pyros, desert Vespera, oceanic Aurelia II, ringed ice world Kaelis, and colossal ringed gas giant Kronos Prime.',
    primaryStar: {
      name: 'Aurelia Prime',
      radius: 4200,
      position: [72000, 22000, 44000],
      coreColor: 0xfff7df,
      midColor: 0xffb857,
      edgeColor: 0xf25c14,
      lightColor: 0xfff5e4,
      lightIntensity: 2.9,
      coronaScale: 24000,
    },
    nebulaColors: [0x1c3d75, 0x3b2259, 0x165e70],
    station: {
      id: 'helios-1',
      name: 'HELIOS-1 ORBITAL HUB',
      position: [1200, 320, -2800],
    },
    asteroidBelt: {
      count: 240,
      innerRadius: 1400,
      outerRadius: 18500,
      bandCenter: [0, 0, 0],
    },
    bodies: [
      {
        id: 'pyros',
        name: 'PYROS',
        type: 'volcanic',
        description:
          'Tidally heated inner world torn by global basalt fractures and self-glowing magma rivers.',
        radius: 640,
        orbitRadius: 7200,
        orbitAngleRad: -2.45,
        orbitSpeed: 0.0006,
        orbitTiltRad: 0.09,
        atmosphereRadius: 710,
        atmosphereColor: 0xff5e24,
        gravityG: 0.88,
        temperatureC: 840,
        atmosphereLabel: '0.32 ATM (SO2/CO)',
        rotationSpeed: 0.008,
      },
      {
        id: 'aurelia-ii',
        name: 'AURELIA II',
        type: 'terrestrial',
        description:
          'Temperate biosphere planet with deep liquid water oceans, snowy peaks, and oxygen-nitrogen atmosphere.',
        radius: 1050,
        orbitRadius: 11500,
        orbitAngleRad: -1.58,
        orbitSpeed: 0.00038,
        orbitTiltRad: -0.04,
        atmosphereRadius: 1220,
        atmosphereColor: 0x4ca2ff,
        hasClouds: true,
        cloudTint: 0xf4f8ff,
        primaryColor: 0x3f8c54,
        gravityG: 1.02,
        temperatureC: 16,
        atmosphereLabel: '1.04 ATM (N2/O2)',
        rotationSpeed: 0.0042,
      },
      {
        id: 'selen-1',
        name: 'SELEN-1',
        type: 'moon',
        parentBodyId: 'aurelia-ii',
        description:
          'Cratered silicate moon orbiting Aurelia II with dark ancient basalt maria.',
        radius: 260,
        orbitRadius: 2900,
        orbitAngleRad: 0.45,
        orbitSpeed: 0.008,
        orbitTiltRad: 0.14,
        primaryColor: 0x73706c,
        secondaryColor: 0x363638,
        gravityG: 0.18,
        temperatureC: -74,
        atmosphereLabel: 'VACUUM (0.00 ATM)',
        rotationSpeed: 0.005,
      },
      {
        id: 'vespera',
        name: 'VESPERA',
        type: 'desert',
        description:
          'Rust-ochre arid canyon world swept by dry dust haze and stratified mesa ridges.',
        radius: 880,
        orbitRadius: 19500,
        orbitAngleRad: -0.45,
        orbitSpeed: 0.00026,
        orbitTiltRad: 0.06,
        atmosphereRadius: 990,
        atmosphereColor: 0xe88b48,
        primaryColor: 0xa66338,
        secondaryColor: 0x733a20,
        gravityG: 0.84,
        temperatureC: 58,
        atmosphereLabel: '0.48 ATM (CO2/Ar)',
        rotationSpeed: 0.0055,
      },
      {
        id: 'kaelis',
        name: 'KAELIS',
        type: 'ice',
        description:
          'Cryogenic super-world encircled by a razor-sharp icy ring system and fractured glacier crust.',
        radius: 1200,
        orbitRadius: 31000,
        orbitAngleRad: 1.35,
        orbitSpeed: 0.00018,
        orbitTiltRad: 0.12,
        atmosphereRadius: 1340,
        atmosphereColor: 0x76d6ff,
        hasRings: true,
        ringColor: 0xb7dcf2,
        ringInnerScale: 1.35,
        ringOuterScale: 2.38,
        gravityG: 1.24,
        temperatureC: -138,
        atmosphereLabel: '0.62 ATM (N2/CH4)',
        rotationSpeed: 0.006,
      },
      {
        id: 'nyx-4',
        name: 'NYX-4',
        type: 'moon',
        parentBodyId: 'kaelis',
        description: 'Tidally locked cryo moon grazing the outer rim of Kaelis rings.',
        radius: 230,
        orbitRadius: 3900,
        orbitAngleRad: 2.1,
        orbitSpeed: 0.011,
        orbitTiltRad: -0.1,
        primaryColor: 0x8da9bf,
        secondaryColor: 0x3b4d5c,
        gravityG: 0.14,
        temperatureC: -165,
        atmosphereLabel: 'TRACE NITROGEN',
        rotationSpeed: 0.007,
      },
      {
        id: 'kronos-prime',
        name: 'KRONOS PRIME',
        type: 'gas-giant',
        description:
          'Colossal golden-amber ringed gas giant boasting violent zonal jet streams and an anticyclonic Great Storm.',
        radius: 2150,
        orbitRadius: 46000,
        orbitAngleRad: -2.85,
        orbitSpeed: 0.00012,
        orbitTiltRad: -0.08,
        atmosphereRadius: 2380,
        atmosphereColor: 0xf2b56b,
        hasRings: true,
        ringColor: 0xd9c29c,
        ringInnerScale: 1.32,
        ringOuterScale: 2.62,
        primaryColor: 0xd9b384,
        secondaryColor: 0x8f562e,
        gravityG: 2.48,
        temperatureC: -145,
        atmosphereLabel: 'H2 / He (GAS GIANT)',
        rotationSpeed: 0.011,
      },
      {
        id: 'titan-v',
        name: 'TITAN-V',
        type: 'desert',
        parentBodyId: 'kronos-prime',
        description: 'Haze-shrouded orange moon with liquid hydrocarbon lakes and dense nitrogen sky.',
        radius: 340,
        orbitRadius: 6800,
        orbitAngleRad: -0.5,
        orbitSpeed: 0.009,
        orbitTiltRad: 0.05,
        atmosphereRadius: 400,
        atmosphereColor: 0xf09b3a,
        primaryColor: 0xc2772b,
        secondaryColor: 0x6b3a16,
        gravityG: 0.22,
        temperatureC: -179,
        atmosphereLabel: '1.45 ATM (N2/CH4)',
        rotationSpeed: 0.004,
      },
      {
        id: 'enceladus-2',
        name: 'ENCELADUS-2',
        type: 'ice',
        parentBodyId: 'kronos-prime',
        description: 'Mirror-bright cryo moon feeding sparkling water-ice crystals into Kronos rings.',
        radius: 245,
        orbitRadius: 9200,
        orbitAngleRad: 2.3,
        orbitSpeed: 0.0065,
        orbitTiltRad: -0.07,
        gravityG: 0.12,
        temperatureC: -198,
        atmosphereLabel: 'CRYO PLUMES',
        rotationSpeed: 0.006,
      },
    ],
  },

  vulcanis: {
    id: 'vulcanis',
    name: 'VULCANIS BINARY SYSTEM',
    sectorLabel: 'SECTOR 04 // TWIN-STAR FURNACE',
    starClassLabel: 'BINARY K2III ORANGE GIANT + WHITE DWARF',
    description:
      'Volatile binary system bathed in crimson nebula dust, housing scorching magma worlds, a deep cobalt ice giant, and oceanic Thalassa.',
    primaryStar: {
      name: 'Vulcanis A',
      radius: 4900,
      position: [68000, 20000, 48000],
      coreColor: 0xffe4b8,
      midColor: 0xff6b26,
      edgeColor: 0xb81d0a,
      lightColor: 0xffd2b3,
      lightIntensity: 2.75,
      coronaScale: 27000,
    },
    secondaryStar: {
      name: 'Vulcanis B',
      radius: 1700,
      position: [54000, 16500, 40500],
      coreColor: 0xffffff,
      midColor: 0x99dcff,
      edgeColor: 0x388eff,
      lightColor: 0xcfeaff,
      lightIntensity: 0.9,
      coronaScale: 10500,
    },
    nebulaColors: [0x6e1f2d, 0x913b1c, 0x2c1b47],
    station: {
      id: 'vanguard-relay',
      name: 'VANGUARD RELAY',
      position: [-1100, 280, -2600],
    },
    asteroidBelt: {
      count: 240,
      innerRadius: 1600,
      outerRadius: 19500,
      bandCenter: [0, 0, 0],
    },
    bodies: [
      {
        id: 'cinder-9',
        name: 'CINDER-9',
        type: 'volcanic',
        description:
          'Super-heated exoplanet orbiting near the binary pair, glowing with incandescent lava oceans.',
        radius: 900,
        orbitRadius: 8200,
        orbitAngleRad: -1.25,
        orbitSpeed: 0.00055,
        orbitTiltRad: 0.07,
        atmosphereRadius: 1020,
        atmosphereColor: 0xff491c,
        gravityG: 1.15,
        temperatureC: 1180,
        atmosphereLabel: '0.85 ATM (SO2/S2)',
        rotationSpeed: 0.009,
      },
      {
        id: 'thalassa',
        name: 'THALASSA',
        type: 'terrestrial',
        description:
          'Archipelago ocean super-world heated into perpetual tropical cloud systems by binary sunlight.',
        radius: 1220,
        orbitRadius: 16500,
        orbitAngleRad: -2.35,
        orbitSpeed: 0.00032,
        orbitTiltRad: -0.05,
        atmosphereRadius: 1390,
        atmosphereColor: 0x4ae0d4,
        hasClouds: true,
        cloudTint: 0xfff1e6,
        primaryColor: 0x2ca389,
        gravityG: 1.38,
        temperatureC: 34,
        atmosphereLabel: '1.60 ATM (N2/O2/H2O)',
        rotationSpeed: 0.0045,
      },
      {
        id: 'coralis',
        name: 'CORALIS',
        type: 'moon',
        parentBodyId: 'thalassa',
        description: 'Warm silicate moon casting dramatic eclipses across Thalassa seas.',
        radius: 270,
        orbitRadius: 3100,
        orbitAngleRad: 1.1,
        orbitSpeed: 0.009,
        orbitTiltRad: 0.11,
        primaryColor: 0x8f7e72,
        secondaryColor: 0x40332b,
        gravityG: 0.21,
        temperatureC: 8,
        atmosphereLabel: 'TRACE',
        rotationSpeed: 0.005,
      },
      {
        id: 'aetheris',
        name: 'AETHERIS',
        type: 'ice-giant',
        description:
          'Sapphire-cobalt ice giant with high-altitude methane cirrus streaks and vertical ice rings.',
        radius: 1720,
        orbitRadius: 29500,
        orbitAngleRad: 0.65,
        orbitSpeed: 0.0002,
        orbitTiltRad: 0.15,
        atmosphereRadius: 1940,
        atmosphereColor: 0x389bff,
        hasRings: true,
        ringColor: 0x8cc9ff,
        ringInnerScale: 1.36,
        ringOuterScale: 2.25,
        primaryColor: 0x329eff,
        secondaryColor: 0x103c8c,
        gravityG: 1.72,
        temperatureC: -192,
        atmosphereLabel: 'CH4 / H2 / He',
        rotationSpeed: 0.013,
      },
      {
        id: 'obsidia',
        name: 'OBSIDIA',
        type: 'desert',
        description: 'Metallic dark-basalt dwarf world rich in iron asteroids and crimson dunes.',
        radius: 780,
        orbitRadius: 42000,
        orbitAngleRad: 2.35,
        orbitSpeed: 0.00014,
        orbitTiltRad: -0.09,
        atmosphereRadius: 870,
        atmosphereColor: 0xd96b43,
        primaryColor: 0x5c362e,
        secondaryColor: 0x291a1a,
        gravityG: 0.72,
        temperatureC: -42,
        atmosphereLabel: '0.18 ATM (CO2)',
        rotationSpeed: 0.006,
      },
    ],
  },

  cygnus: {
    id: 'cygnus',
    name: 'CYGNUS-X NEBULA',
    sectorLabel: 'SECTOR 09 // BLACK HOLE SINGULARITY',
    starClassLabel: 'O-TYPE BLUE SUPERGIANT + SINGULARITY',
    description:
      'Deep violet-emerald nebula frontier anchored by a blazing O-type blue star and the Cygnus-X1 gravitational Singularity with relativistic accretion disk.',
    primaryStar: {
      name: 'Cygnus Prime',
      radius: 4400,
      position: [74000, 26000, 46000],
      coreColor: 0xffffff,
      midColor: 0x73c9ff,
      edgeColor: 0x2664f2,
      lightColor: 0xdbf0ff,
      lightIntensity: 3.0,
      coronaScale: 26000,
    },
    nebulaColors: [0x2a185e, 0x0e5c6b, 0x6b1e78],
    station: {
      id: 'astral-observatory',
      name: 'ASTRAL OBSERVATORY',
      position: [1150, 300, -2600],
    },
    asteroidBelt: {
      count: 240,
      innerRadius: 1500,
      outerRadius: 20000,
      bandCenter: [0, 0, 0],
    },
    bodies: [
      {
        id: 'cygnus-x1',
        name: 'CYGNUS-X1 SINGULARITY',
        type: 'black-hole',
        description:
          'Supermassive Black Hole surrounded by a swirling relativistic plasma accretion disk and twin polar radiation jets.',
        radius: 1050,
        orbitRadius: 10500,
        orbitAngleRad: -1.62,
        orbitSpeed: 0.00022,
        orbitTiltRad: 0.14,
        atmosphereRadius: 1320,
        atmosphereColor: 0xff8c2b,
        gravityG: 4.5,
        temperatureC: 9800,
        atmosphereLabel: 'ACCRETION PLASMA',
        rotationSpeed: 0.02,
      },
      {
        id: 'xylos',
        name: 'XYLOS',
        type: 'alien',
        description:
          'Exobiological jewel planet boasting glowing teal oceans, violet crystalline highlands, and bioluminescent biospheres.',
        radius: 1120,
        orbitRadius: 21500,
        orbitAngleRad: -0.55,
        orbitSpeed: 0.00025,
        orbitTiltRad: -0.06,
        atmosphereRadius: 1290,
        atmosphereColor: 0x4ae8c2,
        hasClouds: true,
        cloudTint: 0xd9fff4,
        primaryColor: 0x2bbf98,
        secondaryColor: 0x165e73,
        gravityG: 0.78,
        temperatureC: 28,
        atmosphereLabel: '0.92 ATM (O2/Ar/Xe)',
        rotationSpeed: 0.005,
      },
      {
        id: 'lumen',
        name: 'LUMEN',
        type: 'ice',
        parentBodyId: 'xylos',
        description: 'Crystalline frost moon reflecting emerald-violet nebula light.',
        radius: 250,
        orbitRadius: 3100,
        orbitAngleRad: 0.9,
        orbitSpeed: 0.009,
        orbitTiltRad: 0.1,
        gravityG: 0.15,
        temperatureC: -155,
        atmosphereLabel: 'TRACE XENON',
        rotationSpeed: 0.006,
      },
      {
        id: 'hyperion',
        name: 'HYPERION',
        type: 'gas-giant',
        description:
          'Emerald-turquoise gas super-giant ringed by ionized silicate dust and accompanied by volcanic moon Io-X.',
        radius: 2050,
        orbitRadius: 35000,
        orbitAngleRad: -2.65,
        orbitSpeed: 0.00016,
        orbitTiltRad: 0.08,
        atmosphereRadius: 2290,
        atmosphereColor: 0x52f2c4,
        hasRings: true,
        ringColor: 0x8ae8d5,
        ringInnerScale: 1.32,
        ringOuterScale: 2.52,
        primaryColor: 0x62d9b8,
        secondaryColor: 0x245d63,
        gravityG: 2.35,
        temperatureC: -130,
        atmosphereLabel: 'H2 / He / CH4',
        rotationSpeed: 0.012,
      },
      {
        id: 'io-x',
        name: 'IO-X',
        type: 'volcanic',
        parentBodyId: 'hyperion',
        description: 'Violently tidally flexed moon of Hyperion blazing with sulfur magma plumes.',
        radius: 310,
        orbitRadius: 6400,
        orbitAngleRad: -0.7,
        orbitSpeed: 0.01,
        orbitTiltRad: -0.09,
        atmosphereRadius: 350,
        atmosphereColor: 0xff6229,
        gravityG: 0.24,
        temperatureC: 920,
        atmosphereLabel: 'SO2 VOLCANIC',
        rotationSpeed: 0.008,
      },
      {
        id: 'glacies',
        name: 'GLACIES',
        type: 'ice-giant',
        description: 'Distant deep-teal ice giant drifting along the outer Cygnus nebula rim.',
        radius: 1380,
        orbitRadius: 48500,
        orbitAngleRad: 1.55,
        orbitSpeed: 0.00011,
        orbitTiltRad: -0.05,
        atmosphereRadius: 1540,
        atmosphereColor: 0x7aa4ff,
        primaryColor: 0x5c85f2,
        secondaryColor: 0x26296b,
        gravityG: 1.48,
        temperatureC: -214,
        atmosphereLabel: 'N2 / CH4 / He',
        rotationSpeed: 0.009,
      },
    ],
  },
};

export const ALL_STAR_SYSTEM_IDS: StarSystemId[] = ['aurelia', 'vulcanis', 'cygnus'];
