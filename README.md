# PROJECT ASTRA — Realistic 3D Space Exploration Simulator

**Live Playable Demo:** **[https://padit8035-glitch.github.io/project-astra/](https://padit8035-glitch.github.io/project-astra/)** *(Play directly in any WebGL2 browser — no install needed)*

**PROJECT ASTRA** is an original, realistic sci-fi 3D deep-space exploration simulator built from the ground up with **Three.js (WebGL2)**, **TypeScript**, **Vite**, **Rapier3D WASM**, and **Blender 4.2**. Pilot the multi-role spacecraft `ASTRA-01 Vanguard` across 3 distinct star systems spanning `7.2–48.5 km` orbital shells — featuring 8 procedural GLSL planetary shaders, orbital revolutions, moving & tumbling asteroid belts, twin-tailed passing comets, a relativistic Black Hole, live 3D cockpit MFDs, and interstellar Hyperjump.

---

## Key Features

- **3 Complete Star Systems (`[B]` Interstellar Hyperjump):**
  - **Aurelia Solar System** (`Aurelia Prime` G2V star): Volcanic *Pyros*, oceanic *Aurelia II* + moon *Selen-1*, desert *Vespera*, ringed cryo *Kaelis* + moon *Nyx-4*, colossal ringed gas giant *Kronos Prime* + moons *Titan-V* & *Enceladus-2*, and *HELIOS-1 ORBITAL HUB*.
  - **Vulcanis Binary System** (`Vulcanis A` Orange Giant + `Vulcanis B` White Dwarf): Glowing magma *Cinder-9*, tropical super-world *Thalassa* + moon *Coralis*, ringed cobalt ice giant *Aetheris*, *Obsidia*, and *VANGUARD RELAY*.
  - **Cygnus-X Nebula** (`Cygnus Prime` O-Type Blue Supergiant): **Cygnus-X1 Singularity** Black Hole (event horizon, photon sphere Einstein ring, swirling relativistic plasma accretion disk, and polar radiation jets), exobiological *Xylos* + *Lumen*, ringed emerald gas giant *Hyperion* + volcanic moon *Io-X*, *Glacies*, and *ASTRAL OBSERVATORY*.
- **Photorealistic Procedural GLSL Space Shaders:**
  - 8 distinct procedural planet surfaces (Terrestrial ocean glint + snow caps, Cryo Ice fissures, Desert dunes, Cratered Moons, Banded Gas Giants with zonal turbulence & Great Storm, Ice Giants with methane cirrus streaks, self-illuminating night-visible Volcanic lava fissures, and Exotic Alien worlds).
  - Multi-band planetary rings with Cassini division gap and analytic planet shadow projection.
- **Dynamic Cosmic Environment:**
  - Real-time orbital mechanics for planets and moons, 5,200 spectral stars, multi-layered galactic nebulae, **240 moving & tumbling instanced asteroids** with collision response, **5 passing comets** per system with twin anti-sunward Ion & Dust tails, and shooting deep-space meteors.
- **6DOF Spaceflight & Live Cockpit Avionics:**
  - Coupled IFCS & Decoupled Newtonian flight (`[C]`), Boost (`[Shift]`), Supercruise (`[J]`, `4,500+ m/s`), Space Brake (`[X]`), Spin Stabilizer (`[R]`), Chase & Cockpit Camera (`[V]`) with 3 live canvas-rendered Multi-Function Displays (`Propulsion`, `50 km Tactical Radar`, `Life Support`), plus double-precision `FloatingOrigin` rebasing for zero jitter at multi-kilometer ranges.
- **Orbital Scanner, Missions & Station Upgrades:**
  - Expanding 3D Astronomical Scanner (`[Tab]`) to chart worlds, moons, comets, and the Black Hole for Credits & Cosmic Missions (`[I]`).
  - Orbital Station docking (`[G]` / `[K]`) for hull/fuel maintenance and **6 upgrade tracks** (`Engine`, `RCS Thrusters`, `Capacitor`, `Hull Plating`, `Deep-Space Scanner`, `Quantum Supercruise`).
- **Procedural Vacuum-Aware Web Audio & Graphics Settings:**
  - Real-time synthesized engine, turbine, RCS, cabin ambience, hyperjump, scanner, and orbital flyby audio (`[U]` mute) plus `[Esc]` Graphics Quality (`LOW / MEDIUM / HIGH`), Master Volume, Mouse Sensitivity, Invert-Y, and `localStorage` persistence.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **3D Rendering & Shaders** | Three.js `^0.172.0` (WebGL2, custom GLSL shaders, InstancedMesh, ACES Filmic, PMREM IBL) |
| **Physics** | `@dimforge/rapier3d-compat` `^0.14.0` (WASM rigid-body 6DOF dynamics) |
| **Language & Build** | TypeScript `^5.7.3` (`strict: true`), Vite `^6.0.11` (`manualChunks`) |
| **Audio** | Procedural Web Audio API multi-bus synthesizer (zero external audio dependencies) |
| **3D Assets Pipeline** | Blender 4.2.9 LTS automated Python exporters (`ASTRA01_Vanguard.glb`, `Asteroid_Set.glb`) |
| **Testing** | Vitest `^3.0.4` (`13` physics, universe, orbital mechanics & upgrade tests) |

---

## Getting Started

### Prerequisites
- **Node.js** `>= 20` (tested on Node v24)
- Modern WebGL2-capable browser

### Installation & Local Run
```bash
git clone https://github.com/padit8035-glitch/project-astra.git
cd project-astra
npm install
npm run dev
```
Open `http://127.0.0.1:5173` in your browser and click **INITIATE FLIGHT SYSTEMS**.

### Available Scripts
| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite local development server (`127.0.0.1:5173`) |
| `npm run build` | Type-check (`tsc --noEmit`) and build production bundle to `dist/` |
| `npm run preview` | Preview built production bundle locally (`127.0.0.1:4173`) |
| `npm run test` | Run Vitest unit and universe integration test suite |
| `npm run typecheck` | Run TypeScript strict compiler check |

---

## Flight Controls

| Key | Action |
| --- | --- |
| `W / S` | Forward / Reverse Thrust |
| `A / D` | Lateral Strafe Left / Right |
| `Space / Ctrl` | Vertical Thrusters Up / Down |
| `Q / E` | Roll Left / Right |
| `Mouse` / `Arrows` | Pitch & Yaw (`[M]` toggles Direct / VJoy mode) |
| `Shift` | Fusion Boost |
| `J` | Toggle Supercruise (`4,500+ m/s`) |
| `X` | Space Brake |
| `C` | Toggle Coupled (IFCS) / Decoupled (Newtonian) |
| `R` | Stabilize Spin |
| `V` | Switch Chase Camera / Cockpit Camera |
| `T` | Cycle Target (Planets, Moons, Comets, Black Hole, Station) |
| `Tab` | Pulse Orbital Astronomical Scanner |
| `B` | Open Galaxy Star Map & Hyperjump |
| `G` / `K` | Dock at Station (within 85 m) / Station Upgrade Bay |
| `I` | Open Galactic Atlas & Exploration Missions |
| `Esc` | Open Settings (`LOW / MEDIUM / HIGH`, Volume, Controls, Save) |
| `U` / `H` / `F3` | Mute Audio / Toggle Help / Performance Telemetry |

---

## Project Structure

```text
ProjectAstra/
├── assets/blender/          # Source .blend spacecraft & asteroid models
├── docs/                    # Architecture, roadmap, asset pipeline & technical logs
├── public/assets/models/    # Exported runtime .glb models
├── qa/                      # Automated Vitest physics & universe test suites
├── tools/blender_scripts/   # Headless Blender 4.2 GLB export script
└── src/
    ├── atmosphere/          # Orbital atmosphere & sky scattering
    ├── audio/               # Procedural Web Audio multi-bus synthesizer
    ├── cockpit/             # 3D canvas MFD propulsion, radar & vessel telemetry
    ├── core/                # GameEngine, InputManager, FloatingOrigin, types
    ├── exploration/         # Orbital Astronomical Scanner pulse & charting
    ├── flight/              # 6DOF IFCS & Supercruise flight controller
    ├── inventory/           # Discovery Atlas, Credits & Cosmic Missions
    ├── physics/             # Rapier3D WASM physics wrapper
    ├── planet/              # UniverseCatalog, StarSystem, CometSystem & GLSL shaders
    ├── resources/           # 6 ship/scanner/hyperdrive upgrade tracks
    ├── spaceship/           # ASTRA-01 GLB loader, thrusters & skim plasma
    ├── stations/            # Multi-system Orbital Stations & docking gantry
    ├── ui/                  # FlightHUD, OverlayModals & Glassmorphism CSS
    └── vfx/                 # CameraRig, SpaceDust, warp streaks & shooting meteors
```

---

## Documentation
- [PROJECT_ARCHITECTURE.md](docs/PROJECT_ARCHITECTURE.md)
- [GAMEPLAY_SYSTEMS.md](docs/GAMEPLAY_SYSTEMS.md)
- [TECHNICAL_DECISIONS.md](docs/TECHNICAL_DECISIONS.md)
- [ASSET_PIPELINE.md](docs/ASSET_PIPELINE.md)
- [TASK_TRACKER.md](docs/TASK_TRACKER.md)

## License
Distributed under the **MIT License**. See [LICENSE](LICENSE) for details.
