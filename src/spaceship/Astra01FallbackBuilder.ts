import * as THREE from 'three';

/**
 * High-detail sculpted hard-surface ASTRA-01 Vanguard spacecraft builder.
 * Mirrors the exact dimensions, PBR material palette, cockpit canopy, interior,
 * and named MFD screens (MFD_Left, MFD_Center, MFD_Right) of tools/blender_scripts/build_astra01_vanguard.py.
 * Serves as an automatic runtime fallback whenever ASTRA01_Vanguard.glb has not yet been exported from Blender.
 */
export function buildAstra01ProceduralModel(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'ASTRA01_ProceduralHardSurface';

  const mats = {
    titaniumLight: new THREE.MeshStandardMaterial({
      color: 0xb8c2cc,
      metalness: 0.45,
      roughness: 0.36,
    }),
    titaniumMid: new THREE.MeshStandardMaterial({
      color: 0x5c6672,
      metalness: 0.68,
      roughness: 0.34,
    }),
    gunmetal: new THREE.MeshStandardMaterial({
      color: 0x252b33,
      metalness: 0.84,
      roughness: 0.30,
    }),
    carbon: new THREE.MeshStandardMaterial({
      color: 0x13171d,
      metalness: 0.20,
      roughness: 0.60,
    }),
    accentAmber: new THREE.MeshStandardMaterial({
      color: 0xd66a1c,
      metalness: 0.30,
      roughness: 0.40,
    }),
    copper: new THREE.MeshStandardMaterial({
      color: 0xa26032,
      metalness: 0.90,
      roughness: 0.28,
    }),
    canopyGlass: new THREE.MeshStandardMaterial({
      color: 0x1a3040,
      metalness: 0.14,
      roughness: 0.08,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    engineCore: new THREE.MeshStandardMaterial({
      color: 0x5bc6ff,
      emissive: 0x5bc6ff,
      emissiveIntensity: 3.5,
      roughness: 0.2,
    }),
    navRed: new THREE.MeshStandardMaterial({
      color: 0xff2218,
      emissive: 0xff2218,
      emissiveIntensity: 4.0,
    }),
    navGreen: new THREE.MeshStandardMaterial({
      color: 0x18ff55,
      emissive: 0x18ff55,
      emissiveIntensity: 4.0,
    }),
    navWhite: new THREE.MeshStandardMaterial({
      color: 0xf4faff,
      emissive: 0xf4faff,
      emissiveIntensity: 4.0,
    }),
    cockpitFabric: new THREE.MeshStandardMaterial({
      color: 0x1b1e23,
      metalness: 0.05,
      roughness: 0.85,
    }),
    cockpitAmber: new THREE.MeshStandardMaterial({
      color: 0xff9a28,
      emissive: 0xff9a28,
      emissiveIntensity: 2.2,
    }),
    mfdDefault: new THREE.MeshBasicMaterial({ color: 0x0a2e42 }),
  };

  // Helper: loft ordered 3D point rings (Three.js space: +X right, +Y up, -Z forward)
  function createLoftedMesh(
    name: string,
    rings: THREE.Vector3[][],
    mat: THREE.Material,
    capStart = true,
    capEnd = true
  ): THREE.Mesh {
    const positions: number[] = [];
    const nPts = rings[0].length;

    const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
      positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    };

    for (let i = 0; i < rings.length - 1; i++) {
      const r0 = rings[i];
      const r1 = rings[i + 1];
      for (let j = 0; j < nPts; j++) {
        const jn = (j + 1) % nPts;
        pushTri(r0[j], r1[jn], r0[jn]);
        pushTri(r0[j], r1[j], r1[jn]);
      }
    }

    const addCap = (ring: THREE.Vector3[], flip: boolean) => {
      const center = new THREE.Vector3();
      ring.forEach((v) => center.add(v));
      center.divideScalar(ring.length);
      for (let j = 0; j < ring.length; j++) {
        const jn = (j + 1) % ring.length;
        if (flip) pushTri(center, ring[jn], ring[j]);
        else pushTri(center, ring[j], ring[jn]);
      }
    };

    if (capStart) addCap(rings[0], false);
    if (capEnd) addCap(rings[rings.length - 1], true);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    root.add(mesh);
    return mesh;
  }

  // Octagonal aerospace hull cross-section at longitudinal Z (-Z is forward nose, +Z is aft)
  function octRing(
    z: number,
    rx: number,
    ryTop: number,
    ryBot: number,
    yOff = 0,
    xOff = 0,
    topFlat = 0.55,
    botFlat = 0.62
  ): THREE.Vector3[] {
    return [
      new THREE.Vector3(xOff - rx * topFlat, yOff + ryTop, z),
      new THREE.Vector3(xOff + rx * topFlat, yOff + ryTop, z),
      new THREE.Vector3(xOff + rx, yOff + ryTop * 0.25, z),
      new THREE.Vector3(xOff + rx * 0.96, yOff - 0.12, z),
      new THREE.Vector3(xOff + rx * botFlat, yOff - ryBot, z),
      new THREE.Vector3(xOff - rx * botFlat, yOff - ryBot, z),
      new THREE.Vector3(xOff - rx * 0.96, yOff - 0.12, z),
      new THREE.Vector3(xOff - rx, yOff + ryTop * 0.25, z),
    ];
  }

  function addBox(
    name: string,
    size: [number, number, number],
    pos: [number, number, number],
    rot: [number, number, number],
    mat: THREE.Material
  ): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), mat);
    m.name = name;
    m.position.set(pos[0], pos[1], pos[2]);
    m.rotation.set(rot[0], rot[1], rot[2]);
    root.add(m);
    return m;
  }

  function addCyl(
    name: string,
    rTop: number,
    rBot: number,
    len: number,
    segs: number,
    pos: [number, number, number],
    rot: [number, number, number],
    mat: THREE.Material
  ): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, segs), mat);
    m.name = name;
    m.position.set(pos[0], pos[1], pos[2]);
    m.rotation.set(rot[0], rot[1], rot[2]);
    root.add(m);
    return m;
  }

  // 1. Main Sculpted Fuselage split cleanly at z = -1.95 so cockpit archway is 100% open
  createLoftedMesh(
    'SM_Fuselage_Main',
    [
      octRing(8.2, 1.75, 1.15, 0.90, 0.05),
      octRing(6.5, 2.25, 1.45, 1.08, 0.05),
      octRing(3.0, 2.55, 1.62, 1.18, 0.04),
      octRing(-0.6, 2.40, 1.56, 1.14, 0.02),
      octRing(-1.95, 2.22, 1.54, 1.10, 0.02),
    ],
    mats.titaniumLight,
    true,
    false
  );

  createLoftedMesh(
    'SM_Nose_Hull',
    [
      octRing(-1.95, 2.18, 0.24, 1.08, -0.16),
      octRing(-3.2, 1.82, 0.24, 0.96, -0.28),
      octRing(-6.2, 1.28, 0.42, 0.68, -0.36),
      octRing(-8.4, 0.68, 0.26, 0.36, -0.40),
      octRing(-9.2, 0.22, 0.12, 0.14, -0.42),
    ],
    mats.titaniumLight
  );

  // Carbon Nose Radome + Forward Sensor Optic
  createLoftedMesh(
    'SM_Nose_Radome',
    [octRing(-8.35, 0.70, 0.32, 0.40, -0.34), octRing(-9.45, 0.18, 0.10, 0.12, -0.39)],
    mats.carbon
  );
  addCyl('SM_Nose_SensorOptic', 0.16, 0.22, 0.35, 16, [0, -0.68, -8.65], [Math.PI / 2, 0, 0], mats.gunmetal);

  // Dorsal Spine & Docking Hatch
  createLoftedMesh(
    'SM_Dorsal_Spine',
    [
      octRing(7.6, 0.85, 0.42, 0.10, 1.45),
      octRing(3.2, 1.12, 0.50, 0.10, 1.62),
      octRing(-0.8, 1.15, 0.44, 0.10, 1.55),
      octRing(-2.0, 0.96, 0.22, 0.08, 1.32),
    ],
    mats.titaniumMid
  );
  addCyl('SM_Dorsal_DockingCollar', 0.82, 0.92, 0.24, 24, [0, 2.02, 1.8], [0, 0, 0], mats.gunmetal);
  addCyl('SM_Dorsal_DockingHatch', 0.68, 0.68, 0.28, 24, [0, 2.04, 1.8], [0, 0, 0], mats.accentAmber);

  // Side Armor Chines, Accent Stripes & Forward Avionics Pods
  for (const side of [-1, 1] as const) {
    const tag = side > 0 ? 'R' : 'L';
    addBox(`SM_Hull_ArmorChine_${tag}`, [0.34, 0.56, 7.2], [side * 2.48, 0.12, 1.6], [0, side * 0.06, 0], mats.titaniumMid);
    addBox(`SM_Hull_AccentStripe_${tag}`, [0.10, 0.16, 5.2], [side * 2.62, 0.30, 1.2], [0, side * 0.06, 0], mats.accentAmber);
    addBox(`SM_Forward_AvionicsPod_${tag}`, [0.58, 0.66, 3.2], [side * 1.72, -0.20, -3.8], [0, side * 0.19, 0], mats.gunmetal);
  }

  // 2. Cockpit Canopy Frame, Glass & Interactive Interior (pilot eye at [0, 1.02, -3.55])
  addBox('SM_Cockpit_Floor', [2.1, 0.16, 3.6], [0, 0.08, -3.8], [0, 0, 0], mats.gunmetal);
  addBox('SM_Cockpit_Bulkhead_L', [0.58, 1.62, 0.22], [-0.86, 0.85, -1.95], [0, 0, 0], mats.gunmetal);
  addBox('SM_Cockpit_Bulkhead_R', [0.58, 1.62, 0.22], [0.86, 0.85, -1.95], [0, 0, 0], mats.gunmetal);
  addBox('SM_Cockpit_Bulkhead_Top', [1.20, 0.26, 0.22], [0.0, 1.56, -1.95], [0, 0, 0], mats.gunmetal);
  addBox('SM_Canopy_TopSpine', [0.10, 0.08, 2.35], [0, 1.62, -3.30], [0.18, 0, 0], mats.titaniumMid);

  for (const side of [-1, 1] as const) {
    const tag = side > 0 ? 'R' : 'L';
    addBox(`SM_Cockpit_SideWall_${tag}`, [0.20, 0.68, 3.6], [side * 1.14, 0.44, -3.7], [0, 0, -side * 0.14], mats.carbon);
    addBox(`SM_Canopy_APillar_${tag}`, [0.09, 0.09, 1.72], [side * 0.84, 1.18, -4.82], [0.46, -side * 0.17, 0], mats.titaniumMid);
    addBox(`SM_Canopy_UpperRail_${tag}`, [0.10, 0.09, 2.55], [side * 0.96, 1.50, -3.10], [0.09, -side * 0.09, 0], mats.titaniumMid);
    addBox(`SM_Canopy_BPillar_${tag}`, [0.09, 0.88, 0.11], [side * 1.04, 1.06, -3.25], [-0.20, 0, side * 0.20], mats.titaniumMid);
  }

  // Faceted Tinted Canopy Glass
  createLoftedMesh(
    'SM_Canopy_Glass',
    [
      [
        new THREE.Vector3(-0.92, 1.56, -2.05),
        new THREE.Vector3(0.92, 1.56, -2.05),
        new THREE.Vector3(1.16, 0.76, -2.05),
        new THREE.Vector3(-1.16, 0.76, -2.05),
      ],
      [
        new THREE.Vector3(-0.80, 1.48, -4.15),
        new THREE.Vector3(0.80, 1.48, -4.15),
        new THREE.Vector3(1.06, 0.72, -4.15),
        new THREE.Vector3(-1.06, 0.72, -4.15),
      ],
      [
        new THREE.Vector3(-0.64, 0.82, -5.38),
        new THREE.Vector3(0.64, 0.82, -5.38),
        new THREE.Vector3(0.84, 0.44, -5.42),
        new THREE.Vector3(-0.84, 0.44, -5.42),
      ],
    ],
    mats.canopyGlass,
    false,
    true
  );

  // Dashboard, Glare Shield & Named Live MFD Planes (cleanly unobstructed from pilot eye)
  addBox('SM_Cockpit_DashBase', [1.72, 0.34, 0.54], [0, 0.41, -4.94], [-0.08, 0, 0], mats.gunmetal);
  addBox('SM_Cockpit_GlareShield', [1.42, 0.035, 0.22], [0, 0.86, -4.66], [0.06, 0, 0], mats.titaniumMid);
  addBox('SM_Cockpit_OverheadPanel', [0.72, 0.08, 0.48], [0, 1.54, -3.85], [0.28, 0, 0], mats.gunmetal);
  addBox('SM_Cockpit_OverheadGlow', [0.56, 0.02, 0.04], [0, 1.47, -4.04], [0, 0, 0], mats.cockpitAmber);

  const addMfd = (name: string, w: number, h: number, pos: [number, number, number], rot: [number, number, number]) => {
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.035, h + 0.035, 0.025), mats.titaniumMid);
    bezel.name = `SM_Bezel_${name}`;
    bezel.position.set(pos[0], pos[1], pos[2] - 0.016);
    bezel.rotation.set(rot[0], rot[1], rot[2]);
    root.add(bezel);

    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mats.mfdDefault);
    plane.name = name;
    plane.position.set(pos[0], pos[1], pos[2]);
    plane.rotation.set(rot[0], rot[1], rot[2]);
    root.add(plane);
  };
  // Positioned cleanly in front of DashBase so 100% of all 3 live displays remain visible
  addMfd('MFD_Center', 0.40, 0.24, [0.0, 0.70, -4.46], [-0.24, 0, 0]);
  addMfd('MFD_Left', 0.32, 0.22, [-0.38, 0.69, -4.39], [-0.24, 0.26, 0]);
  addMfd('MFD_Right', 0.32, 0.22, [0.38, 0.69, -4.39], [-0.24, -0.26, 0]);

  // Pilot Seat & HOTAS
  addBox('SM_PilotSeat_Base', [0.62, 0.14, 0.60], [0, 0.26, -3.60], [0, 0, 0], mats.cockpitFabric);
  addBox('SM_PilotSeat_Back', [0.58, 0.82, 0.14], [0, 0.68, -3.30], [0.20, 0, 0], mats.cockpitFabric);
  addBox('SM_PilotSeat_Headrest', [0.36, 0.24, 0.14], [0, 1.15, -3.22], [0.14, 0, 0], mats.gunmetal);
  addCyl('SM_HOTAS_Stick', 0.024, 0.03, 0.26, 12, [0.44, 0.42, -3.92], [-0.24, 0, 0], mats.carbon);
  addBox('SM_HOTAS_Throttle', [0.14, 0.14, 0.20], [-0.46, 0.36, -3.94], [0.18, 0, 0], mats.gunmetal);

  // 3. Swept Wings, Twin Fusion Engine Nacelles, Heat Collars, Nozzles & Nav Lights
  for (const side of [-1, 1] as const) {
    const tag = side > 0 ? 'R' : 'L';
    const wingRings = [
      [
        new THREE.Vector3(side * 2.20, 0.26, 6.2),
        new THREE.Vector3(side * 2.20, 0.22, 1.2),
        new THREE.Vector3(side * 2.20, -0.05, 0.4),
        new THREE.Vector3(side * 2.20, -0.32, 1.4),
        new THREE.Vector3(side * 2.20, -0.28, 6.2),
      ],
      [
        new THREE.Vector3(side * 4.45, 0.14, 7.2),
        new THREE.Vector3(side * 4.45, 0.12, 3.2),
        new THREE.Vector3(side * 4.45, -0.04, 2.5),
        new THREE.Vector3(side * 4.45, -0.22, 3.4),
        new THREE.Vector3(side * 4.45, -0.18, 7.2),
      ],
      [
        new THREE.Vector3(side * 5.65, 0.04, 7.8),
        new THREE.Vector3(side * 5.65, 0.04, 5.2),
        new THREE.Vector3(side * 5.65, -0.04, 4.6),
        new THREE.Vector3(side * 5.65, -0.12, 5.3),
        new THREE.Vector3(side * 5.65, -0.10, 7.8),
      ],
    ];
    createLoftedMesh(`SM_Wing_Main_${tag}`, side < 0 ? wingRings.map((r) => [...r].reverse()) : wingRings, mats.titaniumLight);

    addBox(`SM_Wingtip_Fin_${tag}`, [0.14, 1.25, 2.35], [side * 5.68, 0.35, 6.55], [-0.28, 0, side * 0.31], mats.titaniumMid);
    addBox(`SM_NavLight_${tag}`, [0.12, 0.12, 0.26], [side * 5.88, 0.88, 6.20], [0, 0, 0], side > 0 ? mats.navGreen : mats.navRed);

    const nx = side * 3.65;
    createLoftedMesh(
      `SM_Engine_Nacelle_${tag}`,
      [
        octRing(8.3, 0.96, 0.86, 0.86, 0.02, nx),
        octRing(6.2, 1.18, 1.02, 0.98, 0.04, nx),
        octRing(2.4, 1.12, 0.94, 0.92, 0.02, nx),
        octRing(0.8, 0.86, 0.72, 0.72, 0.00, nx),
      ],
      mats.titaniumMid
    );
    addCyl(`SM_Engine_Intake_${tag}`, 0.56, 0.68, 0.65, 20, [nx, 0.0, 0.68], [Math.PI / 2, 0, 0], mats.carbon);
    addCyl(`SM_Engine_HeatCollar_${tag}`, 1.16, 1.16, 0.36, 20, [nx, 0.03, 6.8], [Math.PI / 2, 0, 0], mats.copper);
    addCyl(`SM_Engine_Nozzle_${tag}`, 0.72, 0.92, 1.25, 24, [nx, 0.02, 8.85], [Math.PI / 2, 0, 0], mats.gunmetal);
    addCyl(`Engine_Core_${tag}`, 0.52, 0.68, 0.40, 20, [nx, 0.02, 9.28], [Math.PI / 2, 0, 0], mats.engineCore.clone());

    for (let k = 0; k < 3; k++) {
      addBox(`SM_RadiatorFin_${tag}_${k}`, [0.06, 0.42, 2.2], [side * (1.28 + k * 0.24), 1.48, 5.6], [0, 0, side * 0.2], mats.carbon);
    }
    addBox(`SM_LandingGearPod_${tag}`, [0.72, 0.46, 2.35], [nx, -1.06, 4.4], [0, 0, 0], mats.gunmetal);
  }

  // Ventral Nose Gear, Cargo Bay, Aux Thruster, Tail Strobe & 8 RCS Pods
  addBox('SM_LandingGearPod_Nose', [0.76, 0.36, 2.1], [0, -0.92, -5.2], [0, 0, 0], mats.gunmetal);
  addBox('SM_Ventral_CargoBayFrame', [2.6, 0.24, 4.4], [0, -1.16, 2.4], [0, 0, 0], mats.gunmetal);
  addCyl('SM_AuxEngine_Nozzle', 0.46, 0.58, 0.72, 20, [0, 0.15, 8.55], [Math.PI / 2, 0, 0], mats.gunmetal);
  addCyl('Engine_Core_Center', 0.34, 0.42, 0.25, 16, [0, 0.15, 8.82], [Math.PI / 2, 0, 0], mats.engineCore.clone());
  addBox('SM_NavLight_Tail', [0.14, 0.14, 0.12], [0, 1.92, 7.85], [0, 0, 0], mats.navWhite);

  const rcsCoords: [number, number, number][] = [
    [-1.42, 0.18, -5.45], [1.42, 0.18, -5.45],
    [-1.42, -0.58, -5.45], [1.42, -0.58, -5.45],
    [-3.65, 0.96, 2.10], [3.65, 0.96, 2.10],
    [-3.65, -0.92, 2.10], [3.65, -0.92, 2.10],
  ];
  rcsCoords.forEach((pos, idx) => {
    addBox(`SM_RCS_Pod_${idx}`, [0.28, 0.24, 0.42], pos, [0, 0, 0], mats.gunmetal);
  });

  addCyl('SM_Comms_Antenna', 0.012, 0.03, 1.35, 8, [-0.75, 2.25, -0.5], [0.31, 0, 0], mats.gunmetal);

  return root;
}
