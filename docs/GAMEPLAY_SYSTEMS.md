# PROJECT ASTRA — Gameplay Systems Specification

> **Design Pillar:** Accessible Simulation — feels physically authentic like Star Citizen & Elite Dangerous, while remaining intuitive to fly and explore with mouse + keyboard.

---

## 1. Spaceship System (`ASTRA-01 Vanguard`)

### A. Vessel Specifications (Baseline Starter Ship)
- **Class:** Light Deep-Space Explorer (Single-Pilot, Walkable Interior)
- **Dimensions:** `18.5 m` length × `11.2 m` wingspan × `5.4 m` height
- **Dry Mass:** `28,000 kg` (dynamic with cargo load)
- **Main Engines:** Dual vector-assisted fusion thrusters (`Max Forward Accel: 45 m/s²`, `Boost: 85 m/s²`)
- **Retro / Braking Thrusters:** `32 m/s²`
- **Vertical / Lateral RCS:** `22 m/s²` (sufficient to hover & land safely up to `1.8G`)
- **Cruise Speed Cap (SCM / Space):**
  - Combat / Maneuvering Speed (Coupled): `280 m/s`
  - Boost / Afterburner: `650 m/s`
  - Supercruise / Quantum Transit (interplanetary, Phase 1–3): up to `25,000 m/s` (scaled to system distances)

### B. 6DOF Flight Physics Model
Every physics fixed-step (`Δt = 1/60 s`):

1. **Linear Dynamics:**
   $$\vec{F}_{\text{total}} = \vec{F}_{\text{main}} + \vec{F}_{\text{rcs}} + \vec{F}_{\text{gravity}} + \vec{F}_{\text{drag}}$$
   $$\vec{a} = \frac{\vec{F}_{\text{total}}}{m_{\text{dry}} + m_{\text{cargo}}}, \quad \vec{v}_{t+1} = \vec{v}_t + \vec{a}\,\Delta t$$
2. **Flight Assist Modes (IFCS):**
   - **COUPLED MODE (Default):** Flight computer automatically fires opposing RCS thrusters to damp lateral drift and smoothly match desired velocity along the nose vector. Feels crisp, predictable, and intuitive.
   - **DECOUPLED MODE (Toggle `C`):** Pure Newtonian momentum preservation. Rotating the ship does not change velocity vector; player fires thrusters directly to alter trajectory (ideal for orbital passes, strafing, and realistic zero-G feel).
   - **SPACE BRAKE (`X`):** Fires all opposing thrusters at maximum rated output to bring linear and angular velocity to zero.
3. **Rotational Dynamics:**
   - Pitch, Yaw, Roll apply torque $\vec{\tau}$ against moment of inertia tensor $I$.
   - Angular damping scales smoothly so nose settles cleanly without robotic snapping or uncontrollable spin.
4. **Gravity & Atmospheric Influence (Phase 3+):**
   - Gravitational acceleration follows inverse-square law inside a planet's Sphere of Influence (SOI):
     $$\vec{g}(r) = -g_0 \left(\frac{R_{\text{planet}}}{r}\right)^2 \hat{r}$$
   - Atmospheric drag scales with altitude density $\rho(h) = \rho_0 e^{-h/H}$:
     $$\vec{F}_{\text{drag}} = -\frac{1}{2} \rho(h) C_d A |\vec{v}| \vec{v}$$

### C. Control Mapping (Default Keyboard + Mouse)
| Action | Binding | Notes |
| --- | --- | --- |
| **Forward / Reverse Thrust** | `W` / `S` | Scales main/retro thrusters; Shift boosts |
| **Strafe Left / Right** | `A` / `D` | Lateral RCS thrusters |
| **Strafe Up / Down (VTOL)** | `Space` / `Ctrl` | Essential for planetary takeoff/landing |
| **Roll Left / Right** | `Q` / `E` | Longitudinal axis roll |
| **Pitch / Yaw** | `Mouse` (Virtual Joystick / Gimbal) + `Arrow Keys` | Configurable sensitivity & Y-invert |
| **Boost / Afterburner** | `Left Shift` | Consumes boost capacitor (recharges when idle) |
| **Space Brake** | `X` | Rapid zero-velocity counter-thrust |
| **Coupled / Decoupled Toggle** | `C` | Switches IFCS assist on/off |
| **Landing Gear Toggle** | `N` | Deploys/retracts landing struts & enables auto-level assist near surface |
| **Camera Toggle (Chase / Cockpit)** | `V` | Switches 3rd-person chase & 1st-person cockpit |
| **Enter / Exit Pilot Seat / Interact** | `F` | Context-sensitive interaction |
| **Scanner Ping / Mode** | `Tab` | Activates radar/resource scan |

