// ——— CozyScape · 3D Three.js View 2 Woodland Campsite Renderer ————————————————
// Full-bleed 3/4 shader-lit Minecraft-style forest clearing with real-time
// shadows, flickering campfire & lantern lights, A-frame shelter, mossy log,
// cobblestone path, shimmering river, spruce forest, wildlife & weather.
// —————————————————————————————————————————————————————————————————————————————

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// ── Theme Configurations ────────────────────────────────────────────────────

const THEMES = {
  sunset: {
    skyTop: 0x1e1633,
    skyBot: 0xd97757,
    fogColor: 0x6b3e4e,
    fogDensity: 0.022,
    ambientColor: 0xffb38a,
    ambientIntensity: 0.55,
    sunColor: 0xff9a52,
    sunIntensity: 1.9,
    sunPos: new THREE.Vector3(-18, 12, -16),
    hemiSky: 0xffa07a,
    hemiGround: 0x263820,
    starOpacity: 0.35,
    moonVisible: false,
    cloudOpacity: 0.55,
    cloudColor: 0xffd2b3,
    waterColor: 0x2d6a8e,
  },
  night: {
    skyTop: 0x040914,
    skyBot: 0x102240,
    fogColor: 0x091426,
    fogDensity: 0.026,
    ambientColor: 0x4b6b9e,
    ambientIntensity: 0.42,
    sunColor: 0x8fb8ff,
    sunIntensity: 0.85,
    sunPos: new THREE.Vector3(16, 20, -14),
    hemiSky: 0x264473,
    hemiGround: 0x0e1f12,
    starOpacity: 0.95,
    moonVisible: true,
    cloudOpacity: 0.22,
    cloudColor: 0x284066,
    waterColor: 0x133b5c,
  },
  day: {
    skyTop: 0x4da6e8,
    skyBot: 0xb6e6ff,
    fogColor: 0x9bd7f5,
    fogDensity: 0.015,
    ambientColor: 0xffffff,
    ambientIntensity: 0.72,
    sunColor: 0xfff6dd,
    sunIntensity: 2.1,
    sunPos: new THREE.Vector3(16, 24, 12),
    hemiSky: 0x99ddff,
    hemiGround: 0x3b6e33,
    starOpacity: 0.0,
    moonVisible: false,
    cloudOpacity: 0.88,
    cloudColor: 0xffffff,
    waterColor: 0x3498db,
  },
};

// ── Helper: Voxel Box Builder ───────────────────────────────────────────────

function makeBox(w, h, d, color, castShadow = true, receiveShadow = true) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.88,
    metalness: 0.04,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}

function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── SceneRenderer ───────────────────────────────────────────────────────────

class SceneRenderer {
  constructor() {
    this.canvas = null;
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.controls = null;

    this.theme = 'sunset';
    this.activeElements = {};
    this.elementFrequency = {};
    this.animFrameId = null;
    this.targetFPS = 60;
    this.lastFrameTime = 0;

    // Anchor positions in 3D world space for click hit-testing
    this._anchors = {};
    this._trees = [];
    this._clouds = [];
    this._waterTiles = [];
    this._waterLines = [];
    this._riverSurface = null;
    this._riverBed = null;
    this._flames = [];
    this._smoke = [];
    this._embers = [];
    this._fireflies = [];
    this._rain = null;
    this._birds = [];
    this._musicNotes = [];

    this._owl = { group: null, eyeL: null, eyeR: null, blinkTimer: 0, isBlinking: false };
    this._lightning = { alpha: 0, cooldown: 3000 };

    this._renderBound = this._render.bind(this);
  }

  // ── Public API ──────────────────────────────────────────────────────────

  init(canvasElement) {
    this.canvas = canvasElement;
    const parent = this.canvas.parentElement || document.body;
    const w = parent.clientWidth || window.innerWidth;
    const h = parent.clientHeight || window.innerHeight;

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(w, h, false);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    // Scene & Camera (View 2 3/4 cozy campsite angle)
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(THEMES.sunset.fogColor, THEMES.sunset.fogDensity);

    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 160);
    this.camera.position.set(10.5, 7.6, 12.2);

    // Smooth damped OrbitControls
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.target.set(0, 1.1, -0.5);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.maxPolarAngle = Math.PI * 0.46;
    this.controls.minPolarAngle = Math.PI * 0.15;
    this.controls.minDistance = 7;
    this.controls.maxDistance = 26;
    this.controls.enablePan = false;
    this.controls.update();

    this._buildSky();
    this._buildLights();
    this._buildTerrain();
    this._buildCamp();
    this._buildForest();
    this._buildWeatherAndWildlife();

