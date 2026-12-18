# PROJECT ASTRA — Development Roadmap & Phase 1 Acceptance Criteria

> **Philosophy:** Build incrementally. Every phase delivers a genuinely playable, tested vertical slice before moving to the next phase.

---

## Phase Overview

| Phase | Name | Primary Deliverable | Status |
| --- | --- | --- | --- |
| **Phase 0** | Project Discovery & Architecture | Hardware/software audit, modular architecture, 7 core docs, folder structure, asset manifest, spaceship spec, Phase 1 acceptance criteria | **COMPLETED (Awaiting Engine Approval Gate)** |
| **Phase 1** | Space Prototype | Playable star system (Sun, stars, nebula, 3+ distinct planets, rings, asteroid field) + detailed original spaceship + 6DOF flight physics + Chase & Cockpit cameras | **COMPLETED & VERIFIED** |
| **Phase 2** | Spaceship Interior & Audio | Walkable interior (cockpit archway, corridor/viewports, storage, EVA locker, engineering fusion core + live diagnostic console, animated airlock + exterior EVA boarding), pilot seat `[F]` enter/exit, multi-bus sci-fi audio | **COMPLETED & VERIFIED** |
| **Phase 3** | Planetary System & Landing | Explorable terrestrial planet (`Aurelia II`) with displaced terrain, Outpost Alpha landing pad, dynamic sky/atmosphere scattering, gravity, animated 3-point landing gear (`N`), surface touchdown & takeoff | **COMPLETED & VERIFIED** |
| **Phase 4** | First-Person Astronaut & Spacesuit | Rigged & animated 3D Astronaut (`Astronaut_EVA.glb`, 6 skeletal actions), spherical planet walking/sprinting/crouch/jump/jetpack, 1st/3rd person view (`V`), helmet flashlight (`L`), & full Spacesuit life support (`O2`, `Battery`, `Temp`, `Integrity`, hypoxia recall) | **COMPLETED & VERIFIED** |
| **Phase 5** | Spacewalk (EVA) | Airlock depressurization, zero-G 6DOF jetpack movement, exterior ship traversal, 36m visible safety tether, 3 exterior hull repair conduits (`[F]`) | **COMPLETED & VERIFIED** |
| **Phase 6** | Planet Exploration & Scanning | Active 3D pulse scanner (`[Tab]`), mineral harvesting (`[F]`), geological/relic/flora/monolith POIs, persistent Exploration Codex & Mission Tracker (`[I]`) | **COMPLETED & VERIFIED** |
| **Phase 7** | Multi-Planet Star System | 4 landable worlds (`Aurelia II` Terrestrial, `Kaelis` Ice + rings, `Vespera` Desert, `Xylos` Alien) with biome shaders, props, weather particles & Supercruise (`[J]`) | **COMPLETED & VERIFIED** |
| **Phase 8** | Space Stations & Ship Upgrades | `HELIOS-1 ORBITAL HUB` with docking (`[G]`), mineral exchange, repair/refuel bay, 7 Ship & Suit Upgrade tracks (`[K]`) | **COMPLETED & VERIFIED** |
| **Phase 9** | Polish, Audio & Optimization | Settings modal (`[Esc]`: `LOW/MEDIUM/HIGH` quality, volume, mouse sensitivity, invert-Y), `localStorage` Save/Load, Vite `manualChunks`, full Phase 1–9 QA | **COMPLETED & VERIFIED** |

---

## Detailed Phase 1 Specification: Space Prototype

### Scope
Build the playable foundation of the **Aurelia Star System** and the player's starter exploration vessel, **ASTRA-01 "Vanguard"** (light multi-role deep-space explorer, ~18m length).