### D. Interactive Cockpit Instruments (Live Gameplay-Bound)
- **Left MFD (Propulsion & Power):** Live thrust vector output, fuel %, boost capacitor, engine heat, hull integrity.
- **Center HUD / Radar:** 3D tactical sphere showing nearby planets, moons, asteroids, stations, velocity vector prograde/retrograde marker, artificial horizon (in gravity well).
- **Right MFD (Life Support & Nav):** Cabin pressure/O2, selected planet telemetry (distance, gravity, atmosphere, temperature), landing gear & external belly-camera feed during descent.

---

## 2. Planetary Approach, Descent & Landing (Phase 3)

1. **Orbital Detection:** Entering planet SOI activates altitude tape, vertical speed indicator (VSI), and gravity compensation indicators.
2. **Atmospheric Entry:** Crossing atmosphere ceiling triggers Rayleigh sky color shift, progressive wind audio, aerodynamic drag, and velocity-dependent plasma/heat glow if entering too steeply/fast.
3. **Landing Assist:** Below `150 m` AGL with Landing Gear (`N`) deployed, raycasts under all 3 gear pads check slope angle (`< 18°`) and clearance; HUD marks valid landing zone green.
4. **Touchdown & Persistence:** Soft touchdown (`VSI < 6 m/s`) locks magnetic/hydraulic gear dampers; hard impacts damage hull/gear. Engine idle mode allows pilot to unstrap and exit safely.

---

## 3. First-Person Astronaut & Spacesuit System (Phase 4 & 5)

### A. Surface Locomotion
- Adapts jump height, fall acceleration, and footsteps to local planet gravity (`0.16G` moon -> `1.3G` super-Earth).
- Actions: Walk, Sprint (increases O2 burn rate), Jump, Crouch, Interact (`F`), Jetpack boost (`Space` hold in air).

### B. Spacesuit Life Support
| Resource | Behavior | Failure Consequence |
| --- | --- | --- |
| **Oxygen (`O2`)** | Drains continuously outside pressurized interiors; faster when sprinting/EVA | `< 20%`: heavy breathing & visor warning; `0%`: progressive tunnel vision -> emergency suit blackout / respawn in ship medbay |
| **Suit Battery** | Powers flashlight, scanner, thermal regulation, and HUD | `0%`: thermal protection fails, flashlight/scanner offline |
| **Temperature** | Tracks ambient planet temp (Ice: `-120°C`, Desert: `+85°C`) vs suit thermal regulator | Extreme cold/heat drains battery faster; if unmitigated, damages suit integrity |
| **Suit Integrity** | Damaged by hard falls, extreme storms, or hazardous impacts | Low integrity causes O2 leak rate multiplier |
| **Jetpack Thruster Fuel** | Powers EVA 6DOF propulsion & surface jumps | Recharges slowly from ship umbilical / refuels inside ship airlock |

### C. Spacewalk (Zero-G EVA)
- Cycling airlock in space depressurizes chamber (audio muffles to internal suit conduction).
- 6DOF zero-G thruster controls (`W/A/S/D`, `Space/Ctrl`, `Q/E` roll, `X` inertial damp).
- Optional safety tether / ship-proximity vector marker so player never gets hopelessly lost in deep space.
- Exterior ship hull panels highlight damage nodes repairable with EVA Repair Welder.

---

## 4. Exploration, Resources, Stations & Upgrades (Phases 6 – 8)

- **Scanner System:** Active ping reveals geological anomalies, mineral deposits, derelict beacons, alien flora, and ruins within range. Scanning an object for 2.5 seconds logs its scientific entry into the **Exploration Database** and awards exploration credits/data.
- **Space Stations:** Orbital hubs with docking guidance corridor, clamping sequence, walkable hangar + concourse, resource trading, ship repair/refuel, mission board, and modular **Ship Upgrades** (Engine thrust, RCS agility, Fuel tank, Shield/Hull, Cargo bay, Long-range Scanner, Thermal/Life Support).
- **Vacuum-Aware Audio:** Inside pressurized cockpit/station/planet atmosphere = full acoustic spectrum. In hard vacuum = external sounds low-pass filtered & attenuated to simulate structural vibration / suit helmet conduction + clear internal suit breathing, radio clicks, and cockpit alerts.
