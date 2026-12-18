# PROJECT ASTRA — System Architecture

> **Status:** Phase 0 (Discovery & Architecture Lock)
> **Genre:** Realistic 3D Space Exploration Simulator (First-Person + Spaceship Simulation)
> **Visual Direction:** Realistic Sci-Fi (Hard-Surface PBR, Physically-Based Lighting & Atmosphere)

---

## 1. Architectural Principles

1. **Strict Module Separation:** No monolithic scripts, God-Blueprints, or single-file managers. Every domain owns its state, update tick, events, and interfaces.
2. **Engine-Portable Core Design:** Gameplay math, flight physics parameters, planetary definitions, resource tables, and state machines are structured cleanly so they map directly to either:
   - **Target Spec (UE5):** C++ `UActorComponent` / `USubsystem` modules + Blueprint thin wrappers, OR
   - **Hardware-Viable Engine (Godot 4 / Three.js + Rapier3D):** Modular component/ECS classes with JSON/TypeScript/GDScript data schemas (pending user decision in `TECHNICAL_DECISIONS.md`).
3. **Origin Shifting / Double-Precision Coordinates:** Space spans millions of kilometers while cockpits require millimeter precision. Rendering uses **camera-relative / floating-origin coordinates** (`int64` / `double` world positions converted to `float32` render offsets relative to player/ship) to prevent floating-point jitter near planets.
4. **Hardware-First Performance Scaling:** Designed around deterministic frame budgets, LOD tiers, texture streaming/atlasing, and draw-call batching suitable for the developer's actual machine (Ryzen 5 3500U, Radeon Vega 8 iGPU, 8 GB RAM) while remaining scalable to higher-end GPUs.

---

## 2. High-Level System Diagram

```mermaid
flowchart TD
    Core["Core (GameLoop, StateMachine, FloatingOrigin, SaveLoad, EventBus)"]

    subgraph ShipDomain["Spaceship Domain"]
        Ship["Spaceship (Hull, Power, Fuel, Mass, Hardpoints)"]
        Flight["Flight Mechanics (6DOF Thrusters, IFCS/Coupled Mode, Damping)"]
        Cockpit["Cockpit (Interactive Panels, MFDs, Radar, Camera Rig)"]
    end

    subgraph CharDomain["Character Domain"]
        Char["Astronaut Character (FPS Controller, Zero-G, Local Gravity)"]
        Suit["Spacesuit (O2, Battery, Temp, Integrity, Jetpack)"]
    end

    subgraph WorldDomain["Universe & Planet Domain"]
        Planet["Planet System (Orbital Params, Gravity Field, Biomes)"]
        Terrain["Terrain (LOD Quadtree/Chunk Heightmap, Collision, Scatter)"]
        Atmo["Atmosphere (Rayleigh/Mie Shader, Drag, Weather, Entry FX)"]
        Station["Space Stations (Docking Ports, Interior, Services)"]
    end

    subgraph LoopDomain["Gameplay & Progression"]
        Explore["Exploration (Scanner, POIs, Discovery Database)"]
        Res["Resources & Inventory (Mining, Cargo, Upgrades)"]
    end

    subgraph PresDomain["Presentation & Engine Services"]
        UI["UI / HUD (Cockpit Diegetic + Suit Visor + Menus)"]
        Audio["Audio (Vacuum-Aware Spatial SFX, Engine/Thruster Synth)"]
        VFX["VFX (Thruster Plumes, Re-entry Plasma, Dust, Starfield)"]
        Physics["Physics (Rigid Body 6DOF, Local Gravity, Surface Collision)"]
    end

    Core --> ShipDomain
    Core --> CharDomain
    Core --> WorldDomain
    Core --> LoopDomain
    Core --> PresDomain

    Ship --> Flight
    Ship --> Cockpit
    Flight --> Physics
    Char --> Suit
    Char --> Physics
    Planet --> Terrain
    Planet --> Atmo
    Explore --> Res
    Cockpit --> UI
    Suit --> UI
```

