// Serpent Grove 3D — sculpted jade serpent: articulated head + seamless
// arc-length-sampled body with ZERO per-frame mesh allocations.
import * as THREE from 'three';
import { scaleMaps, viperEyeTexture, chinScaleMaps } from './textures.js';
import { cellToWorld } from './world.js';

const SPACING = 0.4; // <= 0.42 invariant: overlapping segments, zero gaps
const POOL_BASE = 220;
const POOL_CAP = 220; // hard draw-count ceiling (full-board endgame stays cheap)
const HEAD_SCALE = 1.08; // arrowhead skull reads at board distance + closeup portrait

function radiusAt(t) {
  // t: 0 at head -> 1 at tail tip. Slim neck collar -> plump mid -> tapered wagging tail.
  if (t < 0.14) return 0.25 + (0.43 - 0.25) * (t / 0.14);
  if (t < 0.68) return 0.43 + 0.02 * Math.sin(((t - 0.14) / 0.54) * Math.PI);
  const u = (t - 0.68) / 0.32;
  return Math.max(0.1, 0.45 * Math.pow(1 - u, 0.85));
}

// Neck mask: prevents bolus swelling from bulging into the skull behind the head.
function neckMask(t) {
  return Math.min(1, Math.max(0, (t - 0.07) / 0.08));
}

