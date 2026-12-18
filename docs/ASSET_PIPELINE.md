# PROJECT ASTRA — 3D Asset Pipeline & Master Asset Manifest

> **3D Authoring Tool:** Blender 4.x (Interactive + Headless Python `bpy` Automation)
> **Visual Standard:** Realistic Hard-Surface Sci-Fi (PBR Metallic-Roughness)

---

## 1. Universal Asset Standards (Blender -> Engine)

To ensure clean, zero-rework portability across UE5, Godot 4, or Three.js:

| Parameter | Standard |
| --- | --- |
| **Unit Scale** | `1 unit = 1 meter` (Metric, Scale `1.0`) |
| **Forward / Up Convention** | Blender exports via automated script with engine-appropriate axis transform (`+Y Up, -Z Forward` for GLTF/Three.js/Godot; `+Z Up, +X Forward` for UE5 FBX) |
| **Export Format** | **GLB (glTF 2.0 binary)** with Draco/meshopt optional compression (primary for Three.js & Godot) and **FBX** (for UE5) |
| **PBR Workflow** | Metallic-Roughness (`BaseColor`, `Normal` OpenGL/DirectX tagged, `ORM` packed texture: R=AO, G=Roughness, B=Metallic, plus `Emissive`) |
| **Texel Density** | Cockpit/Interior: `10.24 px/cm` (high closeup clarity); Ship Exterior: `2.56–5.12 px/cm`; Props: `5.12 px/cm` |
| **Texture Resolution Cap (Hardware-Safe)** | Hero assets (Ship/Astronaut): `2048×2048` max; Props/Terrain tiles: `1024×1024`; UI/MFD canvases: `512×512` |
| **Pivot Points** | Ship: Center of Mass `(0, 0, 0)`; Landing Gear / Doors / Turrets: exact hinge axis; Astronaut: feet center `(0, 0, 0)` |
| **Naming Convention** | `SM_<Category>_<Name>_<Variant>` (Static Mesh), `SK_<Name>` (Skeletal), `T_<Name>_<Map>` (Texture), `M_<Name>` (Material) |

---

## 2. Hardware-Calibrated Polygon & LOD Budgets

Calibrated for integrated Radeon Vega 8 (256 MB VRAM / 8 GB shared RAM) while preserving crisp realistic silhouettes:

| Asset Class | LOD0 (Hero / Closeup) | LOD1 (Mid) | LOD2 (Far) |
| --- | --- | --- | --- |
| **Player Spaceship Exterior** | 25,000 – 45,000 tris | 10,000 tris | 2,500 tris |
| **Cockpit & Walkable Interior** | 30,000 – 50,000 tris (culled when outside > 50m) | 12,000 tris | Culled |
| **Astronaut Character (Rigged)** | 18,000 – 28,000 tris | 8,000 tris | 2,500 tris |
| **Space Station Exterior** | 40,000 – 70,000 tris (modular instanced) | 15,000 tris | 4,000 tris |
| **Asteroids (Instanced Set of 6)** | 1,200 – 2,500 tris each | 400 tris | 120 tris |
| **Surface Rocks / Flora / Props** | 500 – 2,000 tris (GPU instanced) | 250 tris | 60 tris |

---

## 3. Automated Blender -> Engine Pipeline

```mermaid
flowchart LR
    Py["Blender Python Generator / Artist .blend"] --> Check["Geometry & UV Validation (Scale, Normals, Polycount)"]
    Check --> Bake["PBR Texture Bake / Procedural Material Pack (PNG/WebP)"]
    Bake --> Export["Export GLB / FBX + LOD0..LOD2"]
    Export --> Manifest["assets/exports/asset_manifest.json"]
    Manifest --> Engine["Runtime Asset Loader + Compression / Caching"]
```

---

## 4. Master 3D Asset Manifest (Phases 1 – 9)