---

## 3. Modular Subsystem Responsibilities

| Module | Directory | Responsibility | Owned State |
| --- | --- | --- | --- |
| **Core** | `src/core/` | Bootstrap, GameState (`Menu`, `SpaceFlight`, `ShipInterior`, `PlanetSurface`, `Spacewalk`, `Station`), Floating Origin Manager, Event Bus, Config, Save/Load | Global clock, floating origin offset (`Vector3d`), active control context |
| **Spaceship** | `src/spaceship/` | Ship entity assembly, hull integrity, power plant, fuel tank, landing gear state, airlock state, hardpoints & upgrade modifiers | Mass, fuel, power allocation, gear deployed, airlock pressurized |
| **Flight Mechanics** | `src/flight/` | 6DOF rigid-body forces, main engine thrust, RCS thrusters, Coupled (IFCS damping) vs Decoupled (Newtonian) mode, boost, space brake, atmospheric drag, gravity pull | Linear/angular velocity, throttle target, flight mode, G-force |
| **Cockpit** | `src/cockpit/` | Pilot seat entry/exit, diegetic MFD screens (speed, attitude, radar, fuel, engine temp, O2, external landing cam), cockpit camera look & head-bob | Active MFD pages, camera mode (`Cockpit`, `Chase`, `LandingCam`) |
| **Character** | `src/character/` | First-person astronaut controller, walking/sprinting/jumping/crouching, magnetic boots / local ship-interior gravity, zero-G 6DOF EVA controller | Stance, grounded state, local gravity vector, active interaction target |
| **Spacesuit** | `src/spacesuit/` | Life support simulation: O2 reserve & burn rate, battery, thermal regulation, suit integrity, jetpack fuel & thrust, low-O2 hypoxia effects | O2 %, battery %, external/internal temp, integrity %, jetpack fuel |
| **Planet** | `src/planet/` | Celestial body registry (star, planets, moons, rings, asteroid belts), gravitational sphere of influence (SOI), biome parameters, day/night orbit | Radius, surface gravity, atmosphere height, seed, SOI radius |
| **Terrain** | `src/terrain/` | Multi-LOD planetary terrain (orbital sphere -> mid-altitude displacement -> surface heightmap + normal detail + collision meshes + rock/flora scatter) | Active terrain chunks, collision height sampler, POI anchors |
| **Atmosphere** | `src/atmosphere/` | Physically-based atmospheric scattering (Rayleigh/Mie), altitude density curve, aerodynamic drag, re-entry heating VFX, dust/snow weather | Density at altitude, scattering uniforms, wind/storm intensity |
| **Exploration** | `src/exploration/` | Active/passive scanner (ping, spectral signature, distance), POI registry (geology, ruins, wrecks, flora), exploration database & logbook | Discovered IDs, active scan target, scan progress |
| **Resources & Inventory** | `src/resources/`, `src/inventory/` | Mineral definitions, harvesting yields, personal suit inventory, ship cargo hold, trading & ship upgrade definitions | Item stacks, cargo mass, credits, installed upgrade tiers |
| **Space Stations** | `src/stations/` | Orbital station geometry, docking alignment & clamp logic, walkable hangar/concourse, repair/refuel/trade/upgrade terminals | Docking state, station inventory, mission offers |
| **UI** | `src/ui/` | Main menu, settings/graphics profiler, cockpit HUD overlay, suit visor HUD, scanner readout, inventory, star map, exploration database | Active screen/modal, HUD telemetry bindings |
| **Audio** | `src/audio/` | Vacuum-aware acoustic model (cockpit/suit internal conduction vs attenuated external vacuum), procedural engine hum/thruster hiss, breathing, ambience | Active audio buses, pressure/atmosphere filter factor |
| **VFX** | `src/vfx/` | Starfield & skybox, sun corona/lens flare, planetary rings, thruster plumes, RCS puffs, atmospheric re-entry glow, landing dust | Active particle emitters, shader parameters |
| **Physics** | `src/physics/` | Physics engine wrapper (Chaos in UE5 / Jolt in Godot / Rapier3D in Web), rigid body sync, raycasts (landing gear, ground, scanner), collision layers | World physics step, collision groups |

