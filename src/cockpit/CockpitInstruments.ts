import * as THREE from 'three';
import type { CelestialBodyData, FlightTelemetry } from '../core/types';
import type { CockpitMfdMeshes } from '../spaceship/Spaceship';

/**
 * Renders live gameplay-bound Multi-Function Displays (MFDs) directly onto the
 * 3D cockpit console screen meshes inside ASTRA-01 Vanguard.
 * Throttled to ~15 Hz to keep CPU/GPU overhead negligible on integrated graphics.
 */
export class CockpitInstruments {
  private readonly leftCanvas = document.createElement('canvas');
  private readonly centerCanvas = document.createElement('canvas');
  private readonly rightCanvas = document.createElement('canvas');

  private readonly leftCtx: CanvasRenderingContext2D;
  private readonly centerCtx: CanvasRenderingContext2D;
  private readonly rightCtx: CanvasRenderingContext2D;

  private readonly leftTex: THREE.CanvasTexture;
  private readonly centerTex: THREE.CanvasTexture;
  private readonly rightTex: THREE.CanvasTexture;

  private accumulator = 0;
  private bound = false;

  constructor() {
    this.leftCanvas.width = 256;
    this.leftCanvas.height = 192;
    this.centerCanvas.width = 320;
    this.centerCanvas.height = 192;
    this.rightCanvas.width = 256;
    this.rightCanvas.height = 192;

    this.leftCtx = this.leftCanvas.getContext('2d')!;
    this.centerCtx = this.centerCanvas.getContext('2d')!;
    this.rightCtx = this.rightCanvas.getContext('2d')!;

    this.leftTex = new THREE.CanvasTexture(this.leftCanvas);
    this.centerTex = new THREE.CanvasTexture(this.centerCanvas);
    this.rightTex = new THREE.CanvasTexture(this.rightCanvas);

    for (const tex of [this.leftTex, this.centerTex, this.rightTex]) {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 2;
    }
  }

  public bindToMeshes(meshes: CockpitMfdMeshes): void {
    const apply = (mesh: THREE.Mesh | null, tex: THREE.CanvasTexture) => {
      if (!mesh) return;
      mesh.material = new THREE.MeshBasicMaterial({
        map: tex,
        toneMapped: false,
      });
    };

    apply(meshes.left, this.leftTex);
    apply(meshes.center, this.centerTex);
    apply(meshes.right, this.rightTex);
    this.bound = true;
  }

  public update(
    dt: number,
    telemetry: FlightTelemetry,
    bodies: CelestialBodyData[],
    targetBody: CelestialBodyData | null,
    shipPos: THREE.Vector3,
    shipQuat: THREE.Quaternion
  ): void {
    if (!this.bound) return;
    this.accumulator += dt;
    if (this.accumulator < 0.066) return; // 15 Hz refresh
    this.accumulator = 0;

    this.drawLeftPropulsion(telemetry);
    this.drawCenterRadar(telemetry, bodies, targetBody, shipPos, shipQuat);
    this.drawRightSystems(telemetry, targetBody, shipPos);

    this.leftTex.needsUpdate = true;
    this.centerTex.needsUpdate = true;
    this.rightTex.needsUpdate = true;
  }

