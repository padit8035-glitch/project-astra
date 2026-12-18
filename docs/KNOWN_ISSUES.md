# PROJECT ASTRA — Known Issues & Environment Blockers

> **Last Updated:** 2026-12-17

---

## Active & Resolved Issues (Phase 1 Status)

### KI-001 [RESOLVED VIA TD-001]: Unreal Engine 5 Incompatible with Workstation Hardware
- **Resolution:** User approved **Option A (`Three.js WebGL2 + TypeScript + Vite + Rapier3D`)** on 2026-12-17. Verified playable at 38–58 FPS on Ryzen 5 3500U / Vega 8.

### KI-002 [RESOLVED]: Blender 4.2.9 LTS Installed & Headless GLB Pipeline Operational
- **Resolution:** Blender 4.2.9 LTS installed portably at `%LOCALAPPDATA%\Programs\Blender42`. Executed `tools/blender_scripts/build_astra01_vanguard.py` headlessly with exit code 0, producing `ASTRA01_Vanguard.blend/.glb` and `Asteroid_Set.blend/.glb` in `assets/` and `public/assets/models/`.

### KI-005 [RESOLVED]: `WrongDocumentError` on `requestPointerLock()` in Embedded Webviews
- **Resolution:** Added async Promise rejection handler in `src/core/InputManager.ts`. Verified **0 console errors** on re-test.

### KI-006 [RESOLVED]: Cockpit MFD Framing & Interior Lighting
- **Resolution:** Added cockpit instrument fill light, raised 3 live MFD screens, moved `SM_Cockpit_DashBase` forward behind the MFD plane so displays are unobstructed, and adjusted solar key angle to 3/4 terminator lighting.

---

## Non-Blocking Environment Issues

### KI-003 [LOW]: Git Installed But Missing From Default PowerShell PATH
- **Observed Facts:** `git` returns not found in PowerShell PATH, though `C:\Program Files\Git\bin\git.exe` (`2.56.1.windows.2`) is installed and functional.
- **Workaround:** Invoke `"C:\Program Files\Git\bin\git.exe"` directly or append `C:\Program Files\Git\bin` to user `PATH`.

### KI-004 [MEDIUM]: Low Free RAM Headroom (0.75 GB Free Out of 7.7 GB)
- **Observed Facts:** Windows 11 + background apps consume ~6.95 GB of the 7.7 GB usable RAM.
- **Mitigation:** All PROJECT ASTRA runtime builds must enforce strict texture memory budgets (≤ 2K hero maps, instanced meshes, aggressive culling/LODs) targeting `< 1.2 GB` game process RAM.