    this.setTheme(this.theme);
    this.lastFrameTime = performance.now();
    this.animFrameId = requestAnimationFrame(this._renderBound);
  }

  resize() {
    if (!this.renderer || !this.camera || !this.canvas) return;
    const parent = this.canvas.parentElement || document.body;
    const w = parent.clientWidth || window.innerWidth;
    const h = parent.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  setTheme(theme) {
    this.theme = theme;
    const cfg = THEMES[theme] || THEMES.sunset;
    if (!this.scene) return;

    this.scene.fog.color.setHex(cfg.fogColor);
    this.scene.fog.density = cfg.fogDensity;

    if (this._skyMat) {
      this._skyMat.uniforms.topColor.value.setHex(cfg.skyTop);
      this._skyMat.uniforms.bottomColor.value.setHex(cfg.skyBot);
    }
    if (this._ambientLight) {
      this._ambientLight.color.setHex(cfg.ambientColor);
      this._ambientLight.intensity = cfg.ambientIntensity;
    }
    if (this._hemiLight) {
      this._hemiLight.color.setHex(cfg.hemiSky);
      this._hemiLight.groundColor.setHex(cfg.hemiGround);
    }
    if (this._sunLight) {
      this._sunLight.color.setHex(cfg.sunColor);
      this._sunLight.intensity = cfg.sunIntensity;
      this._sunLight.position.copy(cfg.sunPos);
    }
    if (this._starsMat) {
      this._starsMat.opacity = cfg.starOpacity;
    }
    if (this._moonMesh) {
      this._moonMesh.visible = cfg.moonVisible;
    }
    for (const c of this._clouds) {
      c.material.opacity = cfg.cloudOpacity;
      c.material.color.setHex(cfg.cloudColor);
    }
    for (const wt of this._waterTiles) {
      wt.mesh.material.color.setHex(cfg.waterColor);
    }
    if (this._riverSurface) {
      this._riverSurface.material.color.setHex(cfg.waterColor);
    }
    if (this._riverBed) {
      const bedColors = { sunset: 0x163852, night: 0x091d30, day: 0x1c5a85 };
      this._riverBed.material.color.setHex(bedColors[theme] || 0x163852);
    }
  }

  activateElement(id) {
    this.activeElements[id] = true;
    if (id === 'campfire' && this._fireLight) {
      this._fireLight.visible = true;
      for (const f of this._flames) f.visible = true;
    }
    if (id === 'radio' && this._radioLed) {
      this._radioLed.material.emissiveIntensity = 2.0;
    }
    if (id === 'owl' && this._owl.group) {
      this._owl.group.visible = true;
    }
    if (id === 'birds') {
      for (const b of this._birds) b.mesh.visible = true;
    }
    if (id === 'insects') {
      for (const f of this._fireflies) f.mesh.visible = true;
    }
    if (id === 'rain' && this._rain) {
      this._rain.visible = true;
    }
  }

  deactivateElement(id) {
    this.activeElements[id] = false;
    if (id === 'campfire' && this._fireLight) {
      this._fireLight.visible = false;
      for (const f of this._flames) f.visible = false;
    }
    if (id === 'radio' && this._radioLed) {
      this._radioLed.material.emissiveIntensity = 0.0;
    }
    if (id === 'owl' && this._owl.group) {
      this._owl.group.visible = false;
    }
    if (id === 'birds') {
      for (const b of this._birds) b.mesh.visible = false;
    }
    if (id === 'insects') {
      for (const f of this._fireflies) f.mesh.visible = false;
    }
    if (id === 'rain' && this._rain) {
      this._rain.visible = false;
    }
  }

  getElementBounds(id) {
    const anchor = this._anchors[id];
    if (!anchor || !this.camera || !this.canvas) return null;

    const v = anchor.pos.clone().project(this.camera);
    if (v.z > 1) return null; // behind camera

    const rect = this.canvas.getBoundingClientRect();
    const x = (v.x * 0.5 + 0.5) * rect.width;
    const y = (-v.y * 0.5 + 0.5) * rect.height;
    const r = anchor.radius || 44;

    return { x: x - r, y: y - r, w: r * 2, h: r * 2 };
  }

  setTargetFPS(fps) {
    this.targetFPS = fps;
  }

  setElementFrequency(id, value) {
    this.elementFrequency[id] = value;
  }

  // ── Sky & Lighting ──────────────────────────────────────────────────────

  _buildSky() {
    // Gradient Sky Dome
    const skyGeo = new THREE.SphereGeometry(90, 24, 16);
    this._skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(THEMES.sunset.skyTop) },
        bottomColor: { value: new THREE.Color(THEMES.sunset.skyBot) },
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPosition;
        void main() {
          float h = normalize(vWorldPosition).y;
          gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h, 0.0), 0.65), 0.0)), 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(skyGeo, this._skyMat));

    // Stars
    const rng = mulberry32(99);
    const starPts = [];
    for (let i = 0; i < 320; i++) {
      const theta = rng() * Math.PI * 2;
      const phi = rng() * Math.PI * 0.44;
      const r = 72;
      starPts.push(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi) + 4,
        r * Math.sin(phi) * Math.sin(theta)
      );
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPts, 3));
    this._starsMat = new THREE.PointsMaterial({
      color: 0xfef3c7,
      size: 0.45,
      transparent: true,
      opacity: 0.35,
    });
    this.scene.add(new THREE.Points(starGeo, this._starsMat));

    // Moon
    const moonGeo = new THREE.BoxGeometry(3.2, 3.2, 0.5);
    const moonMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    this._moonMesh = new THREE.Mesh(moonGeo, moonMat);
    this._moonMesh.position.set(22, 26, -32);
    this._moonMesh.lookAt(0, 0, 0);
    this._moonMesh.visible = false;
    this.scene.add(this._moonMesh);

    // Blocky Minecraft Clouds
    for (let i = 0; i < 8; i++) {
      const w = 5 + rng() * 6;
      const d = 3 + rng() * 3;
      const cGeo = new THREE.BoxGeometry(w, 0.9, d);
      const cMat = new THREE.MeshBasicMaterial({
        color: 0xffd2b3,
        transparent: true,
        opacity: 0.55,
      });
      const cloud = new THREE.Mesh(cGeo, cMat);
      cloud.position.set(-35 + rng() * 70, 15 + rng() * 6, -28 + rng() * 32);
      cloud.userData.speed = 0.004 + rng() * 0.005;
      this.scene.add(cloud);
      this._clouds.push(cloud);
    }
  }

  _buildLights() {
    this._ambientLight = new THREE.AmbientLight(0xffb38a, 0.55);
    this.scene.add(this._ambientLight);

    this._hemiLight = new THREE.HemisphereLight(0xffa07a, 0x263820, 0.45);
    this.scene.add(this._hemiLight);

    this._sunLight = new THREE.DirectionalLight(0xff9a52, 1.9);
    this._sunLight.position.set(-18, 12, -16);
    this._sunLight.castShadow = true;
    this._sunLight.shadow.mapSize.width = 2048;
    this._sunLight.shadow.mapSize.height = 2048;
    this._sunLight.shadow.camera.near = 1;
    this._sunLight.shadow.camera.far = 65;
    const d = 18;
    this._sunLight.shadow.camera.left = -d;
    this._sunLight.shadow.camera.right = d;
    this._sunLight.shadow.camera.top = d;
    this._sunLight.shadow.camera.bottom = -d;
    this._sunLight.shadow.bias = -0.0005;
    this.scene.add(this._sunLight);

    // Lightning flash light
    this._lightningLight = new THREE.DirectionalLight(0xdbeafe, 0);
    this._lightningLight.position.set(10, 25, -10);
    this.scene.add(this._lightningLight);
  }

  // ── Terrain & River (View 2 Layout) ─────────────────────────────────────

  _buildTerrain() {
    const rng = mulberry32(42);
    const grassColors = [0x4c8a38, 0x55963e, 0x427c30, 0x5ca144];
    const pathColors = [0x8b6a47, 0x7a5c3d, 0x6f7580];

    // Base ground planes split around the river channel (z = -8.5..-5.5) so green never pokes through
    const groundFront = makeBox(90, 1, 50.5, 0x3b6e2c, false, true);
    groundFront.position.set(0, -0.5, 19.75);
    this.scene.add(groundFront);

    const groundBack = makeBox(90, 1, 36.5, 0x3b6e2c, false, true);
    groundBack.position.set(0, -0.5, -26.75);
    this.scene.add(groundBack);

    // Continuous deep-blue riverbed & water surface spanning horizon-to-horizon
    this._riverBed = makeBox(90, 0.8, 3.2, 0x163852, false, true);
    this._riverBed.position.set(0, -0.58, -7);
    this.scene.add(this._riverBed);

    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x2d6a8e,
      roughness: 0.14,
      metalness: 0.25,
      transparent: true,
      opacity: 0.88,
    });
    this._riverSurface = new THREE.Mesh(new THREE.BoxGeometry(90, 0.22, 3.0), waterMat);
    this._riverSurface.position.set(0, -0.14, -7);
    this._riverSurface.receiveShadow = true;
    this.scene.add(this._riverSurface);

    // Flowing wave / current lines gliding along the river
    for (let i = 0; i < 32; i++) {
      const len = 0.9 + rng() * 1.4;
      const lineMat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xe0f2fe : 0x7dd3fc,
        transparent: true,
        opacity: 0.55,
      });
      const line = new THREE.Mesh(new THREE.BoxGeometry(len, 0.025, 0.08), lineMat);
      const lx = -22 + rng() * 44;
      const lz = -8.25 + rng() * 2.5;
      line.position.set(lx, -0.015, lz);
      line.userData = {
        speed: 0.0018 + rng() * 0.0022,
        baseOpacity: 0.35 + rng() * 0.35,
        phase: rng() * Math.PI * 2,
      };
      this.scene.add(line);
      this._waterLines.push(line);
    }

    // Detailed voxel tiles in the clearing (-11..11)
    for (let x = -11; x <= 11; x++) {
      for (let z = -11; z <= 11; z++) {
        // River channel along z = -8..-6 is already solid blue above
        if (z >= -8 && z <= -6) {
          continue;
        }

        // Winding cobblestone & dirt path from front-right (x=4,z=7) to camp (0,0) to river bridge (0,-5)
        const onPath =
          (Math.abs(x - 0) <= 1 && z >= -5 && z <= 1) ||
          (Math.abs(x - z * 0.45) < 1.1 && z > 1 && z <= 8);

        if (onPath) {
          const col = pathColors[Math.floor(rng() * pathColors.length)];
          const tile = makeBox(0.98, 0.14, 0.98, col, false, true);
          tile.position.set(x, 0.02, z);
          this.scene.add(tile);
        } else {
          // Subtle voxel grass variation
          const col = grassColors[Math.floor(rng() * grassColors.length)];
          const h = 0.08 + (rng() < 0.15 ? 0.12 : 0);
          const tile = makeBox(1, h, 1, col, false, true);
          tile.position.set(x, h * 0.5 - 0.02, z);
          this.scene.add(tile);

          // Wildflowers & tall grass tufts
          if (rng() < 0.12 && (Math.abs(x) > 3 || Math.abs(z) > 3)) {
            const stem = makeBox(0.08, 0.28, 0.08, 0x3f8f29, false, false);
            stem.position.set(x + (rng() - 0.5) * 0.4, 0.18, z + (rng() - 0.5) * 0.4);
            this.scene.add(stem);
            if (rng() < 0.5) {
              const petal = makeBox(0.16, 0.12, 0.16, rng() < 0.5 ? 0xfacc15 : 0xf472b6, false, false);
              petal.position.set(stem.position.x, 0.34, stem.position.z);
              this.scene.add(petal);
            }
          }
        }
      }
    }

    // Distant rolling hills beyond the river (z = -18..-32)
    for (let x = -28; x <= 28; x += 4) {
      for (let z = -18; z >= -30; z -= 4) {
        const h = 1.5 + Math.abs(Math.sin(x * 0.2 + z * 0.15)) * 3.5;
        const hill = makeBox(4, h, 4, 0x356428, false, true);
        hill.position.set(x, h * 0.5 - 0.2, z);
        this.scene.add(hill);
      }
    }

    // Wooden plank bridge across river at x = -1..1, z = -8..-6
    for (let z = -8; z <= -6; z += 0.65) {
      const plank = makeBox(2.2, 0.14, 0.5, 0x8f6236, true, true);
      plank.position.set(0, 0.15, z);
      this.scene.add(plank);
    }

    this._anchors.river = { pos: new THREE.Vector3(0, 0.2, -7), radius: 75 };
  }

  // ── Campsite Props (View 2: A-frame shelter, campfire, mossy log, person, radio) ──

  _buildCamp() {
    // 1. Stone-ringed Campfire at (0, 0, 0.5)
    const fireGroup = new THREE.Group();
    fireGroup.position.set(0, 0, 0.5);

    const ringOffsets = [
      [-0.75, 0], [0.75, 0], [0, -0.75], [0, 0.75],
      [-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55],
    ];
    for (const [ox, oz] of ringOffsets) {
      const stone = makeBox(0.42, 0.26, 0.42, 0x6b7280);
      stone.position.set(ox, 0.13, oz);
      fireGroup.add(stone);
    }

    // Crossed firewood logs
    const log1 = makeBox(1.1, 0.22, 0.24, 0x5c3a21);
    log1.position.set(0, 0.18, 0);
    log1.rotation.y = Math.PI * 0.25;
    fireGroup.add(log1);

    const log2 = makeBox(1.1, 0.22, 0.24, 0x4a2e1a);
    log2.position.set(0, 0.22, 0);
    log2.rotation.y = -Math.PI * 0.25;
    fireGroup.add(log2);

    // Flame voxels (hidden until campfire active)
    const flameColors = [0xff5500, 0xff9900, 0xffdd44];
    for (let i = 0; i < 3; i++) {
      const s = 0.45 - i * 0.11;
      const fMat = new THREE.MeshBasicMaterial({ color: flameColors[i] });
      const flame = new THREE.Mesh(new THREE.BoxGeometry(s, s * 1.4, s), fMat);
      flame.position.set(0, 0.42 + i * 0.12, 0);
      flame.visible = false;
      fireGroup.add(flame);
      this._flames.push(flame);
    }

    // Warm flickering PointLight
    this._fireLight = new THREE.PointLight(0xff8822, 3.8, 12, 1.6);
    this._fireLight.position.set(0, 0.9, 0);
    this._fireLight.castShadow = true;
    this._fireLight.visible = false;
    fireGroup.add(this._fireLight);

    this.scene.add(fireGroup);
    this._anchors.campfire = { pos: new THREE.Vector3(0, 0.5, 0.5), radius: 52 };

    // 2. Cozy A-Frame Oak Shelter at (-2.8, 0, -2.5) (View 2 centerpiece!)
    const tent = new THREE.Group();
    tent.position.set(-3.0, 0, -2.6);
    tent.rotation.y = 0.28;

    // Floor planks
    const floor = makeBox(2.8, 0.15, 3.2, 0x8f6236);
    floor.position.set(0, 0.08, 0);
    tent.add(floor);

    // Stepped A-frame roof walls
    for (let step = 0; step < 4; step++) {
      const y = 0.4 + step * 0.48;
      const offset = 1.15 - step * 0.34;
      const plankL = makeBox(0.45, 0.5, 3.3, step % 2 === 0 ? 0x9c6c3e : 0x875a31);
      plankL.position.set(-offset, y, 0);
      tent.add(plankL);

      const plankR = makeBox(0.45, 0.5, 3.3, step % 2 === 0 ? 0x9c6c3e : 0x875a31);
      plankR.position.set(offset, y, 0);
      tent.add(plankR);
    }
    // Ridge beam
    const ridge = makeBox(0.5, 0.4, 3.5, 0x5c3a21);
    ridge.position.set(0, 2.25, 0);
    tent.add(ridge);

    // Sleeping bedroll inside tent
    const bed = makeBox(1.1, 0.25, 2.0, 0xb91c1c);
    bed.position.set(0, 0.28, -0.2);
    tent.add(bed);
    const pillow = makeBox(0.9, 0.16, 0.45, 0xf1f5f9);
    pillow.position.set(0, 0.42, -0.9);
    tent.add(pillow);

    this.scene.add(tent);

    // 3. Fallen Mossy Log + Glowing Lantern at (-1.8, 0, 1.9) (View 2)
    const logGroup = new THREE.Group();
    logGroup.position.set(-1.9, 0, 1.8);
    logGroup.rotation.y = -0.3;

    const mossyLog = makeBox(2.4, 0.55, 0.65, 0x543822);
    mossyLog.position.set(0, 0.28, 0);
    logGroup.add(mossyLog);

    const moss = makeBox(0.9, 0.08, 0.5, 0x4d8c38);
    moss.position.set(-0.4, 0.58, 0);
    logGroup.add(moss);

    // Lantern
    const lanternFrame = makeBox(0.32, 0.42, 0.32, 0x374151);
    lanternFrame.position.set(0.65, 0.76, 0);
    logGroup.add(lanternFrame);

    const lanternCore = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.26, 0.22),
      new THREE.MeshStandardMaterial({
        color: 0xffd166,
        emissive: 0xffa62b,
        emissiveIntensity: 2.2,
      })
    );
    lanternCore.position.set(0.65, 0.76, 0);
    logGroup.add(lanternCore);

    const lanternLight = new THREE.PointLight(0xffb347, 1.6, 6);
    lanternLight.position.set(0.65, 1.05, 0);
    logGroup.add(lanternLight);

    this.scene.add(logGroup);

    // 4. Oak Bench + Sitting Character + Jukebox/Radio at (2.1, 0, 0.3)
    const bench = makeBox(0.85, 0.4, 2.2, 0x9c6c3e);
    bench.position.set(2.1, 0.2, 0.4);
    this.scene.add(bench);

    const person = new THREE.Group();
    person.position.set(2.05, 0.4, 0.0);
    person.rotation.y = -Math.PI * 0.5;

    const legs = makeBox(0.45, 0.26, 0.55, 0x2b3e5c);
    legs.position.set(0, 0.12, 0.15);
    person.add(legs);

    const torso = makeBox(0.48, 0.58, 0.32, 0x3b6ea5);
    torso.position.set(0, 0.48, 0);
    person.add(torso);

    this._personHead = makeBox(0.42, 0.42, 0.42, 0xd4a373);
    this._personHead.position.set(0, 0.98, 0);
    person.add(this._personHead);

    const hair = makeBox(0.45, 0.14, 0.45, 0x362114);
    hair.position.set(0, 1.18, 0);
    person.add(hair);

    this.scene.add(person);

    // Jukebox / Radio beside person
    const radioGroup = new THREE.Group();
    radioGroup.position.set(2.1, 0.4, 1.15);

    const radioBody = makeBox(0.5, 0.5, 0.42, 0x3f4654);
    radioBody.position.set(0, 0.25, 0);
    radioGroup.add(radioBody);

    const antenna = makeBox(0.05, 0.42, 0.05, 0x9ca3af);
    antenna.position.set(0.15, 0.65, -0.1);
    radioGroup.add(antenna);

    this._radioLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.12, 0.06),
      new THREE.MeshStandardMaterial({
        color: 0x4ade80,
        emissive: 0x22c55e,
        emissiveIntensity: 0.0,
      })
    );
    this._radioLed.position.set(-0.24, 0.32, 0);
    radioGroup.add(this._radioLed);

    this.scene.add(radioGroup);
    this._anchors.radio = { pos: new THREE.Vector3(2.1, 0.7, 1.15), radius: 44 };
  }

  // ── Spruce Forest ───────────────────────────────────────────────────────

  _buildForest() {
    const rng = mulberry32(108);
    const treeCoords = [
      [-6.5, -3.5, 1.1], [-8.5, -1.0, 1.3], [-7.5, 2.5, 1.0], [-9.2, 5.5, 1.2],
      [-5.5, -10.5, 1.4], [-1.5, -11.2, 1.2], [3.5, -10.8, 1.35], [7.5, -10.2, 1.2],
      [6.8, -3.2, 1.15], [8.5, 0.5, 1.3], [7.2, 4.0, 1.05], [9.5, 6.8, 1.25],
      [-11.5, -5.0, 1.3], [11.2, -5.0, 1.35], [-12.0, 2.0, 1.4], [12.0, 2.5, 1.3],
    ];

    for (let i = 0; i < treeCoords.length; i++) {
      const [tx, tz, scale] = treeCoords[i];
      const tree = new THREE.Group();
      tree.position.set(tx, 0, tz);

      const trunk = makeBox(0.65 * scale, 2.6 * scale, 0.65 * scale, 0x4a2f1b);
      trunk.position.y = 1.3 * scale;
      tree.add(trunk);

      const canopy = new THREE.Group();
      const tiers = [
        { y: 2.3, w: 2.8, h: 1.1, col: 0x1e4d26 },
        { y: 3.3, w: 2.2, h: 1.0, col: 0x255e2e },
        { y: 4.2, w: 1.5, h: 0.9, col: 0x2c6e36 },
        { y: 5.0, w: 0.85, h: 0.8, col: 0x337d3e },
      ];
      for (const tr of tiers) {
        const leaves = makeBox(tr.w * scale, tr.h * scale, tr.w * scale, tr.col);
        leaves.position.y = tr.y * scale;
        canopy.add(leaves);
      }
      tree.add(canopy);
      tree.userData.canopy = canopy;
      tree.userData.phase = rng() * Math.PI * 2;

      this.scene.add(tree);
      this._trees.push(tree);
    }

    this._anchors.wind = { pos: new THREE.Vector3(-7.5, 2.5, 2.5), radius: 55 };
  }

  // ── Weather & Wildlife ──────────────────────────────────────────────────

  _buildWeatherAndWildlife() {
    const rng = mulberry32(777);

    // 1. Owl perched on tree #0
    const owlGroup = new THREE.Group();
    owlGroup.position.set(-6.5, 3.2, -2.1);
    owlGroup.add(makeBox(0.45, 0.55, 0.45, 0x5c3d24));
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    this._owl.eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), eyeMat);
    this._owl.eyeL.position.set(-0.1, 0.1, 0.24);
    this._owl.eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), eyeMat);
    this._owl.eyeR.position.set(0.1, 0.1, 0.24);
    owlGroup.add(this._owl.eyeL, this._owl.eyeR);
    owlGroup.visible = false;
    this.scene.add(owlGroup);
    this._owl.group = owlGroup;
    this._anchors.owl = { pos: owlGroup.position.clone(), radius: 40 };

    // 2. Birds
    for (let i = 0; i < 5; i++) {
      const bird = makeBox(0.22, 0.18, 0.28, i % 2 === 0 ? 0xef4444 : 0x38bdf8);
      const t = this._trees[i * 2];
      bird.position.set(t.position.x, 4.5, t.position.z);
      bird.visible = false;
      this.scene.add(bird);
      this._birds.push({
        mesh: bird,
        timer: rng() * 3000,
        flying: false,
        progress: 0,
        start: bird.position.clone(),
        end: bird.position.clone(),
      });
    }
    this._anchors.birds = { pos: new THREE.Vector3(6.8, 4.2, -3.2), radius: 50 };

    // 4. Fireflies (Insects)
    for (let i = 0; i < 28; i++) {
      const ff = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.1, 0.1),
        new THREE.MeshBasicMaterial({ color: 0xd9f99d, transparent: true, opacity: 0.9 })
      );
      ff.position.set((rng() - 0.5) * 14, 0.6 + rng() * 2.4, (rng() - 0.5) * 12);
      ff.userData = {
        base: ff.position.clone(),
        phase: rng() * Math.PI * 2,
        speed: 0.7 + rng() * 0.8,
      };
      ff.visible = false;
      this.scene.add(ff);
      this._fireflies.push({ mesh: ff });
    }
    this._anchors.insects = { pos: new THREE.Vector3(0, 1.2, 2.5), radius: 60 };

    // 5. 3D Rain Particles
    const rainCount = 700;
    const rainPositions = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const rx = (rng() - 0.5) * 26;
      const ry = rng() * 16;
      const rz = (rng() - 0.5) * 26;
      rainPositions[i * 6 + 0] = rx;
      rainPositions[i * 6 + 1] = ry;
      rainPositions[i * 6 + 2] = rz;
      rainPositions[i * 6 + 3] = rx - 0.08;
      rainPositions[i * 6 + 4] = ry - 0.55;
      rainPositions[i * 6 + 5] = rz;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.45,
    });
    this._rain = new THREE.LineSegments(rainGeo, rainMat);
    this._rain.visible = false;
    this.scene.add(this._rain);
    this._anchors.rain = { pos: new THREE.Vector3(0, 6, -4), radius: 70 };
    this._anchors.thunder = { pos: new THREE.Vector3(0, 8, -8), radius: 70 };
  }

  // ── Animation Loop ──────────────────────────────────────────────────────

  _render(timestamp) {
    this.animFrameId = requestAnimationFrame(this._renderBound);

    const minInterval = 1000 / this.targetFPS;
    if (timestamp - this.lastFrameTime < minInterval) return;
    const dt = Math.min(50, timestamp - this.lastFrameTime);
    this.lastFrameTime = timestamp;

    // 1. Clouds
    for (const c of this._clouds) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 42) c.position.x = -42;
    }

    // 2. River flowing wave lines
    const riverFast = !!this.activeElements.river;
    const speedMult = riverFast ? 2.1 : 1.0;
    for (const line of this._waterLines) {
      line.position.x += line.userData.speed * speedMult * dt;
      if (line.position.x > 24) line.position.x = -24;
      const shimmer = 0.75 + 0.25 * Math.sin(timestamp * 0.004 + line.userData.phase);
      line.material.opacity = line.userData.baseOpacity * (riverFast ? 1.25 : 0.85) * shimmer;
    }

    // 3. Campfire flames, light, smoke, embers
    if (this.activeElements.campfire) {
      const flick = Math.sin(timestamp * 0.018) * 0.14 + Math.cos(timestamp * 0.031) * 0.08;
      this._fireLight.intensity = 3.6 + flick * 2.5;
      this._flames.forEach((f, idx) => {
        f.scale.y = 1 + Math.sin(timestamp * 0.016 + idx) * 0.25;
        f.rotation.y += dt * 0.003;
      });

      // Smoke puffs
      if (this._smoke.length < 10 && Math.random() < 0.05) {
        const sMesh = makeBox(0.32, 0.32, 0.32, 0xe2e8f0, false, false);
        sMesh.material.transparent = true;
        sMesh.material.opacity = 0.45;
        sMesh.position.set((Math.random() - 0.5) * 0.25, 0.9, 0.5 + (Math.random() - 0.5) * 0.25);
        this.scene.add(sMesh);
        this._smoke.push({ mesh: sMesh, life: 2400, max: 2400 });
      }

      // Embers
      if (this._embers.length < 20 && Math.random() < 0.22) {
        const eMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, 0.08, 0.08),
          new THREE.MeshBasicMaterial({ color: 0xff9900 })
        );
        eMesh.position.set((Math.random() - 0.5) * 0.5, 0.7, 0.5 + (Math.random() - 0.5) * 0.5);
        this.scene.add(eMesh);
        this._embers.push({ mesh: eMesh, life: 1400, max: 1400, vx: (Math.random() - 0.5) * 0.001 });
      }
    }

    for (let i = this._smoke.length - 1; i >= 0; i--) {
      const s = this._smoke[i];
      s.mesh.position.y += dt * 0.0014;
      s.mesh.position.x += Math.sin(timestamp * 0.002 + i) * 0.002;
      s.mesh.scale.addScalar(dt * 0.0003);
      s.life -= dt;
      s.mesh.material.opacity = Math.max(0, (s.life / s.max) * 0.42);
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this._smoke.splice(i, 1);
      }
    }

    for (let i = this._embers.length - 1; i >= 0; i--) {
      const e = this._embers[i];
      e.mesh.position.y += dt * 0.0022;
      e.mesh.position.x += e.vx * dt;
      e.life -= dt;
      if (e.life <= 0) {
        this.scene.remove(e.mesh);
        this._embers.splice(i, 1);
      }
    }

    // 4. Person subtle music bob
    if (this._personHead) {
      this._personHead.position.y = 0.98 + (this.activeElements.radio ? Math.sin(timestamp * 0.006) * 0.04 : 0);
    }

    // 5. Wind tree sway
    const windAmt = this.activeElements.wind ? 0.045 : 0.008;
    for (const t of this._trees) {
      t.userData.canopy.rotation.z = Math.sin(timestamp * 0.0018 + t.userData.phase) * windAmt;
    }

    // 6. Owl blink
    if (this.activeElements.owl && this._owl.group) {
      this._owl.blinkTimer -= dt;
      if (this._owl.blinkTimer <= 0) {
        this._owl.isBlinking = !this._owl.isBlinking;
        this._owl.eyeL.visible = !this._owl.isBlinking;
        this._owl.eyeR.visible = !this._owl.isBlinking;
        this._owl.blinkTimer = this._owl.isBlinking ? 160 : 2200 + Math.random() * 3500;
      }
    }

    // 7. Fireflies
    if (this.activeElements.insects) {
      for (const f of this._fireflies) {
        const u = f.mesh.userData;
        const t = timestamp * 0.001 * u.speed;
        f.mesh.position.x = u.base.x + Math.sin(t + u.phase) * 0.8;
        f.mesh.position.y = u.base.y + Math.sin(t * 1.4 + u.phase) * 0.35;
        f.mesh.material.opacity = 0.25 + 0.75 * Math.max(0, Math.sin(t * 2.5 + u.phase));
      }
    }

    // 9. Birds
    if (this.activeElements.birds) {
      for (const b of this._birds) {
        b.timer -= dt;
        if (!b.flying && b.timer <= 0) {
          const targetTree = this._trees[Math.floor(Math.random() * this._trees.length)];
          b.flying = true;
          b.progress = 0;
          b.start.copy(b.mesh.position);
          b.end.set(targetTree.position.x, 4.4, targetTree.position.z);
          b.timer = 2600 + Math.random() * 3500;
        }
        if (b.flying) {
          b.progress += dt * 0.0007;
          if (b.progress >= 1) {
            b.flying = false;
            b.mesh.position.copy(b.end);
          } else {
            b.mesh.position.lerpVectors(b.start, b.end, b.progress);
            b.mesh.position.y += Math.sin(b.progress * Math.PI) * 1.8;
          }
        }
      }
    }

    // 10. Rain
    if (this.activeElements.rain && this._rain) {
      const pos = this._rain.geometry.attributes.position.array;
      const fall = dt * 0.022;
      for (let i = 0; i < pos.length; i += 6) {
        pos[i + 1] -= fall;
        pos[i + 4] -= fall;
        if (pos[i + 1] < 0) {
          const h = 15 + Math.random() * 3;
          pos[i + 1] = h;
          pos[i + 4] = h - 0.55;
        }
      }
      this._rain.geometry.attributes.position.needsUpdate = true;
    }

    // 11. Lightning
    if (this.activeElements.thunder && this._lightningLight) {
      const l = this._lightning;
      const interval = 24000 - (this.elementFrequency.thunder ?? 0.5) * 16000;
      l.cooldown -= dt;
      if (l.cooldown <= 0 && l.alpha <= 0) {
        l.alpha = 5.0;
        l.cooldown = interval;
      }
      if (l.alpha > 0) {
        this._lightningLight.intensity = l.alpha;
        l.alpha = Math.max(0, l.alpha - dt * 0.02);
      } else {
        this._lightningLight.intensity = 0;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}

// ── Singleton & Export ───────────────────────────────────────────────────────

const sceneRenderer = new SceneRenderer();
window.CozyScape = window.CozyScape || {};
window.CozyScape.sceneRenderer = sceneRenderer;
export { sceneRenderer };
export default sceneRenderer;