### Features Included in Phase 1
1. **Deep Space Environment:**
   - High-contrast realistic starfield (multi-magnitude spectral stars + subtle Milky Way galactic band, no cartoonish neon colors).
   - Physically illuminated G-type star (**Aurelia Prime**) with directional sunlight, crisp shadows, corona/glare shader, and deep-space shadow contrast.
   - **3 Visually Distinct Planets** in orbit (viewed from space in Phase 1, landing in Phase 3/7):
     - **Aurelia II (Terrestrial):** Continental relief, cloud layer, blue Rayleigh atmosphere rim.
     - **Kaelis (Ice World):** High-albedo cryo crust, polar caps, thin pale-cyan atmosphere + **icy planetary ring system**.
     - **Vespera (Desert World):** Rust-ochre dunes, canyons, warm dusty atmosphere halo.
   - **1 Moon** orbiting Aurelia II + **local asteroid cluster** (with collision) for spatial speed reference and maneuvering practice.
2. **Detailed Original Spaceship (`ASTRA-01 Vanguard`):**
   - Multi-part realistic hard-surface 3D model (fuselage, angled canopy glass, twin main engine nacelles, dorsal/ventral/lateral RCS thruster quads, retractable landing gear pods, external navigation/strobe lights, PBR brushed titanium/carbon/ceramic hull materials).
   - **No primitive box/cube placeholder.**
3. **Responsive 6DOF Flight Control & Physics:**
   - Throttle (`W/S` or scroll/throttle keys), strafe/thrust, Pitch/Yaw (mouse or keys), Roll (`Q/E`), Boost (`Shift`), Space Brake (`X`), Flight Assist toggle (`C`: Coupled IFCS vs Decoupled Newtonian).
   - Real inertia, momentum, angular velocity, rotation damping, thruster plume scaling based on active thrust.
   - Collision detection with asteroids and planetary exclusion boundaries.
4. **Camera Systems:**
   - **Third-Person Chase Camera** (smooth velocity-lagged spring arm + optional free-orbit inspect).
   - **First-Person Cockpit Camera** (positioned inside detailed cockpit canopy looking over live dashboard instruments).
   - Instant toggle (`V`) between cameras.
5. **Minimalist Realistic Sci-Fi Flight HUD:**
   - Velocity vector (m/s), throttle %, coupled/decoupled indicator, boost/fuel gauge, artificial horizon/pitch ladder, target planet distance & name, FPS/frame-time telemetry toggle.

---

## Phase 1 Acceptance Criteria (Definition of Done)

Phase 1 is **NOT complete** until every criterion below is verified and documented:

| ID | Criterion | Verification Method | Target |
| --- | --- | --- | --- |
| **AC-1.1** | Game launches cleanly with zero fatal console/runtime errors | Automated launch + runtime log check | 0 fatal errors |
| **AC-1.2** | Deep space scene renders Sun, starfield, 3 distinct planets, planetary ring, moon, and asteroid cluster with realistic lighting & shadows | Visual inspection + screenshot verification | Pass |
| **AC-1.3** | Spaceship is a multi-part realistic sci-fi 3D vessel with PBR materials, emissive engines/nav lights, and visible thruster plumes | Close-up exterior & interior visual check | Pass (no box placeholder) |
| **AC-1.4** | Full 6DOF controls work: forward/reverse throttle, pitch, yaw, roll, strafe, boost, space brake, and Coupled/Decoupled toggle | Automated physics tests + live manual/simulated input test | All 9 inputs verified |
| **AC-1.5** | Flight physics exhibits real inertia, momentum conservation in decoupled mode, smooth angular damping in coupled mode, and asteroid collision response | Physics unit test + live flight verification | Pass |
| **AC-1.6** | Player can switch seamlessly between Third-Person Chase Camera and First-Person Cockpit Camera (`V`) | Input & visual verification | Pass |
| **AC-1.7** | Cockpit HUD displays real live telemetry (speed, throttle, mode, boost, nearest celestial body distance) bound directly to flight state | State-to-HUD binding verification | Live dynamic updates |
| **AC-1.8** | Stable performance on the target development laptop (Ryzen 5 3500U, Vega 8, 8 GB RAM) | Live FPS & memory measurement | ≥ 30 FPS (target 45–60 FPS) at 1280×720+, RAM < 1.5 GB |
| **AC-1.9** | Floating-origin / precision handling prevents mesh jitter when flying > 10 km from start | Long-distance flight test | Zero visible jitter |
