// Serpent Grove 3D — pooled particle/ring VFX with zero per-frame heap churn.
import * as THREE from 'three';

const DROPLETS = 72;
const RINGS = 10;

export class Vfx {
  constructor(scene) {
    this.scene = scene;
    this.drops = [];
    const dropGeo = new THREE.SphereGeometry(0.05, 8, 6);
    for (let i = 0; i < DROPLETS; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
      const m = new THREE.Mesh(dropGeo, mat);
      m.visible = false;
      scene.add(m);
      this.drops.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0, max: 1 });
    }
    this.rings = [];
    const ringGeo = new THREE.RingGeometry(0.3, 0.42, 32);
    for (let i = 0; i < RINGS; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const m = new THREE.Mesh(ringGeo, mat);
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      scene.add(m);
      this.rings.push({ mesh: m, life: 0, max: 1 });
    }
    this.impulse = 0; // camera micro-impulse energy
  }

  burst(x, y, z, color) {
    let spawned = 0;
    for (const d of this.drops) {
      if (spawned >= 10) break;
      if (d.life > 0) continue;
      d.life = d.max = 0.55 + Math.random() * 0.2;
      d.mesh.visible = true;
      d.mesh.material.color.set(color);
      d.mesh.material.opacity = 0.95;
      d.mesh.position.set(x, y, z);
      const a = Math.random() * Math.PI * 2;
      const sp = 1.2 + Math.random() * 1.6;
      d.vx = Math.cos(a) * sp * 0.6;
      d.vz = Math.sin(a) * sp * 0.6;
      d.vy = 1.8 + Math.random() * 1.6;
      d.mesh.scale.setScalar(0.7 + Math.random() * 0.8);
      spawned++;
    }
    this.impulse = Math.min(0.5, this.impulse + 0.16);
  }

  ring(x, z, color) {
    for (const r of this.rings) {
      if (r.life > 0) continue;
      r.life = r.max = 0.5;
      r.mesh.visible = true;
      r.mesh.material.color.set(color);
      r.mesh.material.opacity = 0.85;
      r.mesh.position.set(x, 0.03, z);
      r.mesh.scale.setScalar(0.4);
      return;
    }
  }

  update(dt) {
    for (const d of this.drops) {
      if (d.life <= 0) continue;
      d.life -= dt;
      if (d.life <= 0) {
        d.mesh.visible = false;
        continue;
      }
      d.vy -= 7.5 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      if (d.mesh.position.y < 0.04) {
        d.mesh.position.y = 0.04;
        d.vy *= -0.35;
      }
      d.mesh.material.opacity = 0.95 * (d.life / d.max);
    }
    for (const r of this.rings) {
      if (r.life <= 0) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.mesh.visible = false;
        continue;
      }
      const t = 1 - r.life / r.max;
      r.mesh.scale.setScalar(0.4 + t * 2.6);
      r.mesh.material.opacity = 0.85 * (1 - t);
    }
    this.impulse = Math.max(0, this.impulse - dt * 1.4);
  }
}