  private drawFrame(ctx: CanvasRenderingContext2D, w: number, h: number, title: string): void {
    ctx.fillStyle = '#06111a';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(72, 198, 255, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    ctx.fillStyle = 'rgba(72, 198, 255, 0.14)';
    ctx.fillRect(6, 6, w - 12, 22);

    ctx.fillStyle = '#7ad8ff';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(title, 12, 21);
  }

  private drawBar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    pct: number,
    color: string
  ): void {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, Math.max(0, Math.min(1, pct)) * w, h);
  }

  private drawLeftPropulsion(t: FlightTelemetry): void {
    const ctx = this.leftCtx;
    const w = this.leftCanvas.width;
    const h = this.leftCanvas.height;
    this.drawFrame(ctx, w, h, 'PROPULSION // IFCS');

    ctx.font = '12px monospace';
    ctx.fillStyle = '#c8ecff';
    ctx.fillText(`SPD   ${t.speed.toFixed(1).padStart(6)} m/s`, 14, 48);
    ctx.fillText(`FWD   ${t.forwardSpeed.toFixed(1).padStart(6)} m/s`, 14, 66);
    ctx.fillText(`G-LD  ${t.gForce.toFixed(2).padStart(6)} G`, 14, 84);

    ctx.fillStyle = '#79b8d9';
    ctx.font = '10px monospace';
    ctx.fillText(`BOOST CAPACITOR  ${Math.round(t.boostCharge)}%`, 14, 108);
    this.drawBar(ctx, 14, 114, w - 28, 10, t.boostCharge / 100, t.boostActive ? '#ffb347' : '#3ec7ff');

    ctx.fillStyle = '#79b8d9';
    ctx.fillText(`FUSION FUEL      ${t.fuelPercent.toFixed(1)}%`, 14, 140);
    this.drawBar(ctx, 14, 146, w - 28, 10, t.fuelPercent / 100, '#4be39a');

    ctx.fillStyle = t.coupledMode ? '#4be39a' : '#ff9f43';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(t.coupledMode ? 'MODE: COUPLED' : 'MODE: DECOUPLED', 14, 176);
  }

  private drawCenterRadar(
    t: FlightTelemetry,
    bodies: CelestialBodyData[],
    targetBody: CelestialBodyData | null,
    shipPos: THREE.Vector3,
    shipQuat: THREE.Quaternion
  ): void {
    const ctx = this.centerCtx;
    const w = this.centerCanvas.width;
    const h = this.centerCanvas.height;
    this.drawFrame(ctx, w, h, 'TACTICAL NAV // RADAR');

    const cx = w * 0.5;
    const cy = h * 0.56;
    const rad = 64;

    // Radar concentric rings
    ctx.strokeStyle = 'rgba(72, 198, 255, 0.28)';
    ctx.lineWidth = 1;
    for (const f of [0.35, 0.68, 1.0]) {
      ctx.beginPath();
      ctx.arc(cx, cy, rad * f, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - rad, cy);
    ctx.lineTo(cx + rad, cy);
    ctx.moveTo(cx, cy - rad);
    ctx.lineTo(cx, cy + rad);
    ctx.stroke();

    // Ship triangle at radar center
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 5);
    ctx.lineTo(cx - 4, cy + 4);
    ctx.lineTo(cx + 4, cy + 4);
    ctx.closePath();
    ctx.fill();

    // Project celestial bodies into ship-local XZ radar plane (50 km cosmic scale)
    const invQ = shipQuat.clone().invert();
    const maxRange = 50000;
    for (const body of bodies) {
      const rel = body.position.clone().sub(shipPos).applyQuaternion(invQ);
      const nx = Math.max(-1, Math.min(1, rel.x / maxRange));
      const nz = Math.max(-1, Math.min(1, rel.z / maxRange));
      const px = cx + nx * (rad - 6);
      const py = cy + nz * (rad - 6);
      const isTarget = targetBody?.id === body.id;

      ctx.fillStyle = isTarget
        ? '#ffb347'
        : body.type === 'station'
          ? '#4be39a'
          : body.type === 'black-hole'
            ? '#ff6b4a'
            : body.type === 'comet'
              ? '#99f6ff'
              : '#5ad0ff';
      ctx.beginPath();
      ctx.arc(px, py, isTarget ? 4.5 : body.type === 'comet' ? 2.5 : 3, 0, Math.PI * 2);
      ctx.fill();

      if (isTarget) {
        ctx.strokeStyle = '#ffb347';
        ctx.strokeRect(px - 7, py - 7, 14, 14);
      }
    }

    ctx.fillStyle = '#9fdfff';
    ctx.font = '10px monospace';
    ctx.fillText(`HDG ${Math.round(t.headingDeg).toString().padStart(3, '0')}°`, 14, h - 14);
    ctx.fillText(`PIT ${Math.round(t.pitchDeg).toString().padStart(3)}°`, w - 76, h - 14);
  }

  private drawRightSystems(
    t: FlightTelemetry,
    targetBody: CelestialBodyData | null,
    shipPos: THREE.Vector3
  ): void {
    const ctx = this.rightCtx;
    const w = this.rightCanvas.width;
    const h = this.rightCanvas.height;
    this.drawFrame(ctx, w, h, 'VESSEL // LIFE SUPPORT');

    ctx.font = '11px monospace';
    ctx.fillStyle = '#c8ecff';
    ctx.fillText(`HULL   ${t.hullIntegrity.toFixed(0)}%`, 14, 48);
    this.drawBar(ctx, 14, 54, w - 28, 8, t.hullIntegrity / 100, '#4be39a');

    ctx.fillStyle = '#c8ecff';
    ctx.fillText(`O2     ${t.oxygenPercent.toFixed(0)}%  [PRESSURIZED]`, 14, 80);
    this.drawBar(ctx, 14, 86, w - 28, 8, t.oxygenPercent / 100, '#3ec7ff');

    const driveLabel = t.supercruiseActive ? 'SUPERCRUISE' : t.boostActive ? 'BOOST BURN' : 'SCM CRUISE';
    ctx.fillStyle = t.supercruiseActive || t.boostActive ? '#ffb347' : '#79b8d9';
    ctx.fillText(`DRIVE: ${driveLabel}`, 14, 114);

    if (t.planetary.inSOI) {
      ctx.fillStyle = '#4be39a';
      ctx.fillText(`ALT: ${Math.round(t.planetary.altitudeAGL)} m  |  ${t.planetary.landingStatus}`, 14, 144);
      ctx.fillStyle = '#c8ecff';
      ctx.fillText(`FLYBY: ${t.planetary.planetName}`, 14, 162);
      ctx.fillText(`GRV: ${t.planetary.gravityG.toFixed(2)} G  ATMO: ${Math.round(t.planetary.atmoDensity * 100)}%`, 14, 178);
    } else if (targetBody) {
      const distKm = Math.max(0, (shipPos.distanceTo(targetBody.position) - targetBody.radius) / 1000);
      ctx.fillStyle = '#ffb347';
      ctx.fillText(`TGT: ${targetBody.name}`, 14, 144);
      ctx.fillStyle = '#c8ecff';
      ctx.fillText(`RNG: ${distKm.toFixed(2)} km`, 14, 162);
      ctx.fillText(`GRV: ${targetBody.gravityG.toFixed(2)} G`, 14, 178);
    }
  }
}
