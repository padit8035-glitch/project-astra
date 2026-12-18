# PROJECT ASTRA — Technical Decisions & Environment Audit

> **Audit Date:** 2026-12-17
> **Auditor:** Technical Director (Phase 0 Discovery)

---

## 1. Verified Hardware Audit

Measured directly on the development workstation via Windows CIM/WMI:

| Component | Verified Specification | Game Dev Impact |
| --- | --- | --- |
| **System** | Axioo HYPE 5 AMD X3 (Windows 11 Pro 64-bit, Build 26300) | Ultrabook / thin-and-light laptop thermal envelope |
| **CPU** | AMD Ryzen 5 3500U (4 Cores / 8 Threads, 2.1 GHz base, Zen+) | Capable for scripting, Web/Godot dev, lightweight Blender; slow for UE5 C++ shader/engine compilation |
| **GPU** | Integrated AMD Radeon Vega 8 Graphics (`256 MB` dedicated VRAM + shared system RAM, Driver `31.0.14070.0`) | Supports DX12/Vulkan/WebGL2; **cannot run UE5 Lumen/Nanite hardware raytracing or high-VRAM pipelines** |
| **RAM** | **8 GB physical (`7.7 GB` usable; `0.75 GB` free at audit time)** | **Hard bottleneck** for heavy editors (UE5 Editor typically consumes 10–20 GB RAM alone) |
| **Display** | 1920 × 1080 | Target playable resolution: 1280×720 / 1920×1080 with dynamic scaling |
| **Storage (`C:`)** | 237.29 GB SSD total / **84.05 GB free** | Insufficient headroom for UE5 (~50–65 GB install + 20–40 GB DDC/Shader Cache/Build artifacts) |

---

## 2. Verified Software & Toolchain Audit

| Tool | Required by V3 Spec | Status on Workstation | Notes |
| --- | --- | --- | --- |
| **Unreal Engine 5** | Primary Engine | **NOT INSTALLED** | No `UnrealEditor.exe`, no Epic Games Launcher found |
| **Blender** | Primary 3D Tool | **NOT INSTALLED** | Not in Program Files, AppData, PATH, or Uninstall registry |
| **Visual Studio C++** | Required for UE5 C++ | **INCOMPLETE / BROKEN** | `Visual Studio Build Tools 2026 (18.4.1)` exists with `state: 5`, `isComplete: 0`, `properties_canceled: 1`; `cl.exe` missing; UE5 requires VS 2022 + C++ Game Dev workload + Windows SDK |
| **Git** | Version Control | **INSTALLED (not in PATH)** | `C:\Program Files\Git\bin\git.exe` (`git 2.56.1.windows.2`) |
| **Node.js / npm** | Web / Tooling | **INSTALLED & READY** | Node `v24.14.0`, npm `11.9.0` |
| **Python** | Automation / Blender CLI | **INSTALLED & READY** | Python `3.14.3` and `3.13.12` |
| **Package Managers** | Software Installation | **INSTALLED & READY** | `winget`, `choco`, `scoop` |
| **Browser** | Testing / WebGL | **INSTALLED & READY** | Microsoft Edge (`msedge.exe`, Chromium/WebGL2) |

---

## 3. Critical Feasibility Evaluation

### A. Unreal Engine 5 Evaluation — **BLOCKED ON CURRENT HARDWARE**
1. **Not Installed:** Neither Epic Games Launcher nor UE5 is present.
2. **Hardware Mismatch:**
   - Epic Games' practical baseline for UE5 with **Nanite + Lumen** is **16–32 GB RAM**, a **dedicated DX12 GPU with 6–8+ GB VRAM**, and **100+ GB free SSD space**.
   - On **7.7 GB usable RAM (0.75 GB currently free)**, **256 MB VRAM Vega 8 iGPU**, and **84 GB free disk**:
     - Installing UE5 + VS 2022 C++ toolchain (~65–80 GB combined) would exhaust the `C:` drive before even compiling shaders or building a project.
     - Opening UE5 Editor with Lumen/Nanite enabled will almost certainly crash with Out-Of-Memory (OOM) or DXGI Device Removed errors, and even UE5 Mobile/Forward mode would swap heavily to SSD and be unusable for iterative testing.
3. **Automation Constraint:** Without a working UE5 installation + MSVC C++ compiler, we cannot compile UE5 C++ modules, bake lighting/assets, run Play-In-Editor (PIE), or verify gameplay—violating the core rule *"Jangan mengklaim fitur selesai tanpa pengujian"* and *"Tugas utamamu adalah membangun game yang benar-benar bisa dimainkan."*

