import * as THREE from 'three';

interface MeteorStreak {
  line: THREE.Line;
  mat: THREE.LineBasicMaterial;
  vel: THREE.Vector3;
  age: number;
  lifetime: number;
}

/**
 * Local cosmic micro-dust + Hyperjump warp streaks + passing shooting meteors.
 */
export class SpaceDust {
  public readonly points: THREE.Points;
  private readonly count = 360;
  private readonly boxSize = 140;
  private readonly halfBox = 70;
  private readonly positions: Float32Array;
  private readonly mat: THREE.PointsMaterial;

  private readonly meteors: MeteorStreak[] = [];
  private meteorCooldown = 2.0;

  constructor(private readonly scene: THREE.Scene) {
    this.positions = new Float32Array(this.count * 3);
    for (let i = 0; i < this.count; i++) {
      this.positions[i * 3] = (Math.random() - 0.5) * this.boxSize;
      this.positions[i * 3 + 1] = (Math.random() - 0.5) * this.boxSize;
      this.positions[i * 3 + 2] = (Math.random() - 0.5) * this.boxSize;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));

    this.mat = new THREE.PointsMaterial({
      color: 0xaec8e0,
      size: 0.24,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  public update(shipPos: THREE.Vector3, shipSpeed: number, dt = 0.016, hyperjump = false): void {
    this.mat.opacity = hyperjump
      ? 0.92
      : Math.min(0.48, Math.max(0, (shipSpeed - 4) / 85) * 0.48);
    this.mat.size = hyperjump ? 0.52 : 0.24;

    if (this.mat.opacity >= 0.01) {
      const attr = this.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;

      for (let i = 0; i < this.count; i++) {
        const ix = i * 3;
        if (hyperjump) {
          arr[ix + 2] += 180 * dt;
        }

        const dx = arr[ix] - shipPos.x;
        const dy = arr[ix + 1] - shipPos.y;
        const dz = arr[ix + 2] - shipPos.z;

        if (dx > this.halfBox) arr[ix] -= this.boxSize;
        else if (dx < -this.halfBox) arr[ix] += this.boxSize;

        if (dy > this.halfBox) arr[ix + 1] -= this.boxSize;
        else if (dy < -this.halfBox) arr[ix + 1] += this.boxSize;

        if (dz > this.halfBox) arr[ix + 2] -= this.boxSize;
        else if (dz < -this.halfBox) arr[ix + 2] += this.boxSize;
      }

      attr.needsUpdate = true;
    }

    // Periodic deep-space shooting meteoroids streaking across distant vistas
    this.meteorCooldown -= dt;
    if (this.meteorCooldown <= 0 && this.meteors.length < 4) {
      this.spawnMeteor(shipPos);
      this.meteorCooldown = 3.2 + Math.random() * 4.5;
    }

    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.age += dt;
      if (m.age >= m.lifetime) {
        this.scene.remove(m.line);
        m.line.geometry.dispose();
        m.mat.dispose();
        this.meteors.splice(i, 1);
        continue;
      }
      m.line.position.addScaledVector(m.vel, dt);
      const t = m.age / m.lifetime;
      m.mat.opacity = Math.sin(t * Math.PI) * 0.85;
    }
  }

  private spawnMeteor(shipPos: THREE.Vector3): void {
    const dir = new THREE.Vector3(
      (Math.random() - 0.5) * 2,
      (Math.random() - 0.5) * 0.8,
      (Math.random() - 0.5) * 2
    ).normalize();
    const speed = 260 + Math.random() * 240;
    const tail = dir.clone().multiplyScalar(-38);

    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), tail]);
    const mat = new THREE.LineBasicMaterial({
      color: Math.random() > 0.35 ? 0x8ae2ff : 0xffe4b3,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
    });
    const line = new THREE.Line(geo, mat);
    line.position
      .copy(shipPos)
      .add(new THREE.Vector3((Math.random() - 0.5) * 900, (Math.random() - 0.5) * 450, -350 - Math.random() * 650));

    this.scene.add(line);
    this.meteors.push({
      line,
      mat,
      vel: dir.multiplyScalar(speed),
      age: 0,
      lifetime: 1.4 + Math.random() * 1.2,
    });
  }

  public shiftOrigin(delta: THREE.Vector3): void {
    const attr = this.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < this.count; i++) {
      arr[i * 3] -= delta.x;
      arr[i * 3 + 1] -= delta.y;
      arr[i * 3 + 2] -= delta.z;
    }
    attr.needsUpdate = true;
    for (const m of this.meteors) {
      m.line.position.sub(delta);
    }
  }
}