### Phase 1: Space Prototype Assets
- [ ] `SM_Ship_Astra01_Exterior` — Original 18m light exploration vessel (angular stealth-industrial fuselage, nose sensor array, recessed armored cockpit frame with tinted glass canopy, twin gimballed main ion/fusion nacelles, 8 RCS thruster pods, ventral cargo bay, retractable 3-point landing gear housings, heat radiator fins, antenna masts, navigation strobes)
- [ ] `SM_Ship_Astra01_CockpitShell` — Detailed cockpit interior visible from pilot camera (pilot seat frame, HOTAS flight stick & throttle quadrant, overhead switch panel, 3 angled MFD console bezels, canopy struts, glare shield)
- [ ] `SM_Env_Asteroid_Set01..06` — 6 rocky/metallic irregular asteroid meshes with cratered normal maps
- [ ] `T_Planet_Terrestrial_*` — Height, albedo, roughness, cloud, and night-side/biome maps (or procedural GLSL multi-octave fBM generator)
- [ ] `T_Planet_Ice_*` — Cryo crust albedo, fracture normal, specular ice roughness, ring alpha/density LUT
- [ ] `T_Planet_Desert_*` — Dune height/normal, iron-oxide albedo, canyon stratification mask

### Phase 2: Spaceship Interior Assets
- [ ] `SM_Ship_Astra01_Interior_Corridor` — Pressurized bulkhead corridor, deck grating, cable conduits, overhead status light strips
- [ ] `SM_Ship_Astra01_Interior_Engineering` — Fusion core housing, cooling pipes, removable power-cell diagnostic panel
- [ ] `SM_Ship_Astra01_Interior_Storage` — Modular cargo mag-lock grid, spacesuit locker, tool rack
- [ ] `SM_Ship_Astra01_Airlock` — Animated inner/outer pressure doors, cycling status beacon, manual override lever

### Phase 3: Planetary Surface Assets
- [ ] `SM_Env_Rock_Basalt_01..05` — Instanced planetary boulders and outcrops
- [ ] `SM_Env_Debris_Beacon` — Handcrafted surface landing beacon / distress probe POI
- [ ] `SM_Ship_Astra01_LandingGear` — Rigged 3-leg hydraulic suspension struts + footpads

### Phase 4 & 5: Astronaut & Spacewalk Assets
- [ ] `SK_Char_Astronaut_EVA` — Full human-proportioned astronaut in realistic hard-shell/fabric spacesuit (gold-tinted/clear visor helmet, PLSS life-support backpack with thrusters, articulated gloves, magnetic boots, chest control unit)
- [ ] `SK_Char_Astronaut_FPSArms` — High-detail first-person arms/gloves + wrist telemetry display
- [ ] `ANIM_Astronaut_Set` — Idle, Walk, Run, Jump/Land, Crouch, Zero-G Float, Jetpack Thrust (6-way), Interact, Repair Tool Use, Pilot Sit
- [ ] `SM_Tool_Scanner` — Handheld geological/spectral scanner with live screen
- [ ] `SM_Tool_RepairWelder` — EVA hull repair plasma/arc tool

### Phase 6 & 7: Exploration & Multi-Planet Assets
- [ ] `SM_Res_MineralNodes_01..04` — Crystalline titanium, ice-core deuterium, silicate veins, exotic xenocrystal
- [ ] `SM_POI_AbandonedOutpost` — Modular derelict research hab, solar array, comms dish
- [ ] `SM_POI_MonolithStructure` — Mysterious alien geological/architectural structure
- [ ] `SM_Env_AlienFlora_01..05` — Non-Earth bioluminescent fungal/coral-like realistic xenobiology
- [ ] `SM_Env_IceSpire_01..04` — Glaciated ridges and ice-cave archways

### Phase 8: Space Station Assets
- [ ] `SM_Station_OrbitalHub_Ext` — Rotating habitation ring, central docking spire, solar radiator wings, external beacon lights
- [ ] `SM_Station_HangarBay` — Pressurized landing pad, blast doors, crane gantry, fuel umbilical
- [ ] `SM_Station_Concourse` — Trade terminal, ship upgrade kiosk, mission board, viewport overlooking planet