### B. Blender Evaluation — **FEASIBLE (NEEDS INSTALLATION)**
- Blender 4.x requires only ~1 GB disk space and runs cleanly on Ryzen 5 3500U + Vega 8 + 8 GB RAM (using Workbench/EEVEE and headless CLI mode).
- More importantly, Blender supports **headless Python scripting** (`blender --background --python script.py`), allowing our team to build, UV-unwrap, rig, animate, and export realistic hard-surface spaceship, cockpit, astronaut, and station `.glb`/`.fbx` assets automatically with full precision!
- **Action Needed:** Install Blender (e.g., via `winget install BlenderFoundation.Blender` or official installer) once user approves.

---

## 4. Engine Decision Gate (Requires User Approval)

Per Master Instruction Section 4:
> *"Jangan mengganti Unreal Engine dengan teknologi lain tanpa alasan teknis yang jelas dan persetujuan pengguna."*

Therefore, **no engine switch has been made without approval**. Below are the three concrete technical paths for the user to choose from before Phase 1 coding begins:

### Option A (Recommended for This Laptop): **Three.js (WebGL2) + TypeScript + Vite + Rapier3D Physics + Blender (GLB Pipeline)**
- **Why it fits this hardware:** Runs at smooth 45–60 FPS on Ryzen 5 3500U + Vega 8 + 8 GB RAM using `< 500 MB` RAM and `< 200 MB` disk space. Node.js v24 is already installed and ready right now.
- **Can it achieve Realistic Sci-Fi + Full PROJECT ASTRA Vision?** **Yes:**
  - PBR metallic/roughness/normal/emissive materials with custom GLSL shaders (Rayleigh/Mie planetary atmosphere, volumetric sun corona, procedural starfield/nebula, planetary rings, terrain heightmap/splat shaders).
  - Real 6DOF rigid-body physics via **Rapier3D (WASM)** (inertia, momentum, angular damping, local gravity, surface collision, landing gear raycasts).
  - Blender `.glb` pipeline for detailed multi-part spaceships, interactive 3D cockpits (live Canvas/WebGL MFD screens), walkable interiors, rigged/animated 3D astronaut, and space stations.
  - Full automated verification: TypeScript typechecks, physics unit tests, headless/live browser gameplay verification in real time.
- **Trade-off:** Web/Desktop (can also wrap as a native Windows `.exe` via Electron/Tauri later); uses custom shaders & LODs instead of UE5 Nanite/Lumen.

### Option B (Lightweight Native Desktop Engine): **Godot 4.x (Forward+/Compatibility Vulkan/GL3) + Blender (GLTF/GLB Pipeline)**
- **Why it fits this hardware:** ~150 MB download, runs well on 8 GB RAM + Vega 8 iGPU, true native Windows desktop engine with built-in 3D editor, PBR renderer, Jolt/Godot 3D physics, and native `.glb` import from Blender.
- **Trade-off:** Requires installing Godot 4 (~150 MB) + Blender (~1 GB). Live GUI visual debugging inside the Godot editor is harder for CLI agents than browser-verified rendering, though `.tscn`/`.gd` files and headless runs work cleanly.

### Option C (Strict Unreal Engine 5 Only): **UE5 C++ Source + Blueprint Spec + Blender FBX**
- **Reality Check:** Only viable if you plan to install UE5 on a **different / upgraded machine** (16–32 GB RAM, dedicated 6–8 GB+ GPU, 150+ GB free SSD) or use a **cloud GPU workstation**.
- On this Axioo laptop, we cannot install, compile, run, or playtest UE5 safely without risking disk exhaustion and OOM crashes.

---

## 5. Decisions Log

| ID | Decision | Status | Owner |
| --- | --- | --- | --- |
| TD-001 | Game Engine Selection -> **Option A: Three.js (WebGL2) + TypeScript + Vite + Rapier3D Physics** | **APPROVED BY USER (2026-12-17)** | User + Tech Director |
| TD-002 | Install **Blender 4.x** via `winget` for automated realistic hard-surface `.glb` asset pipeline | **APPROVED BY USER (2026-12-17)** | User |
| TD-003 | Add Git to user PATH (or use full path `C:\Program Files\Git\bin\git.exe`) | Active workaround | Tech Director |
