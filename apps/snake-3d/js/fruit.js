// Serpent Grove 3D — juicy sculpted collectibles with tile auras.
import * as THREE from 'three';
import { appleMaps } from './textures.js';
import { cellToWorld } from './world.js';

const HALO_Y = 0.022; // strictly above grass, below fruit bodies

function haloMesh(color) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.26, 0.4, 28),
    new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = HALO_Y;
  return ring;
}

export class FruitRenderer {
  constructor(scene) {
    this.scene = scene;
    this.apple = this._buildApple();
    this.pear = this._buildPear();
    this.berry = this._buildBerry();
    this.groups = { apple: this.apple, pear: this.pear, berry: this.berry };
    this.pop = { apple: 1, pear: 1, berry: 1 };
    this.prevFruit = null;
    this.prevBonus = null;
    for (const g of Object.values(this.groups)) {
      g.visible = false;
      scene.add(g);
    }
  }

  _buildApple() {
    const g = new THREE.Group();
    const inner = new THREE.Group(); // float group: bob/spin applied together
    g.add(inner);
    const maps = appleMaps();
    const skin = new THREE.MeshPhysicalMaterial({
      map: maps.map, roughness: 0.2, metalness: 0.0, clearcoat: 0.85, clearcoatRoughness: 0.15,
    });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 22, 18), skin);
    body.scale.set(1, 0.9, 1);
    body.position.y = 0.42;
    body.castShadow = true;
    inner.add(body);
    const dimple = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x7e1f28, roughness: 0.6 })
    );
    dimple.scale.set(1, 0.4, 1);
    dimple.position.y = 0.66;
    inner.add(dimple);
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.03, 0.2, 6),
      new THREE.MeshStandardMaterial({ color: 0x5d4327, roughness: 0.9 })
    );
    stem.position.set(0.02, 0.78, 0);
    stem.rotation.z = 0.28;
    inner.add(stem);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f8f3a, roughness: 0.6 });
    for (const sx of [-1, 1]) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), leafMat);
      leaf.scale.set(1.4, 0.22, 0.7);
      leaf.position.set(sx * 0.14, 0.76, sx * 0.05);
      leaf.rotation.z = sx * 0.5;
      inner.add(leaf);
    }
    const halo = haloMesh(0xffb060);
    halo.material.opacity = 0.55;
    g.add(halo);
    this.appleBody = inner;
    return g;
  }

  _buildPear() {
    const g = new THREE.Group();
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const r = 0.26 * Math.sin(t * Math.PI) * (0.55 + 0.45 * t);
      pts.push(new THREE.Vector2(Math.max(0.001, r), t * 0.62));
    }
    const gold = new THREE.MeshPhysicalMaterial({
      color: 0xf5c542, metalness: 0.65, roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.12,
      emissive: 0x8a5a08, emissiveIntensity: 0.35,
    });
    const inner = new THREE.Group();
    g.add(inner);
    const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), gold);
    body.position.y = 0.3;
    body.castShadow = true;
    inner.add(body);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4a9a40, roughness: 0.6 });
    for (let i = 0; i < 3; i++) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), leafMat);
      leaf.scale.set(1.3, 0.2, 0.6);
      const a = (i / 3) * Math.PI * 2;
      leaf.position.set(Math.cos(a) * 0.08, 0.94, Math.sin(a) * 0.08);
      leaf.rotation.y = -a;
      leaf.rotation.z = 0.6;
      inner.add(leaf);
    }
    // Orbiting sparkles
    this.sparkles = new THREE.Group();
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfff3c0 });
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 5), sparkMat);
      const a = (i / 4) * Math.PI * 2;
      s.position.set(Math.cos(a) * 0.42, 0.45 + (i % 2) * 0.18, Math.sin(a) * 0.42);
      this.sparkles.add(s);
    }
    g.add(this.sparkles);
    // Shrinking radial timer ring (scaled by ttl fraction).
    this.timerRing = haloMesh(0xffd766);
    this.timerRing.material.opacity = 0.75;
    g.add(this.timerRing);
    const halo = haloMesh(0xffe08a);
    halo.material.opacity = 0.8;
    g.add(halo);
    this.pearBody = inner;
    return g;
  }

  _buildBerry() {
    const g = new THREE.Group();
    const shell = new THREE.MeshPhysicalMaterial({
      color: 0x8a5fd0, metalness: 0.15, roughness: 0.18, clearcoat: 0.9,
      flatShading: true, emissive: 0x3a1a66, emissiveIntensity: 0.5,
    });
    const inner = new THREE.Group();
    g.add(inner);
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 0), shell);
    body.position.y = 0.4;
    body.castShadow = true;
    inner.add(body);
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xd8b0ff })
    );
    core.position.y = 0.4;
    inner.add(core);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x5a8f3a, roughness: 0.7 });
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.14, 5), leafMat);
    crown.position.y = 0.68;
    inner.add(crown);
    const halo = haloMesh(0xc9a0ff);
    halo.material.opacity = 0.8;
    g.add(halo);
    this.berryBody = inner;
    return g;
  }

  // ---- per-frame sync + animation ------------------------------------------------

  update(dt, elapsed, logic) {
    const f = logic.fruit;
    const b = logic.bonusFruit;
    if (f && (!this.prevFruit || f.x !== this.prevFruit.x || f.z !== this.prevFruit.z || f.type !== this.prevFruit.type)) {
      this.pop[f.type] = 0; // elastic pop-in on fresh spawn
    }
    if (b && (!this.prevBonus || b.x !== this.prevBonus.x || b.z !== this.prevBonus.z)) {
      this.pop[b.type] = 0;
    }
    this.prevFruit = f ? { ...f } : null;
    this.prevBonus = b ? { ...b } : null;

    const place = (type, cell, spin) => {
      const g = this.groups[type];
      if (!cell) {
        g.visible = false;
        return;
      }
      g.visible = true;
      cellToWorld(cell.x, cell.z, g.position);
      // Elastic pop-in 0 -> 1.15 -> 1.0
      this.pop[type] = Math.min(1, this.pop[type] + dt * 2.6);
      const p = this.pop[type];
      const s = p < 0.7 ? (p / 0.7) * 1.15 : 1.15 - 0.15 * ((p - 0.7) / 0.3);
      const baseScale = { apple: 1.25, pear: 1.15, berry: 1.2 }[type];
      g.scale.setScalar(Math.max(0.001, s * baseScale));
      this[`${type}Body`].position.y = Math.sin(elapsed * 3.2 + cell.x) * 0.07;
      g.rotation.y = elapsed * spin;
    };

    place('apple', f, 0.9);
    place('berry', b && b.type === 'berry' ? b : null, 0.7);
    if (b && b.type === 'pear') {
      place('pear', b, 1.1);
      this.pear.rotation.y = 0; // sparkles orbit via child group
      this.sparkles.rotation.y = elapsed * 2.4;
      const frac = Math.max(0.02, Math.min(1, b.ttl / 8));
      this.timerRing.scale.setScalar(0.4 + frac * 0.9);
      this.timerRing.material.opacity = 0.35 + frac * 0.45;
    } else {
      this.pear.visible = false;
    }
  }

  worldPos(type, out = new THREE.Vector3()) {
    const g = this.groups[type];
    return out.set(g.position.x, 0.45, g.position.z);
  }
}