import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';

export interface AsteroidColliderSpec {
  id: number;
  position: THREE.Vector3;
  radius: number;
}

/**
 * Rapier3D Physics World wrapper for Zero-G 6DOF Space Flight & Collisions.
 * Keeps physics strictly decoupled from Three.js rendering while supporting
 * floating-origin coordinate rebasing.
 */
export class PhysicsWorld {
  private world!: RAPIER.World;
  private shipBody!: RAPIER.RigidBody;
  private shipCollider!: RAPIER.Collider;
  private readonly staticBodies: RAPIER.RigidBody[] = [];
  private initialized = false;

  public async init(): Promise<void> {
    if (this.initialized) return;
    await RAPIER.init();
    // Deep space: zero global gravity (planetary gravity applied per-body in Phase 3)
    this.world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    this.world.integrationParameters.dt = 1 / 60;
    this.initialized = true;
  }

  public createShipBody(position: THREE.Vector3, massKg: number): void {
    const rbDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(position.x, position.y, position.z)
      .setLinearDamping(0.0)
      .setAngularDamping(0.0)
      .setCanSleep(false);

    this.shipBody = this.world.createRigidBody(rbDesc);

    // Tighter hull collider & low restitution so asteroid grazes never cause chaotic uncontrollable tumbling
    const colliderDesc = RAPIER.ColliderDesc.cuboid(3.8, 1.5, 7.2)
      .setMass(massKg)
      .setRestitution(0.15)
      .setFriction(0.2);

    this.shipCollider = this.world.createCollider(colliderDesc, this.shipBody);
    void this.shipCollider;
  }

  public addStaticSphereObstacle(position: THREE.Vector3, radius: number): RAPIER.RigidBody {
    const rbDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(position.x, position.y, position.z);
    const rb = this.world.createRigidBody(rbDesc);
    const colDesc = RAPIER.ColliderDesc.ball(radius)
      .setRestitution(0.42)
      .setFriction(0.4);
    this.world.createCollider(colDesc, rb);
    this.staticBodies.push(rb);
    return rb;
  }

  public step(dt: number): void {
    this.world.integrationParameters.dt = dt;
    this.world.step();
  }

  public getShipPosition(target = new THREE.Vector3()): THREE.Vector3 {
    const t = this.shipBody.translation();
    return target.set(t.x, t.y, t.z);
  }

  public getShipRotation(target = new THREE.Quaternion()): THREE.Quaternion {
    const r = this.shipBody.rotation();
    return target.set(r.x, r.y, r.z, r.w);
  }

  public getShipLinearVelocity(target = new THREE.Vector3()): THREE.Vector3 {
    const v = this.shipBody.linvel();
    return target.set(v.x, v.y, v.z);
  }

  public getShipAngularVelocity(target = new THREE.Vector3()): THREE.Vector3 {
    const w = this.shipBody.angvel();
    return target.set(w.x, w.y, w.z);
  }

  public setShipLinearVelocity(v: THREE.Vector3): void {
    this.shipBody.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
  }

  public setShipAngularVelocity(w: THREE.Vector3): void {
    this.shipBody.setAngvel({ x: w.x, y: w.y, z: w.z }, true);
  }

  public setShipPosition(p: THREE.Vector3): void {
    this.shipBody.setTranslation({ x: p.x, y: p.y, z: p.z }, true);
  }

  public setShipRotation(q: THREE.Quaternion): void {
    this.shipBody.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
  }

  public applyShipImpulse(impulse: THREE.Vector3): void {
    this.shipBody.applyImpulse({ x: impulse.x, y: impulse.y, z: impulse.z }, true);
  }

  public getShipMass(): number {
    return this.shipBody.mass();
  }

  /** Rebase all physics rigid bodies when FloatingOrigin shifts */
  public shiftOrigin(delta: THREE.Vector3): void {
    const sp = this.shipBody.translation();
    this.shipBody.setTranslation(
      { x: sp.x - delta.x, y: sp.y - delta.y, z: sp.z - delta.z },
      true
    );
    for (const rb of this.staticBodies) {
      const p = rb.translation();
      rb.setTranslation(
        { x: p.x - delta.x, y: p.y - delta.y, z: p.z - delta.z },
        true
      );
    }
  }

  public dispose(): void {
    if (this.initialized) {
      this.world.free();
      this.initialized = false;
    }
  }
}