---

## 4. Coordinate Space & Precision Strategy

To support both **space-scale travel** and **centimeter-scale cockpit/interior gameplay** without floating-point breakdown:

1. **Logical Universe Coordinates:** Stored in 64-bit double precision (`meters`).
2. **Floating Origin Rebasing:** Whenever the player/ship moves more than `5,000 m` from the current rendering origin, the origin shifts to the player's position and all scene anchors rebase seamlessly in a single frame.
3. **Dual-Scale Rendering (Phase 1 -> Phase 3):**
   - **Far-Space Layer:** Sun, distant planets, starfield, nebula rendered with deep frustum / scaled depth or logarithmic depth buffer so planets show realistic scale and zero Z-fighting.
   - **Local Physics Layer:** Spaceship, asteroids, space stations, and active planet surface chunks live at true `1 unit = 1 meter` scale inside the physics world.
4. **Ship Interior Reference Frame (Phase 2):**
   - When walking inside the ship, the astronaut moves in **ship-local space** (or synced moving platform space) so zero physics jitter occurs even while the ship orbits or drifts in space.

---

## 5. Control Context State Machine

Input bindings switch cleanly by active context via a central Input Context Manager:

```mermaid
stateDiagram-v2
    [*] --> MainMenu
    MainMenu --> ShipPilot : Launch / Continue
    ShipPilot --> ShipInterior : Exit Pilot Seat
    ShipInterior --> ShipPilot : Enter Pilot Seat
    ShipInterior --> PlanetEVA : Exit Airlock (Landed)
    ShipInterior --> SpacewalkEVA : Exit Airlock (In Space)
    PlanetEVA --> ShipInterior : Enter Airlock
    SpacewalkEVA --> ShipInterior : Enter Airlock
    ShipPilot --> StationDocked : Complete Docking
    StationDocked --> ShipInterior : Unstrap / Walk to Airlock
    ShipInterior --> StationInterior : Exit to Hangar
    StationInterior --> ShipInterior : Board Ship
```

---

## 6. Folder Structure Blueprint

```text
ProjectAstra/
├── README.md
├── docs/
│   ├── PROJECT_ARCHITECTURE.md
│   ├── DEVELOPMENT_ROADMAP.md
│   ├── TECHNICAL_DECISIONS.md
│   ├── TASK_TRACKER.md
│   ├── ASSET_PIPELINE.md
│   ├── GAMEPLAY_SYSTEMS.md
│   └── KNOWN_ISSUES.md
├── assets/
│   ├── blender/          # Source .blend files (ships, astronaut, props, stations)
│   ├── exports/          # Engine-ready .fbx / .glb exports
│   ├── textures/         # PBR texture sets (Albedo, Normal, ORM/Roughness/Metallic)
│   └── audio/            # SFX & ambience source assets
├── src/                  # Engine source code (modular by subsystem)
│   ├── core/
│   ├── spaceship/
│   ├── flight/
│   ├── cockpit/
│   ├── character/
│   ├── spacesuit/
│   ├── planet/
│   ├── terrain/
│   ├── atmosphere/
│   ├── exploration/
│   ├── resources/
│   ├── inventory/
│   ├── stations/
│   ├── ui/
│   ├── audio/
│   ├── vfx/
│   └── physics/
├── tools/
│   ├── blender_scripts/  # Automated Blender Python (.py) modeling & export scripts
│   └── pipelines/        # Asset validation, texture compression, build scripts
└── qa/
    ├── test_plans/       # Phase acceptance checklists & QA test logs
    └── benchmarks/       # FPS, draw-call, and memory benchmark snapshots
```