// ---- Procedural Lofted Viper Skull Geometry ------------------------------------
// Builds a cohesive, sleek, organic-yet-angular EMERALD PIT VIPER upper skull
// using 13 cross-section stations along +Z. NOT stacked flat coasters and NOT raw spheres.
// FIX (stingray-wing symmetry bug): every ring is ONE continuous closed loop swept by
// angle = (p / pointsPerRing) * 2PI with x = cos(angle) * hw, so x is STRICTLY bounded
// in [-hw, +hw] and the skull is 100% left-right symmetric. Both ends are SEALED with
// fan triangles to an end-center vertex (zero open holes), and triangle winding is
// strictly outward: angle runs CCW around +Z while stations advance along +Z.
function buildLoftedSkull() {
  // Station definitions: z, halfWidth, topY (flat palate underside at bottomY = -0.04).
  // Sculpted sleek beveled cheeks & sharp arrowhead silhouette.
  const stations = [
    { z: -0.34, hw: 0.26, ty: 0.24 }, // slim neck collar (rear cap)
    { z: -0.16, hw: 0.38, ty: 0.24 },
    { z: -0.04, hw: 0.52, ty: 0.24 }, // wide angular viper venom-gland jaw flare
    { z:  0.06, hw: 0.48, ty: 0.25 },
    { z:  0.16, hw: 0.44, ty: 0.255 }, // lateral brow ridges begin (z in [0.16..0.38])
    { z:  0.24, hw: 0.40, ty: 0.26 }, // brow peak
    { z:  0.38, hw: 0.35, ty: 0.245 }, // lateral brow ridges end
    { z:  0.46, hw: 0.31, ty: 0.22 },
    { z:  0.56, hw: 0.21, ty: 0.16 }, // sleek tapered snout
    { z:  0.64, hw: 0.17, ty: 0.13 },
    { z:  0.72, hw: 0.13, ty: 0.095 },
    { z:  0.82, hw: 0.08, ty: 0.06 }, // chiseled wedge snout tip (front cap)
  ];

  const numStations = stations.length;
  const pointsPerRing = 24; // vertices around each cross-section ring
  const bottomY = -0.04; // flat tucked upper lip / palate plane
  const totalVerts = numStations * pointsPerRing + 2; // + rear & front cap center vertices

  const positions = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = [];

  for (let s = 0; s < numStations; s++) {
    const st = stations[s];
    for (let p = 0; p < pointsPerRing; p++) {
      const idx = s * pointsPerRing + p;
      const angle = (p / pointsPerRing) * Math.PI * 2; // continuous CCW closed loop around +Z
      const ca = Math.cos(angle);
      const sa = Math.sin(angle);

      // Beveled cheek taper: x narrows smoothly near the crown to avoid vertical cliff walls.
      let x = ca * st.hw;
      if (sa >= 0) {
        x *= (1.0 - 0.14 * sa * sa);
      }

      let y;
      if (sa >= 0) {
        // Smooth flat-crowned angular viper dome rising from the palate plane to ty.
        y = bottomY + (st.ty - bottomY) * Math.pow(sa, 0.72);
        // Subtle raised lateral brow ridges over z in [0.16..0.38], |ca| in [0.45..0.85].
        if (st.z >= 0.16 && st.z <= 0.38) {
          const absCa = Math.abs(ca);
          if (absCa >= 0.45 && absCa <= 0.85) y += 0.035;
        }
      } else {
        // Smooth tucked upper lip down to the flat palate at bottomY.
        y = bottomY + sa * 0.035;
      }

      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = st.z;

      // Smooth wrap-around UVs to prevent vertical barcode stretching on angled cheeks.
      uvs[idx * 2] = (Math.atan2(x, Math.max(0.06, y + 0.08)) / Math.PI) * 1.15 + 0.5;
      uvs[idx * 2 + 1] = (st.z + 0.35) * 1.45;
    }
  }

  // End-cap center vertices (seal BOTH ends: zero open holes).
  const rearCenter = numStations * pointsPerRing;
  const frontCenter = rearCenter + 1;
  const first = stations[0];
  const last = stations[numStations - 1];
  positions[rearCenter * 3] = 0;
  positions[rearCenter * 3 + 1] = (bottomY + first.ty) * 0.5;
  positions[rearCenter * 3 + 2] = first.z;
  positions[frontCenter * 3] = 0;
  positions[frontCenter * 3 + 1] = (bottomY + last.ty) * 0.5;
  positions[frontCenter * 3 + 2] = last.z;
  uvs[rearCenter * 2] = 0.5;
  uvs[rearCenter * 2 + 1] = (first.z + 0.35) * 1.45;
  uvs[frontCenter * 2] = 0.5;
  uvs[frontCenter * 2 + 1] = (last.z + 0.35) * 1.45;

  // Lateral quads between adjacent rings. Strictly OUTWARD winding:
  // angle goes CCW around +Z and stations advance along +Z, so push
  // (curr, next, currNext) and (next, nextNext, currNext).
  for (let s = 0; s < numStations - 1; s++) {
    for (let p = 0; p < pointsPerRing; p++) {
      const curr = s * pointsPerRing + p;
      const next = s * pointsPerRing + ((p + 1) % pointsPerRing);
      const currNext = (s + 1) * pointsPerRing + p;
      const nextNext = (s + 1) * pointsPerRing + ((p + 1) % pointsPerRing);
      indices.push(curr, next, currNext);
      indices.push(next, nextNext, currNext);
    }
  }

  // Rear neck cap fan (outward normal -Z: reversed ring order around the center).
  for (let p = 0; p < pointsPerRing; p++) {
    const a = ((p + 1) % pointsPerRing);
    indices.push(rearCenter, a, p);
  }
  // Front snout cap fan (outward normal +Z: natural ring order around the center).
  const base = (numStations - 1) * pointsPerRing;
  for (let p = 0; p < pointsPerRing; p++) {
    const b = ((p + 1) % pointsPerRing);
    indices.push(frontCenter, base + p, base + b);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  // Compute clean vertex normals for smooth shading.
  geo.computeVertexNormals();

  return geo;
}

export class SnakeRenderer {
  constructor(scene) {
    this.scene = scene;
    const maps = scaleMaps();
    this.bodyMat = new THREE.MeshPhysicalMaterial({
      map: maps.map,
      bumpMap: maps.bumpMap,
      bumpScale: 0.02,
      roughnessMap: maps.roughnessMap,
      roughness: 0.4,
      metalness: 0.08,
      clearcoat: 0.2,
      clearcoatRoughness: 0.3,
      color: 0xa9d9bd, // deepens the emerald read at board distance
      envMapIntensity: 0.55,
    });

    this._buildHead();
    this.pool = [];
    this._ensurePool(POOL_BASE);

    // Reused scratch (zero GC in the frame loop).
    this._pts = Array.from({ length: POOL_BASE + 8 }, () => new THREE.Vector3());
    this._smp = Array.from({ length: POOL_BASE + 8 }, () => new THREE.Vector3());
    this._tan = new THREE.Vector3();
    this._nrm = new THREE.Vector3();
    this._qua = new THREE.Quaternion();
    this._Z = new THREE.Vector3(0, 0, 1);
    this._headPos = new THREE.Vector3();
    this._v = new THREE.Vector3();

    this.jawOpen = 0;
    this.bite = 0;
    this.recoil = 0;
    this.pulseT = -1;
    this.tongueT = 0;
    
    // Part B: Eating/swallowing animation state.
    this.eatAnimT = -1; // -1 = inactive, 0..1 = progress through swallow cycle
    this.eatFruitType = 'apple';
    this.gulpMesh = null; // pooled gulped-fruit mesh inside head
    this.boluses = Array.from({ length: 5 }, () => ({ active: false, u: 0, delayT: 0 }));
  }

  // ---- sculpted head ---------------------------------------------------------

  _buildHead() {
    const g = new THREE.Group();
    // FIX (BUG A): YXZ Euler order so head.rotation.x pitches the snout UP/DOWN
    // instead of rolling sideways when travelling along +-X.
    g.rotation.order = 'YXZ';
    const mat = this.bodyMat;

    // Head materials: dark emerald plates, bronze-gold trim accents, ivory chin.
    const plateMat = new THREE.MeshPhysicalMaterial({
      color: 0x1d6b40, roughness: 0.32, metalness: 0.1,
      clearcoat: 0.55, clearcoatRoughness: 0.22, envMapIntensity: 0.7,
    });
    const darkPlateMat = new THREE.MeshPhysicalMaterial({
      color: 0x14512f, roughness: 0.36, metalness: 0.08,
      clearcoat: 0.45, clearcoatRoughness: 0.28, envMapIntensity: 0.6,
    });
    const trimMat = new THREE.MeshPhysicalMaterial({
      color: 0xc9973f, roughness: 0.28, metalness: 0.5,
      clearcoat: 0.7, clearcoatRoughness: 0.2, envMapIntensity: 0.9,
    });
    const chinMat = new THREE.MeshPhysicalMaterial({
      map: chinScaleMaps().map, color: 0xd8d4b0, roughness: 0.5, metalness: 0.02,
      clearcoat: 0.25, clearcoatRoughness: 0.4, envMapIntensity: 0.4,
    });
    const socketMat = new THREE.MeshStandardMaterial({ color: 0x0c1f14, roughness: 0.8 });

    const add = (mesh) => {
      mesh.castShadow = true;
      g.add(mesh);
      return mesh;
    };

    // ---- Sculpted Lofted Triangular Viper Upper Skull --------------------------
    // Custom procedural BufferGeometry loft with 12 cross-section stations.
    // NOT stacked flat coasters and NOT raw spheres.
    const skullGeo = buildLoftedSkull();
    const skull = add(new THREE.Mesh(skullGeo, mat));

    // ---- Recessed Viper Eyes with Planar UV Spherical Domes --------------------
    // Each eye: glossy front-facing spherical dome rotated +PI/2 about X so apex faces +Z.
    // Overwrite UV attribute with planar front projection for undistorted amber iris + slit pupil.
    const eyeTex = viperEyeTexture();
    const eyeMat = new THREE.MeshPhysicalMaterial({
      map: eyeTex,
      roughness: 0.12, metalness: 0.0,
      clearcoat: 1.0, clearcoatRoughness: 0.06,
      emissive: 0xffffff, emissiveMap: eyeTex, emissiveIntensity: 0.34, // molten glow
      envMapIntensity: 1.0,
    });
    
    this.eyes = [];
    for (const sx of [-1, 1]) {
      // FIX: eye dome radius reduced from 0.115 to 0.092 and seated DEEPER into the
      // angled cheek/brow slope so the eye sits flush inside the skull silhouette
      // instead of sticking out on frog stalks.
      const eyeGeo = new THREE.SphereGeometry(0.092, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52);

      // Rotate +PI/2 about X so dome apex faces +Z (forward).
      eyeGeo.rotateX(Math.PI / 2);

      // Overwrite UV attribute: planar front projection for undistorted amber iris + slit pupil.
      const posAttr = eyeGeo.getAttribute('position');
      const uvAttr = eyeGeo.getAttribute('uv');
      for (let i = 0; i < posAttr.count; i++) {
        const px = posAttr.getX(i);
        const py = posAttr.getY(i);
        uvAttr.setXY(i, 0.5 + px / (2 * 0.092), 0.5 + py / (2 * 0.092));
      }
      uvAttr.needsUpdate = true;

      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      // Tucked deep at x=±0.265, y=0.125, z=0.30 — flush inside the skull silhouette.
      eye.position.set(sx * 0.265, 0.125, 0.30);
      eye.rotation.y = sx * 0.68; // angled outward into the cheek/brow slope
      eye.rotation.x = -0.14;     // slight downward hooded tilt

      g.add(eye);
      this.eyes.push(eye);

      // FIX: replaced the oversized 0.13 dark socket ball (stuck out like black
      // headphones) with a slim dark eyelid rim tucked slightly BEHIND the eye,
      // inside the head silhouette.
      const lid = new THREE.Mesh(new THREE.SphereGeometry(0.096, 14, 10), socketMat);
      lid.scale.set(1.05, 0.72, 0.8);
      lid.position.set(sx * 0.255, 0.115, 0.27); // slightly behind the eye dome
      g.add(lid);

      // FIX: sleek low-profile tapered dark-emerald SUPRAORBITAL BROW RIDGE tightly
      // hugging the skull directly OVER the top ~25-30% of each eye — slanted sharply
      // downward toward the snout for an intense hooded viper glare. Zero detached
      // slabs or ears: it is a thin flattened cone embedded into the skull surface.
      const brow = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.19, 10), darkPlateMat);
      brow.scale.set(1.5, 1, 0.42); // wide + very flat: hugs the dome, no ear slabs
      // Inner (rear) end sits high on the skull; tip sweeps down-forward over the eye.
      brow.position.set(sx * 0.27, 0.185, 0.315);
      // Cone axis +Y -> rotate so it lies along the skull surface slanting toward snout.
      brow.rotation.set(1.92, sx * -0.24, sx * 0.30);
      g.add(brow);

    }

    // ---- Nostrils & Loreal Heat Pits (flush ON the skin, zero floating gaps) -----
    // FIX: deleted the floating pitRim toruses completely. Tiny dark nostrils sit
    // cleanly ON the snout surface and tiny dark loreal heat pits sit cleanly ON the
    // cheek slope, each sunk slightly into the skull so they read as flush recesses.
    const nostrilMat = new THREE.MeshStandardMaterial({ color: 0x0e2417, roughness: 0.7 });
    for (const sx of [-1, 1]) {
      // Nostril: tiny dark slit ON the snout surface at x=±0.055, y=0.075, z=0.68
      // (snout dome top is ~y=0.12 there; sunk so only a flush dark spot shows).
      const n = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), nostrilMat);
      n.scale.set(0.75, 0.45, 1.3);
      n.position.set(sx * 0.055, 0.075, 0.68);
      g.add(n);

      // Loreal heat pit: tiny dark recess ON the cheek slope at x=±0.165, y=0.045, z=0.50.
      const pit = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), socketMat);
      pit.scale.set(0.65, 0.45, 1.15);
      pit.position.set(sx * 0.165, 0.042, 0.50);
      g.add(pit);
    }

    // ---- Hinged Lower Jaw ------------------------------------------------------
    // Matching lofted/tapered triangular lower jaw in warm ivory-sage chinScaleMaps.
    // Hinged cleanly at z=-0.06, y=-0.04, extending forward to z=+0.74 (aligned +Z).
    this.jaw = new THREE.Group();
    this.jaw.position.set(0, -0.04, -0.06); // hinge point

    // Build lower jaw as a clean continuous-loop loft (same symmetry fix as the skull):
    // 7 stations, angle = (p / pointsPerRing) * 2PI, x = ca * hw strictly bounded.
    const jawStations = [
      { z: 0.00, hw: 0.34, depth: 0.10 }, // hinge end
      { z: 0.09, hw: 0.34, depth: 0.10 },
      { z: 0.25, hw: 0.32, depth: 0.10 },
      { z: 0.40, hw: 0.26, depth: 0.09 },
      { z: 0.55, hw: 0.18, depth: 0.08 },
      { z: 0.64, hw: 0.13, depth: 0.07 },
      { z: 0.73, hw: 0.06, depth: 0.05 }, // tapered tip aligned with upper snout
    ];

    const jawPointsPerRing = 16;
    const jawNumStations = jawStations.length;
    const jawTotalVerts = jawNumStations * jawPointsPerRing + 2; // + rear & front cap centers
    const jawPositions = new Float32Array(jawTotalVerts * 3);
    const jawUVs = new Float32Array(jawTotalVerts * 2);
    const jawIndices = [];

    for (let s = 0; s < jawNumStations; s++) {
      const st = jawStations[s];
      for (let p = 0; p < jawPointsPerRing; p++) {
        const idx = s * jawPointsPerRing + p;
        const angle = (p / jawPointsPerRing) * Math.PI * 2; // continuous CCW closed loop
        const ca = Math.cos(angle);
        const sa = Math.sin(angle);

        // x = ca * hw: STRICTLY bounded in [-hw, +hw] -> perfectly symmetric.
        const x = ca * st.hw;
        let y;
        if (sa >= 0) {
          // Top surface (visible when open): nearly flat mouth floor of the jaw.
          y = -0.01 + sa * 0.015;
        } else {
          // Chin belly: rounded down by the station depth.
          y = -0.01 + sa * st.depth;
        }

        jawPositions[idx * 3] = x;
        jawPositions[idx * 3 + 1] = y;
        jawPositions[idx * 3 + 2] = st.z;

        jawUVs[idx * 2] = x * 1.4 + 0.5;
        jawUVs[idx * 2 + 1] = (st.z + 0.1) * 1.2;
      }
    }

    // Seal BOTH ends with fan triangles to end-center vertices (zero open holes).
    const jawRearC = jawNumStations * jawPointsPerRing;
    const jawFrontC = jawRearC + 1;
    const j0 = jawStations[0];
    const jN = jawStations[jawNumStations - 1];
    jawPositions[jawRearC * 3] = 0;
    jawPositions[jawRearC * 3 + 1] = -0.01 - j0.depth * 0.5;
    jawPositions[jawRearC * 3 + 2] = j0.z;
    jawPositions[jawFrontC * 3] = 0;
    jawPositions[jawFrontC * 3 + 1] = -0.01 - jN.depth * 0.5;
    jawPositions[jawFrontC * 3 + 2] = jN.z;
    jawUVs[jawRearC * 2] = 0.5;
    jawUVs[jawRearC * 2 + 1] = (j0.z + 0.1) * 1.2;
    jawUVs[jawFrontC * 2] = 0.5;
    jawUVs[jawFrontC * 2 + 1] = (jN.z + 0.1) * 1.2;

    // Strictly OUTWARD winding: (curr, next, currNext) and (next, nextNext, currNext).
    for (let s = 0; s < jawNumStations - 1; s++) {
      for (let p = 0; p < jawPointsPerRing; p++) {
        const curr = s * jawPointsPerRing + p;
        const next = s * jawPointsPerRing + ((p + 1) % jawPointsPerRing);
        const currNext = (s + 1) * jawPointsPerRing + p;
        const nextNext = (s + 1) * jawPointsPerRing + ((p + 1) % jawPointsPerRing);
        jawIndices.push(curr, next, currNext);
        jawIndices.push(next, nextNext, currNext);
      }
    }
    // Rear cap fan (outward -Z: reversed ring order).
    for (let p = 0; p < jawPointsPerRing; p++) {
      const a = (p + 1) % jawPointsPerRing;
      jawIndices.push(jawRearC, a, p);
    }
    // Front cap fan (outward +Z: natural ring order).
    const jb = (jawNumStations - 1) * jawPointsPerRing;
    for (let p = 0; p < jawPointsPerRing; p++) {
      const b = (p + 1) % jawPointsPerRing;
      jawIndices.push(jawFrontC, jb + p, jb + b);
    }

    const jawGeo = new THREE.BufferGeometry();
    jawGeo.setAttribute('position', new THREE.BufferAttribute(jawPositions, 3));
    jawGeo.setAttribute('uv', new THREE.BufferAttribute(jawUVs, 2));
    jawGeo.setIndex(jawIndices);
    jawGeo.computeVertexNormals();

    const jawMesh = new THREE.Mesh(jawGeo, chinMat);
    jawMesh.castShadow = true;
    this.jaw.add(jawMesh);

    // Warm rose-coral inner mouth floor: sleek TRIANGULAR ShapeGeometry inside the
    // lower jaw (tapered jaw width minus 0.06 margin) so pink NEVER pokes out of the
    // jaw sides. Replaces the old oversized rectangular PlaneGeometry(0.4, 0.6).
    const innerMouthMat = new THREE.MeshStandardMaterial({
      color: 0xd47a7a, roughness: 0.6, metalness: 0.05, side: THREE.DoubleSide,
    });
    const floorShape = new THREE.Shape();
    floorShape.moveTo(-0.25, 0.04);                   // rear left corner (local +Y -> world -Z)
    floorShape.lineTo(0.25, 0.04);                    // rear right corner
    floorShape.lineTo(0, 0.68);                       // snout tip (+Y -> +Z forward)
    floorShape.closePath();
    const innerFloor = new THREE.Mesh(new THREE.ShapeGeometry(floorShape), innerMouthMat);
    innerFloor.rotation.x = Math.PI / 2;              // shape +Y -> world +Z (forward!)
    innerFloor.position.set(0, 0.012, 0.0);           // cleanly ABOVE jaw top surface (+0.005)
    this.jaw.add(innerFloor);

    // ---- Interior Mouth Cavity (no hollow gap at wide gape!) ----------------------
    // Slim triangular rose-coral upper palate matching the lower innerFloor, tucked
    // inside the skull underside so a 78-degree gape never shows a hollow void.
    const palateShape = new THREE.Shape();
    palateShape.moveTo(0, 0.34);                        // snout tip (z-local)
    palateShape.lineTo(-0.24, -0.02);                   // left rear corner
    palateShape.lineTo(0.24, -0.02);                    // right rear corner
    palateShape.closePath();
    const upperPalate = new THREE.Mesh(new THREE.ShapeGeometry(palateShape), innerMouthMat);
    upperPalate.rotation.x = Math.PI / 2; // shape +Y -> world -Z (forward, faces down)
    upperPalate.position.set(0, -0.046, 0.36); // just under the skull palate plane
    g.add(upperPalate);

    // Deep dark-crimson throat cavity funnel tucked inside the rear jaw hinge:
    // looking into the wide-open mouth reveals a rich living throat instead of a gap.
    const throatMat = new THREE.MeshStandardMaterial({
      color: 0x5c1220, roughness: 0.75, metalness: 0.02, side: THREE.DoubleSide,
    });
    const throat = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 12), throatMat);
    throat.position.set(0, -0.04, 0.06); // rear jaw hinge cavity
    throat.scale.set(0.22, 0.16, 0.24);
    g.add(throat);

    // Two thin tapered rose-coral side jaw-web membranes bridging the rear jaw
    // corners so a 78-degree gape reads cohesive and organic from 3/4 side angles.
    const webMat = new THREE.MeshStandardMaterial({
      color: 0xd47a7a, roughness: 0.65, metalness: 0.02,
      side: THREE.DoubleSide, transparent: true, opacity: 0.92,
    });
    const webShape = new THREE.Shape();
    webShape.moveTo(0, 0);        // hinge corner (local z=0)
    webShape.lineTo(0.16, 0);     // forward along jaw rear edge
    webShape.lineTo(0.02, -0.13); // tapered trailing point down toward the throat
    webShape.closePath();
    for (const sx of [-1, 1]) {
      const web = new THREE.Mesh(new THREE.ShapeGeometry(webShape), webMat);
      web.rotation.y = sx * Math.PI / 2; // face inward across the mouth corner
      web.position.set(sx * 0.30, -0.03, 0.04); // rear jaw corner bridge
      g.add(web);
    }

    // ---- Hinged Erecting Viper Fangs ----------------------------------------------
    // Two slender glossy ivory fangs stored in this.fangs: hidden when closed,
    // swinging down/forward to striking angle as jawOpen rises. Pivot from root.
    const fangMat = new THREE.MeshPhysicalMaterial({
      color: 0xf2ecd8, roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.15,
    });
    this.fangs = [];
    for (const sx of [-1, 1]) {
      const fangGeo = new THREE.ConeGeometry(0.025, 0.20, 10);
      // Rotate X by PI so the sharp tip points DOWN and the wide root sits at y=0.
      fangGeo.rotateX(Math.PI);
      // Translate geometry down by -0.10 so pivot is at the root (top of cone).
      fangGeo.translate(0, -0.10, 0);
      const fang = new THREE.Mesh(fangGeo, fangMat);
      // Right beneath upper palate edge; rotation.x animated by jawOpen in update().
      fang.position.set(sx * 0.135, -0.045, 0.54);
      fang.rotation.set(1.45, 0, sx * -0.12); // folded flat backward when closed
      fang.visible = false; // hidden until jaw opens
      fang.castShadow = true;
      g.add(fang);
      this.fangs.push(fang);
    }

    // ---- Slender Crimson Forked Tongue ----------------------------------------
    // Emerging cleanly from a notch at the front snout tip (z=0.79, y=-0.02).
    this.tongue = new THREE.Group();
    this.tongue.position.set(0, -0.02, 0.79);
    const tongueMat = new THREE.MeshStandardMaterial({ color: 0xc22f4a, roughness: 0.45 });
    for (const sx of [-1, 1]) {
      // Slender tapered fork prongs via thin cylinders.
      const f = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.01, 0.28, 6), tongueMat);
      f.rotation.x = Math.PI / 2;
      f.position.set(sx * 0.025, 0, 0.14);
      f.rotation.y = sx * 0.18;
      this.tongue.add(f);
    }
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.12, 8), tongueMat);
    base.rotation.x = Math.PI / 2;
    base.position.z = 0.04;
    this.tongue.add(base);
    g.add(this.tongue);

    // Jaw group added AFTER fangs so the hinged jaw stays a clean child of the head.
    g.add(this.jaw);

    // ---- Gulped Fruit Mesh (Part B) -------------------------------------------
    // Reusable pooled mesh for eating animation: colored by fruit type.
    // Miniature glossy fruit group with radius 0.21 sphere + tiny stem/leaf.
    const gulpGroup = new THREE.Group();
    const gulpGeo = new THREE.SphereGeometry(0.21, 16, 12);
    const gulpMat = new THREE.MeshPhysicalMaterial({
      color: 0xe05548, roughness: 0.3, clearcoat: 0.7, // default apple crimson
      transparent: true, opacity: 0.9,
    });
    this.gulpMesh = new THREE.Mesh(gulpGeo, gulpMat);
    gulpGroup.add(this.gulpMesh);

    // Tiny stem and leaf for realism (apple/pear).
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x5a3d1a, roughness: 0.8 });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.06, 6), stemMat);
    stem.position.y = 0.24;
    gulpGroup.add(stem);

    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3a7d2c, roughness: 0.5 });
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), leafMat);
    leaf.scale.set(1.5, 0.3, 0.8);
    leaf.position.set(0.04, 0.26, 0);
    gulpGroup.add(leaf);

    gulpGroup.visible = false; // hide the whole group initially
    g.add(gulpGroup);
    this._gulpGroup = gulpGroup; // store reference for animation updates

    g.position.y = 0.4;
    this.head = g;
    this.scene.add(g);
  }

  _ensurePool(n) {
    while (this.pool.length < n) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), this.bodyMat);
      m.castShadow = true;
      m.visible = false;
      this.scene.add(m);
      this.pool.push(m);
      // Keep scratch buffers in sync.
      if (this._pts && this._pts.length <= this.pool.length) {
        this._pts.push(new THREE.Vector3());
        this._smp.push(new THREE.Vector3());
      }
    }
  }

  // ---- events ------------------------------------------------------------------

  triggerEat(fruitType = 'apple') {
    this.bite = 1;
    this.eatAnimT = 0;
    this.eatFruitType = fruitType;
    
    // Activate a bolus for the traveling digestion wave.
    const slot = this.boluses.find(b => !b.active);
    if (slot) {
      slot.active = true;
      slot.u = 0.11; // Start at throat/neck BEHIND the skull!
      slot.delayT = 0.14; // short gulp delay before bolus starts traveling
    }
    
    // Update gulp mesh color based on fruit type.
    if (this.gulpMesh) {
      const colors = { apple: 0xe05548, pear: 0xffd766, berry: 0xc9a0ff };
      this.gulpMesh.material.color.setHex(colors[fruitType] || 0xe05548);
    }
  }

  triggerDeath() {
    this.recoil = 1;
  }

  reset() {
    this.jawOpen = 0;
    this.bite = 0;
    this.recoil = 0;
    this.pulseT = -1;
    this.tongueT = 0;
    this.eatAnimT = -1;
    this.head.scale.setScalar(HEAD_SCALE);
    this.head.rotation.x = 0;
    this.jaw.rotation.x = 0;
    for (const f of this.fangs) { f.rotation.x = 1.45; f.visible = false; } // fold fangs back, hidden
    if (this._gulpGroup) this._gulpGroup.visible = false;
    for (const b of this.boluses) {
      b.active = false;
      b.u = 0;
      b.delayT = 0;
    }
  }

  headWorldPos(out = new THREE.Vector3()) {
    return out.copy(this._headPos);
  }

  // ---- per-frame update ----------------------------------------------------------

  update(game, alpha, elapsed, dt, fruitDist = Infinity, frozen = false) {
    const S = game.segments;
    const P = game.prevSegments;
    const n = S.length;
    if (n === 0) return;
    if (this._pts.length < n + 4) {
      // Full-board endgames exceed the base scratch capacity; grow once, then stable.
      while (this._pts.length < n + 4) {
        this._pts.push(new THREE.Vector3());
        this._smp.push(new THREE.Vector3());
      }
    }

    // 1) Interpolated control points (prev -> current via alpha; growth holds tail).
    let pc = 0;
    for (let i = 0; i < n; i++) {
      const cur = S[i];
      const prev = P[i] || cur;
      const p = this._pts[pc++];
      cellToWorld(prev.x, prev.z, this._v);
      const px = this._v.x, pz = this._v.z;
      cellToWorld(cur.x, cur.z, this._v);
      p.set(px + (this._v.x - px) * alpha, 0, pz + (this._v.z - pz) * alpha);
    }
    const pts = this._pts;

    // 2) Arc-length resample.
    let L = 0;
    for (let i = 1; i < pc; i++) L += pts[i].distanceTo(pts[i - 1]);
    if (L < 1e-4) L = 1e-4;
    // Pool cap keeps full-board endgames (324 cells) at a sane draw count;
    // stretched segments bridge the wider gaps (see step 4).
    const count = Math.min(this.pool.length, POOL_CAP, Math.max(2, Math.ceil(L / SPACING) + 1));
    this._ensurePool(count);
    const gap = L / Math.max(1, count - 1);
    const smp = this._smp;
    let j = 0;
    let accLen = 0;
    for (let i = 0; i < count; i++) {
      const d = (i / (count - 1)) * L;
      while (j < pc - 2 && accLen + pts[j + 1].distanceTo(pts[j]) < d) {
        accLen += pts[j + 1].distanceTo(pts[j]);
        j++;
      }
      const segLen = pts[j + 1].distanceTo(pts[j]);
      const f = segLen > 1e-6 ? (d - accLen) / segLen : 0;
      smp[i].lerpVectors(pts[j], pts[j + 1], Math.max(0, Math.min(1, f)));
    }
    // 3) Gentle corner filleting (two Jacobi passes, endpoints pinned).
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 1; i < count - 1; i++) {
        this._v.copy(smp[i]);
        smp[i].set(
          this._v.x * 0.5 + (smp[i - 1].x + smp[i + 1].x) * 0.25,
          0,
          this._v.z * 0.5 + (smp[i + 1].z + smp[i - 1].z) * 0.25
        );
      }
    }

    // 4) Place pooled segments with taper, slither, digest pulse, AND bolus swelling.
    if (this.pulseT >= 0) {
      this.pulseT += dt / 0.6;
      if (this.pulseT > 1.25) this.pulseT = -1;
    }
    const wave = this.pulseT >= 0 ? this.pulseT * 1.15 : -9;
    
    // Update boluses: travel from u=0.11 (throat behind head) to u=0.96 (tail tip) over ~1.35s after delay.
    // frozen=true holds bolus positions exactly for demoEatFreeze mid-swallow inspection.
    for (const b of this.boluses) {
      if (!b.active || frozen) continue;
      if (b.delayT > 0) {
        b.delayT -= dt;
      } else {
        b.u += dt / 1.35; // 1.35s total travel time
        if (b.u >= 0.96) { // Stop at tail tip, not beyond.
          b.active = false;
          b.u = 0;
        }
      }
    }
    
    const shadowsOn = count <= 90; // long bodies skip the shadow pass (endgame perf)
    for (let i = 0; i < count; i++) {
      const m = this.pool[i];
      m.visible = true;
      if (m.castShadow !== shadowsOn) m.castShadow = shadowsOn;
      const t = i / (count - 1);
      
      // Base radius with pulse effect.
      let r = radiusAt(t) * (1 + 0.16 * Math.exp(-((t - wave) * (t - wave)) / 0.015));
      
      // Bolus swelling: any segment near an active bolus swells larger.
      // Formula: radius *= 1 + 0.60 * exp(-((t - u)^2) / 0.0085) * neckMask(t)
      let bolusSwelling = 0;
      for (const b of this.boluses) {
        if (!b.active || b.delayT > 0) continue;
        const distSq = (t - b.u) * (t - b.u);
        bolusSwelling += Math.exp(-distSq / 0.0085);
      }
      r *= (1 + 0.60 * bolusSwelling * neckMask(t)); // Apply neck mask to prevent skull bulge!
      
      const a = smp[Math.max(0, i - 1)];
      const bVec = smp[Math.min(count - 1, i + 1)];
      this._tan.subVectors(bVec, a);
      if (this._tan.lengthSq() < 1e-8) this._tan.set(0, 0, 1);
      this._tan.normalize();
      this._nrm.set(-this._tan.z, 0, this._tan.x);
      const damp = Math.min(1, Math.max(0, (t - 0.04) / 0.14)) * (1 - 0.4 * Math.max(0, (t - 0.85) / 0.15));
      let lateral = Math.sin(t * 21 - elapsed * 8) * 0.055 * damp;
      if (t > 0.8) lateral += Math.sin(elapsed * 6 + t * 12) * 0.03; // lively tail wag
      
      // Vertical lift for bolus segments so they clear the grass cleanly.
      const y = r * 0.8 + 0.02 + 0.05 * Math.exp(-((t - wave) * (t - wave)) / 0.015) + 0.08 * bolusSwelling;
      
      m.position.set(
        smp[i].x + this._nrm.x * lateral,
        y,
        smp[i].z + this._nrm.z * lateral
      );
      this._qua.setFromUnitVectors(this._Z, this._tan);
      m.quaternion.copy(this._qua);
      const stretch = gap > SPACING * 1.2 ? Math.min(2.4, (gap * 0.72) / (r * 1.16)) : 1;
      m.scale.set(r * 0.94, r * 0.8, r * 1.16 * stretch);
    }
    for (let i = count; i < this.pool.length; i++) this.pool[i].visible = false;

    // 5) Head: position, yaw, jaw anticipation, tongue flick, bite squash, recoil.
    const headP = smp[0];
    const nextP = smp[Math.min(count - 1, 3)];
    const dx = headP.x - nextP.x;
    const dz = headP.z - nextP.z;
    
    // Offset head forward along heading by +0.20 units so skull sits IN FRONT of neck segments.
    this._headPos.set(headP.x, 0.4, headP.z);
    if (dx * dx + dz * dz > 1e-8) {
      const yaw = Math.atan2(dx, dz);
      let dy = yaw - this.head.rotation.y;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      this.head.rotation.y += dy * Math.min(1, dt * 14);
      
      // Forward offset along head's forward heading.
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      this._headPos.x += fx * 0.20;
      this._headPos.z += fz * 0.20;
    }
    
    this.head.position.copy(this._headPos);

    this.bite = Math.max(0, this.bite - dt * 3.2);
    this.recoil = Math.max(0, this.recoil - dt * 1.1);
    const biteEase = this.bite * this.bite;
    const bs = HEAD_SCALE; // head reads clearly against the 0.43-radius body
    this.head.scale.set(bs * (1 + 0.18 * biteEase), bs * (1 - 0.12 * biteEase), bs * (1 + 0.12 * biteEase));

    // ---- Part B: Silky 3-Phase Eating & Swallowing Micro-Animation (0.42s total) --
    // Pre-bite anticipation: mouth ALREADY opens wide as the viper closes in on fruit,
    // then eats open to FULL 1.0 right as it strikes. frozen=true holds the pose exactly
    // (no eatAnimT / bolus advancement) for demoEatFreeze screenshot inspection.
    let approachOpen = 0;
    if (fruitDist < 2.2) {
      approachOpen = Math.min(0.85, Math.max(0, (2.2 - fruitDist) / 1.1));
    }

    let eatOpen = 0;
    if (this.eatAnimT >= 0 && this.eatAnimT <= 1.0) {
      const t = this.eatAnimT;
      if (t < 0.48) {
        // Phase 1 — Wide Strike: stay wide open (0.92 -> 1.0 -> 0.95) with a slight
        // forward strike lunge while the fruit is sucked into the mouth.
        if (t < 0.24) eatOpen = 0.92 + (1.0 - 0.92) * (t / 0.24);
        else eatOpen = 1.0 + (0.95 - 1.0) * ((t - 0.24) / 0.24);
      } else if (t < 0.76) {
        // Phase 2 — Snappy Elastic Chomp: brisk crisp ease-in-out snap shut.
        const chompT = (t - 0.48) / 0.28;
        const e = chompT * chompT * (3 - 2 * chompT); // smoothstep ease-in-out
        eatOpen = 0.95 * (1 - e);
      } else {
        eatOpen = 0; // Phase 3 — throat gulp with mouth closed.
      }
    }

    // FIX (BUG B): jawOpen stays strictly normalized in [0..1] — NO double 0.62
    // multiplication choking the gape to 21 degrees! Real wide angles are applied below.
    const openAmt = Math.min(1, Math.max(approachOpen, eatOpen));

    if (!frozen && this.eatAnimT >= 0) {
      this.eatAnimT += dt / 0.42; // 0.42s total silky swallow cycle
    }

    // Gulped fruit: eases DEAD-CENTER through the open mouth gap between upper fangs
    // and pink lower jaw, straight into the dark-crimson throat — zero clipping.
    if (this._gulpGroup) {
      const t = this.eatAnimT;
      if (t >= 0 && t <= 0.56) {
        this._gulpGroup.visible = true;
        const g = Math.min(1, Math.max(0, t / 0.56));
        const ge = g * g * (3 - 2 * g); // smooth ease-in-out
        const fruitZ = 1.05 + (0.20 - 1.05) * ge;
        const fruitY = -0.24 + (-0.11 - (-0.24)) * ge;
        const fruitScale = 1.02 + (0.48 - 1.02) * ge;
        this._gulpGroup.position.set(0, fruitY, fruitZ);
        this._gulpGroup.scale.setScalar(fruitScale);
        this._gulpGroup.rotation.y = ge * 1.4; // slight spin as it enters the throat
      } else {
        this._gulpGroup.visible = false;
      }
    }

    // Pitch head UP (~25 deg upward rear), lift so the jaw never clips grass, and drop
    // the hinged lower jaw DOWN (~50 deg) => total wide viper strike gape ~75-78 degrees!
    const targetPitch = -0.44 * openAmt;
    this.head.rotation.x += (targetPitch - this.head.rotation.x) * Math.min(1, dt * 16);
    this.head.position.y = 0.40 + 0.18 * openAmt;

    // Smooth normalized jaw drive toward the wide-open target.
    this.jawOpen += (openAmt - this.jawOpen) * Math.min(1, dt * 14);
    this.jaw.rotation.x = this.jawOpen * 0.88; // ~50 deg downward drop

    // Hinged erecting fangs: hidden when closed (jawOpen < 0.08), visible and swinging
    // down/forward to striking angle as the mouth opens wide.
    if (this.jawOpen < 0.35) {
      for (const f of this.fangs) { f.visible = false; }
    } else {
      const ft = Math.min(1, Math.max(0, (this.jawOpen - 0.1) / 0.9)); // 0 at jawOpen=0.1, 1 at jawOpen=1.0
      const fangAngle = 0.20 + (-0.15 - 0.20) * ft; // 0.20 -> -0.15 as jawOpen goes 0.1 -> 1.0
      for (const f of this.fangs) {
        f.visible = true;
        f.rotation.x += (fangAngle - f.rotation.x) * Math.min(1, dt * 16);
      }
    }

    // Tactile chomp squash-and-stretch during the snappy snap-shut phase.
    if (this.eatAnimT >= 0.48 && this.eatAnimT <= 0.76) {
      const ct = (this.eatAnimT - 0.48) / 0.28;
      const chompEase = Math.sin(ct * Math.PI); // crisp pulse peaking mid-chomp
      this.head.scale.x *= (1 + 0.16 * chompEase);
      this.head.scale.y *= (1 - 0.12 * chompEase);
    } else if (this.eatAnimT >= 0 && this.eatAnimT < 0.48) {
      // Phase 1 forward strike lunge.
      this.head.scale.z *= 1.07;
    }

    // Animation complete: hide gulp mesh, reset eat state.
    if (this.eatAnimT > 1.0) {
      this.eatAnimT = -1;
      if (this._gulpGroup) this._gulpGroup.visible = false;
    }

    // Subtle head settle during Phase 3 throat gulp: gentle forward pitch pulse as the
    // bolus slides down, applied AFTER the wide-gape pitch so it reads on top.
    if (this.eatAnimT >= 0.76 && this.eatAnimT <= 1.0) {
      const st = (this.eatAnimT - 0.76) / 0.24;
      this.head.rotation.x += Math.sin(st * Math.PI) * 0.09; // swallow nod
    }

    this.tongueT += dt;
    const cyc = this.tongueT % 2.6;
    const ext = cyc < 0.5 ? Math.sin((cyc / 0.5) * Math.PI) : 0;
    const showTongue = ext > 0.03 && this.bite <= 0 && this.recoil <= 0 && this.eatAnimT < 0;
    this.tongue.visible = showTongue;
    if (showTongue) this.tongue.scale.set(1, 1, 0.25 + ext * 1.05);

    if (this.recoil > 0) {
      this.head.position.x += Math.sin(elapsed * 42) * 0.05 * this.recoil;
      this.head.position.z += Math.cos(elapsed * 37) * 0.05 * this.recoil;
    }
  }
}