// Serpent Grove 3D — renderer, sky, lighting, sunlit garden world & camera rig.
// Three.js r160 exact APIs: SRGBColorSpace output, ACES tone mapping, PMREM env.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { grassMaps, stoneMaps, barkMaps, applyAnisotropy } from './textures.js';

export const BOARD = 18;
export const HALF = BOARD / 2; // 9 — board spans [-9, 9]

export function cellToWorld(x, z, out = new THREE.Vector3()) {
  return out.set(x - HALF + 0.5, 0, z - HALF + 0.5);
}

const SUN_DIR = new THREE.Vector3(-0.52, 0.66, -0.54).normalize();

export class World {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    applyAnisotropy(this.renderer);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xcfe6da, 0.0065); // subtle depth air; portrait cams sit farther back

    this.camera = new THREE.PerspectiveCamera(44, 1, 0.1, 320);
    this.cameraTarget = new THREE.Vector3(0, 0, -0.4);
    this.cameraDir = new THREE.Vector3(0, 0.84, 0.55).normalize();

    this._envMap();
    this._sky();
    this._lights();
    this._board();
    this._walls();
    this._lanterns();
    this._terraceAndWater();
    this._garden();
    this._pollen();
    this._composer();

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
    });

    this.resize(window.innerWidth, window.innerHeight);
  }

  // ---- environment map (PMREM studio sun) ------------------------------------

  _envMap() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    const skyGeo = new THREE.SphereGeometry(50, 16, 12);
    const skyMat = new THREE.MeshBasicMaterial({ color: 0xbfe0f2, side: THREE.BackSide });
    envScene.add(new THREE.Mesh(skyGeo, skyMat));
    const panel = (color, w, h, pos) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
      m.position.copy(pos);
      m.lookAt(0, 0, 0);
      envScene.add(m);
      return m;
    };
    panel(0xffe3ae, 26, 18, new THREE.Vector3(-22, 26, -18)); // warm sun panel
    panel(0xbfe4ff, 30, 20, new THREE.Vector3(24, 14, 16)); // cool sky fill
    panel(0x9cc98a, 34, 34, new THREE.Vector3(0, -20, 0)); // mint ground bounce
    this.scene.environment = pmrem.fromScene(envScene, 0.04).texture;
    pmrem.dispose();
    skyGeo.dispose();
    skyMat.dispose();
    envScene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
  }

  // ---- sunlit sky dome shader --------------------------------------------------

  _sky() {
    const geo = new THREE.SphereGeometry(150, 32, 20);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { uSunDir: { value: SUN_DIR.clone() } },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, -0.1, 1.0);
          vec3 zenith = vec3(0.34, 0.60, 0.85);
          vec3 midSky = vec3(0.55, 0.79, 0.78);
          vec3 horizon = vec3(0.99, 0.84, 0.63);
          vec3 col = mix(horizon, midSky, smoothstep(-0.02, 0.16, h));
          col = mix(col, zenith, smoothstep(0.14, 0.62, h));
          float sun = max(dot(d, uSunDir), 0.0);
          col += vec3(1.0, 0.88, 0.62) * pow(sun, 420.0) * 1.35;
          col += vec3(1.0, 0.78, 0.48) * pow(sun, 20.0) * 0.34;
          float band = sin(d.x * 5.0 + d.z * 3.0 + 1.7) * 0.5 + 0.5;
          float wisp = smoothstep(0.72, 1.0, band) * smoothstep(0.04, 0.22, h) * (1.0 - smoothstep(0.24, 0.55, h));
          col += vec3(1.0, 0.97, 0.9) * wisp * 0.16;
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.sky = new THREE.Mesh(geo, mat);
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
  }

  // ---- three-point outdoor sun rig ---------------------------------------------

  _lights() {
    this.scene.add(new THREE.HemisphereLight(0xdff4ff, 0x3b5a34, 0.32));

    const sun = new THREE.DirectionalLight(0xfff1d0, 2.6);
    sun.position.copy(SUN_DIR).multiplyScalar(30);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.025;
    const fit = HALF + 4; // tightly fitted frustum for razor-sharp texels
    sun.shadow.camera.left = -fit;
    sun.shadow.camera.right = fit;
    sun.shadow.camera.top = fit;
    sun.shadow.camera.bottom = -fit;
    sun.shadow.camera.near = 8;
    sun.shadow.camera.far = 70;
    this.scene.add(sun);
    this.scene.add(sun.target);

    const rim = new THREE.DirectionalLight(0x88d4ff, 0.4);
    rim.position.set(14, 12, 16);
    this.scene.add(rim);
  }

  // ---- 18x18 mosaic playfield + foundation --------------------------------------

  _board() {
    const stone = stoneMaps();
    const foundation = new THREE.Mesh(
      new THREE.BoxGeometry(BOARD + 0.7, 0.58, BOARD + 0.7),
      new THREE.MeshStandardMaterial({ map: stone.map, bumpMap: stone.bumpMap, bumpScale: 0.04, roughness: 0.9, metalness: 0.02, envMapIntensity: 0.45 })
    );
    foundation.position.y = -0.31; // top at -0.02, strictly under tile tops at y=0
    foundation.receiveShadow = true;
    this.scene.add(foundation);

    const grass = grassMaps();
    const tileGeo = new THREE.BoxGeometry(0.98, 0.12, 0.98);
    const matLight = new THREE.MeshStandardMaterial({
      map: grass.map, bumpMap: grass.bumpMap, bumpScale: 0.03, roughnessMap: grass.roughnessMap,
      roughness: 0.88, metalness: 0.0, color: 0xffffff, envMapIntensity: 0.4,
    });
    const matDark = matLight.clone();
    matDark.color.set(0xc6d69c); // subtle alternating tone — readable, not glaring

    const light = [];
    const dark = [];
    const m = new THREE.Matrix4();
    for (let z = 0; z < BOARD; z++) {
      for (let x = 0; x < BOARD; x++) {
        const p = cellToWorld(x, z, new THREE.Vector3());
        m.makeTranslation(p.x, -0.06, p.z); // box top surface exactly y = 0.00
        ((x + z) % 2 === 0 ? light : dark).push(m.clone());
      }
    }
    const build = (mats, list) => {
      const im = new THREE.InstancedMesh(tileGeo, mats, list.length);
      list.forEach((mat4, i) => im.setMatrixAt(i, mat4));
      im.instanceMatrix.needsUpdate = true;
      im.receiveShadow = true;
      this.scene.add(im);
    };
    build(matLight, light);
    build(matDark, dark);
  }

  // ---- carved beveled border walls (strictly outside the board) ------------------

  _walls() {
    const stone = stoneMaps();
    // Tiled repeat so the long wall faces keep crisp stone grain instead of stretch.
    const wallMap = stone.map.clone();
    wallMap.wrapS = wallMap.wrapT = THREE.RepeatWrapping;
    wallMap.repeat.set(10, 1);
    wallMap.needsUpdate = true;
    const wallBump = stone.bumpMap.clone();
    wallBump.wrapS = wallBump.wrapT = THREE.RepeatWrapping;
    wallBump.repeat.set(10, 1);
    wallBump.needsUpdate = true;
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallMap, bumpMap: wallBump, bumpScale: 0.05, roughness: 0.86, metalness: 0.03, envMapIntensity: 0.45,
    });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xc8b489, roughness: 0.8, metalness: 0.03 });
    const inner = HALF + 0.06; // >= 0.04 margin so the snake never clips walls
    const thick = 0.78;
    const len = (inner + thick) * 2;
    const sides = [
      { pos: [0, 0, -(inner + thick / 2)], size: [len, 0.62, thick] },
      { pos: [0, 0, inner + thick / 2], size: [len, 0.62, thick] },
      { pos: [-(inner + thick / 2), 0, 0], size: [thick, 0.62, len - thick * 2] },
      { pos: [inner + thick / 2, 0, 0], size: [thick, 0.62, len - thick * 2] },
    ];
    for (const s of sides) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(...s.size), wallMat);
      wall.position.set(s.pos[0], 0.31, s.pos[2]);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.scene.add(wall);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(s.size[0] + 0.14, 0.1, s.size[2] + 0.14), capMat);
      cap.position.set(s.pos[0], 0.67, s.pos[2]);
      cap.castShadow = true;
      this.scene.add(cap);
    }
  }

  // ---- four warm corner lanterns --------------------------------------------------

  _lanterns() {
    const stone = stoneMaps();
    const baseMat = new THREE.MeshStandardMaterial({ map: stone.map, bumpMap: stone.bumpMap, bumpScale: 0.04, roughness: 0.85 });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0x3a2c18, emissive: 0xffc46a, emissiveIntensity: 3.4, roughness: 0.5,
    });
    this.lanternLights = [];
    const d = HALF + 1.9;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.28, 0.95), baseMat);
      base.position.y = 0.14;
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.95, 8), baseMat);
      pillar.position.y = 0.75;
      const chamber = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.52, 0.6), glowMat);
      chamber.position.y = 1.42;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.42, 4), baseMat);
      roof.position.y = 1.9;
      roof.rotation.y = Math.PI / 4;
      for (const m of [base, pillar, chamber, roof]) {
        m.castShadow = true;
        g.add(m);
      }
      const light = new THREE.PointLight(0xffb45e, 5.5, 7.5, 2);
      light.position.y = 1.42;
      g.add(light);
      this.lanternLights.push(light);
      g.position.set(sx * d, -0.45, sz * d);
      g.scale.setScalar(1.3);
      this.scene.add(g);
    }
  }

  // ---- stepped terrace, water moat -------------------------------------------------

  _terraceAndWater() {
    const stone = stoneMaps();
    const stepMat = new THREE.MeshStandardMaterial({ map: stone.map, bumpMap: stone.bumpMap, bumpScale: 0.04, roughness: 0.92 });
    const ring1 = new THREE.Mesh(new THREE.BoxGeometry(BOARD + 4.2, 0.3, BOARD + 4.2), stepMat);
    ring1.position.y = -0.36; // top -0.21
    ring1.receiveShadow = true;
    // (ring 2 omitted: the garden island below replaces it and avoids
    //  coplanar terrace/island tops that z-fight into stripes)
    this.scene.add(ring1);

    // Garden island disc so trees/rocks stand on solid mossy ground, not water.
    const island = new THREE.Mesh(
      new THREE.CylinderGeometry(24, 25.5, 0.34, 40),
      new THREE.MeshStandardMaterial({ color: 0x74914a, roughness: 0.95, envMapIntensity: 0.4 })
    );
    island.position.y = -0.62; // top at -0.45, flush with terrace ring 2
    island.receiveShadow = true;
    this.scene.add(island);

    const water = new THREE.Mesh(
      new THREE.CircleGeometry(85, 48),
      new THREE.MeshStandardMaterial({
        color: 0x1f7a72, roughness: 0.22, metalness: 0.35,
        envMapIntensity: 0.7,
      })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = -0.85;
    this.scene.add(water);
    this.water = water;
  }

  // ---- layered garden framing (south side kept low) --------------------------------

  _garden() {
    const bark = barkMaps();
    const trunkMat = new THREE.MeshStandardMaterial({ map: bark.map, roughness: 0.95 });
    const canopyMats = [0x4f8f3f, 0x63a84e, 0x3f7d3a].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.82, flatShading: true })
    );
    const blossomMat = new THREE.MeshStandardMaterial({ color: 0xe8a7c8, roughness: 0.75, flatShading: true });
    this.swayers = [];

    const tree = (x, z, s, blossom = false) => {
      const g = new THREE.Group();
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.14 * s, 0.9 * s, 0.06 * s),
        new THREE.Vector3(-0.1 * s, 1.8 * s, -0.05 * s),
      ]);
      const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.15 * s, 6), trunkMat);
      trunk.castShadow = true;
      g.add(trunk);
      const canopy = new THREE.Group();
      const blobs = 4 + Math.floor(Math.random() * 2);
      for (let i = 0; i < blobs; i++) {
        const r = (0.55 + Math.random() * 0.5) * s;
        const mat = blossom && i % 2 === 0 ? blossomMat : canopyMats[i % canopyMats.length];
        const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat);
        b.position.set((Math.random() - 0.5) * 1.1 * s, (1.9 + Math.random() * 0.9) * s, (Math.random() - 0.5) * 1.1 * s);
        b.castShadow = true;
        canopy.add(b);
      }
      g.add(canopy);
      g.userData.canopy = canopy;
      g.userData.phase = Math.random() * Math.PI * 2;
      this.swayers.push(g);
      g.position.set(x, -0.45, z);
      this.scene.add(g);
    };

    // Tall props strictly outside the perimeter; north/east/west only.
    tree(-13.5, -12.5, 1.5);
    tree(-7.5, -15.5, 1.2, true);
    tree(0.5, -14.5, 1.65);
    tree(8.5, -13.5, 1.3, true);
    tree(14.5, -8.5, 1.45);
    tree(13.5, 1.5, 1.2);
    tree(-14.5, -3.5, 1.35);
    tree(-13.0, 5.5, 1.1);

    // Mossy boulders (kept low near the south sightline).
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x8d9484, roughness: 0.95, flatShading: true });
    const rocks = [
      [-11.5, 9.5, 0.7], [11.8, 10.2, 0.55], [-12.5, -8.5, 0.9], [12.2, -9.5, 0.8],
      [4.5, 12.6, 0.45], [-5.5, 12.8, 0.4],
    ];
    for (const [x, z, s] of rocks) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
      rock.position.set(x, -0.45 + s * 0.4, z);
      rock.scale.y = 0.62;
      rock.rotation.set(Math.random(), Math.random() * Math.PI, Math.random() * 0.4);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.scene.add(rock);
    }

    // Low south-side ferns hugging the terrace (never block the bottom row).
    const fernMat = new THREE.MeshStandardMaterial({ color: 0x3e7a38, roughness: 0.9, flatShading: true });
    for (const [x, z] of [[-8.5, 11.6], [-4.2, 12.2], [3.8, 12.1], [8.6, 11.7], [0.2, 12.6]]) {
      const fern = new THREE.Group();
      for (let i = 0; i < 5; i++) {
        const blade = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.55 + Math.random() * 0.25, 5), fernMat);
        blade.position.set((Math.random() - 0.5) * 0.5, 0.24, (Math.random() - 0.5) * 0.5);
        blade.rotation.set((Math.random() - 0.5) * 0.5, 0, (Math.random() - 0.5) * 0.5);
        fern.add(blade);
      }
      fern.position.set(x, -0.42, z);
      this.scene.add(fern);
    }

    // Lotus pads + stepping stones floating on the moat (south side included — low).
    const padMat = new THREE.MeshStandardMaterial({ color: 0x3f7d3a, roughness: 0.7 });
    const flowerMat = new THREE.MeshStandardMaterial({ color: 0xf2b8cd, roughness: 0.6, emissive: 0x5a2438, emissiveIntensity: 0.25 });
    const pads = [[-25, 24], [26, 22], [-30, 10], [31, 7], [-28, -7], [29, -10], [-11, 28], [13, 28], [1, 31]];
    for (const [x, z] of pads) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.55 + Math.random() * 0.35, 0.6, 0.05, 12), padMat);
      pad.position.set(x, -0.8, z);
      this.scene.add(pad);
      if (Math.random() < 0.45) {
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.22, 6), flowerMat);
        fl.position.set(x + 0.2, -0.68, z - 0.1);
        this.scene.add(fl);
      }
    }
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xc4b391, roughness: 0.9 });
    for (const [x, z, y] of [[-2.5, 12.4, -0.5], [1.8, 13.6, -0.58], [-0.8, 15.0, -0.66], [2.6, 16.2, -0.72]]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.58, 0.12, 9), stoneMat);
      st.position.set(x, y, z);
      st.receiveShadow = true;
      this.scene.add(st);
    }
  }

  // ---- drifting golden pollen motes --------------------------------------------------

  _pollen() {
    const N = 130;
    const pos = new Float32Array(N * 3);
    this.pollenBase = new Float32Array(N * 3);
    this.pollenPhase = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const x = (Math.random() - 0.5) * 26;
      const y = 0.4 + Math.random() * 5.5;
      const z = (Math.random() - 0.5) * 26;
      pos.set([x, y, z], i * 3);
      this.pollenBase.set([x, y, z], i * 3);
      this.pollenPhase[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffd98a, size: 0.09, transparent: true, opacity: 0.65,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    });
    this.pollen = new THREE.Points(geo, mat);
    this.pollen.frustumCulled = false;
    this.scene.add(this.pollen);
  }

  // ---- composer: render -> subtle bloom -> output -------------------------------------

  _composer() {
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.3, 0.45, 0.88);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  // ---- responsive camera rig ------------------------------------------------------------

  resize(w, h) {
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    if (this.bloom) this.bloom.strength = w < 520 ? 0.2 : 0.3; // phone-size viewports haze less
    this.camera.aspect = w / h;
    this._frameCamera();
    this.camera.updateProjectionMatrix();
  }

  _frameCamera() {
    const aspect = this.camera.aspect;
    const portrait = aspect < 1.1;
    const halfFov = THREE.MathUtils.degToRad(this.camera.fov / 2);
    // Portrait phones zoom to the board width (D-pad lives below), desktop keeps the
    // generous lantern margin.
    const needHalfW = portrait ? 10.6 : 13.2;
    const needHalfH = portrait ? 12.0 : 11.1;
    const distW = needHalfW / (Math.tan(halfFov) * Math.min(1, aspect));
    const distH = needHalfH / Math.tan(halfFov);
    const dist = Math.max(distW, distH) * (portrait ? 1.02 : 1.0);
    // On portrait, aim south of center so the board sits above the mobile D-pad.
    this.cameraTarget.set(0, 0, portrait ? 4.0 : -0.4);
    this.camera.position.copy(this.cameraTarget).addScaledVector(this.cameraDir, dist);
    this.camera.lookAt(this.cameraTarget);
  }

  setCameraPreset(preset) {
    // Extended by later milestones (follow/closeup); default re-frames the board.
    if (preset === 'default') this._frameCamera();
  }

  // ---- per-frame animation -----------------------------------------------------------------

  update(dt, elapsed) {
    if (this.contextLost) return;
    for (const g of this.swayers) {
      const c = g.userData.canopy;
      c.rotation.z = Math.sin(elapsed * 0.9 + g.userData.phase) * 0.028;
      c.rotation.x = Math.cos(elapsed * 0.7 + g.userData.phase) * 0.02;
    }
    const lp = this.pollen.geometry.attributes.position;
    for (let i = 0; i < this.pollenPhase.length; i++) {
      const ph = this.pollenPhase[i];
      lp.array[i * 3] = this.pollenBase[i * 3] + Math.sin(elapsed * 0.35 + ph) * 0.9;
      lp.array[i * 3 + 1] = this.pollenBase[i * 3 + 1] + Math.sin(elapsed * 0.5 + ph * 1.7) * 0.45;
      lp.array[i * 3 + 2] = this.pollenBase[i * 3 + 2] + Math.cos(elapsed * 0.3 + ph) * 0.9;
    }
    lp.needsUpdate = true;
    for (let i = 0; i < this.lanternLights.length; i++) {
      this.lanternLights[i].intensity = 5.5 + Math.sin(elapsed * 6.5 + i * 2.1) * 0.55;
    }
    this.water.material.envMapIntensity = 0.7 + Math.sin(elapsed * 0.8) * 0.1;
  }

  render() {
    if (!this.contextLost) this.composer.render();
  }
}