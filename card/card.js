// Shiqi Lin: a tiny 3D forest business card.
// Front: a diorama with hills, a lake, trees and "Shiqi Lin" spelled in flowers.
// Back: a QR code to shiqilin.org and tappable links spelled in flowers.
// Edit PROFILE below to change the info; everything else is the scene.
import * as THREE from "../vendor/three.module.min.js";
import { OrbitControls } from "../vendor/OrbitControls.js";
import { Reflector } from "../vendor/Reflector.js";

const PROFILE = {
  name: "Shiqi Lin",
  first: "Shiqi",
  last: "Lin",
  title: "Computer Engineering student",
  org: "Boston University",
  site: "https://shiqilin.org",
  email: "shiqilin17@gmail.com",
  phone: "", // e.g. "+1 555 123 4567"; leave empty to keep it off the contact card
  // Links on the back of the card, spelled in flowers. Add X with: { label: "X", url: "https://x.com/HANDLE", color: "#ffffff" }
  links: [
    { label: "instagram", url: "https://instagram.com/shiqi.017", color: "#ff5c9d" },
    { label: "LinkedIn", url: "https://www.linkedin.com/in/shiqi017", color: "#3f8cff" },
    { label: "GitHub", url: "https://github.com/ShiqiLin17", color: "#9a63f2" },
    { label: "email", url: "mailto:shiqilin17@gmail.com", color: "#ffad1f" },
  ],
};

// QR code for https://shiqilin.org (25×25, error correction M).
const QR = `1111111001111010001111111
1000001010110110001000001
1011101010110010101011101
1011101010011101101011101
1011101000101010001011101
1000001001010100001000001
1111111010101010101111111
0000000011011001100000000
1000001011101110011001110
1010100010000011000111110
0011001101010111100111011
0011110111010010001001001
0111111011000110101000001
1000000110101101100100010
1011111100100111000111011
1011100010001110011101101
1011111001101010111110100
0000000010100000100010000
1111111000101110101010001
1000001000010011100010001
1011101001010001111110111
1011101000101101111000011
1011101000000111110001101
1000001001101100101110001
1111111010111100101001001`.split("\n");

// ---------------------------------------------------------------- helpers
const W = 8.6, D = 5.4, BOTTOM = -0.75;
const LAKE = { x: 2.5, z: -0.08, rx: 1.3, rz: 0.72, level: -0.035 };
const CABIN = { x: -3.05, z: -0.55 };
const NAME_BAND = { x0: -3.5, x1: 3.5, z0: 1.0, z1: 2.45 };
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rand = mulberry32(17);
const rr = (a, b) => a + (b - a) * rand();
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function lakeMask(x, z) {
  const dx = (x - LAKE.x) / LAKE.rx, dz = (z - LAKE.z) / LAKE.rz;
  const d = Math.sqrt(dx * dx + dz * dz) + (noise(x * 3, z * 3) - 0.5) * 0.15;
  return 1 - smooth(0.7, 1.05, d);
}
function nameMask(x, z) {
  const b = NAME_BAND;
  return smooth(b.x0 - 0.6, b.x0, x) * (1 - smooth(b.x1, b.x1 + 0.6, x)) * smooth(b.z0 - 0.5, b.z0, z) * (1 - smooth(b.z1, b.z1 + 0.25, z));
}
function cabinMask(x, z) { return 1 - smooth(0.45, 0.85, Math.hypot(x - CABIN.x, z - CABIN.z)); }
// Height of the front terrain.
function H(x, z) {
  const ld = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz);
  let h = smooth(-0.2, -2.6, z) * (0.85 + 0.75 * noise(x * 0.75 + 3, z * 0.75)) * 1.25 * (0.3 + 0.7 * smooth(1.0, 2.0, ld));
  h += smooth(2.9, 4.3, Math.abs(x)) * 0.35 * (1 - smooth(0.6, 1.8, z));
  h += (noise(x * 2.1, z * 2.1) - 0.5) * 0.12;
  h *= 1 - nameMask(x, z) * 0.97;
  const cm = cabinMask(x, z); h = h * (1 - cm) + cm * 0.12;
  const lm = lakeMask(x, z); h = h * (1 - lm) - lm * 0.3;
  return h;
}
function mergeGeoms(list) {
  const pos = [], nor = [];
  for (const g0 of list) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    if (!g.attributes.normal) g.computeVertexNormals();
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  return out;
}
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3(), tmpC = new THREE.Color();
function makeInstanced(geo, mat, items, { cast = true, receive = true } = {}) {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  mesh.count = items.length;
  items.forEach((it, i) => {
    tmpE.set(it.rx || 0, it.ry || 0, it.rz || 0); tmpQ.setFromEuler(tmpE);
    const s = it.s || 1; tmpS.set(it.sx || s, it.sy || s, it.sz || s);
    tmpP.set(it.x, it.y, it.z); tmpM.compose(tmpP, tmpQ, tmpS); mesh.setMatrixAt(i, tmpM);
    if (it.c) mesh.setColorAt(i, tmpC.set(it.c));
  });
  mesh.castShadow = cast; mesh.receiveShadow = receive;
  return mesh;
}

// ---------------------------------------------------------------- renderer + scene
const canvas = document.getElementById("scene");
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
} catch (e) {
  showFallback(); throw e;
}
const isSmall = Math.min(innerWidth, innerHeight) < 700;
renderer.setPixelRatio(Math.min(devicePixelRatio, isSmall ? 2 : 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.1, 300);
const SUN_DIR = new THREE.Vector3(6, 10, 4.5).normalize();

// Sky dome: soft blue overhead, warm haze at the horizon, a sun disk. Also reflected in the lake.
function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { sunDir: { value: SUN_DIR } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vDir; uniform vec3 sunDir;
      void main(){
        float y = vDir.y;
        vec3 top = vec3(0.42,0.66,0.92), mid = vec3(0.80,0.90,0.96), hor = vec3(1.0,0.93,0.82), low = vec3(0.66,0.84,0.93);
        vec3 c = y > 0.0 ? mix(hor, mix(mid, top, smoothstep(0.15,0.9,y)), smoothstep(0.0,0.25,y)) : mix(hor, low, smoothstep(0.0,-0.3,y));
        float s = max(dot(normalize(vDir), sunDir), 0.0);
        c += vec3(1.0,0.9,0.7) * (pow(s, 900.0) * 6.0 + pow(s, 30.0) * 0.35);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
const sky = new THREE.Mesh(new THREE.SphereGeometry(120, 32, 16), skyMaterial());
scene.add(sky);
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), skyMaterial()));
  scene.environment = pmrem.fromScene(envScene, 0.02).texture;
  scene.environmentIntensity = 0.45;
}

const hemi = new THREE.HemisphereLight(0xdff1ff, 0x5d7a46, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d6, 2.6);
sun.position.copy(SUN_DIR).multiplyScalar(14);
sun.castShadow = true;
sun.shadow.mapSize.set(isSmall ? 1536 : 2048, isSmall ? 1536 : 2048);
Object.assign(sun.shadow.camera, { left: -6.5, right: 6.5, top: 6.5, bottom: -6.5, near: 2, far: 30 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025;
scene.add(sun);

// Pivot flips the card; `card` holds both sides centered on the pivot.
const pivot = new THREE.Group(); scene.add(pivot);
const card = new THREE.Group(); card.position.y = -BOTTOM / 2 - 0.15; pivot.add(card);
const front = new THREE.Group(); card.add(front);
const back = new THREE.Group(); back.position.y = BOTTOM; back.rotation.x = Math.PI; card.add(back);

// ---------------------------------------------------------------- materials
const timeU = { value: 0 };
const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o });
const terrainMat = std({ vertexColors: true, roughness: 0.95 });
const wallMat = std({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 });
const leafMat = std({ flatShading: true, roughness: 0.8 });
const trunkMat = std({ color: "#7a5236", roughness: 0.9 });
const rockMat = std({ flatShading: true, roughness: 0.75 });
const petalMat = std({ side: THREE.DoubleSide, roughness: 0.55 });
const centerMat = std({ color: "#f2b632", roughness: 0.6 });
const grassMat = std({ roughness: 0.8, side: THREE.DoubleSide });
function addSway(mat, amount) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = timeU;
    s.vertexShader = "uniform float uTime;\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec4 ip = instanceMatrix[3];
        float sw = max(position.y, 0.0) * ${amount.toFixed(3)};
        transformed.x += sin(uTime * 1.7 + ip.x * 2.3 + ip.z * 1.1) * sw;
        transformed.z += cos(uTime * 1.3 + ip.x * 1.5 - ip.z * 0.7) * sw * 0.6;
      #endif`);
  };
}
addSway(grassMat, 0.35);
addSway(leafMat, 0.05);

// ---------------------------------------------------------------- front: terrain
{
  const geo = new THREE.PlaneGeometry(W, D, 172, 108).rotateX(-Math.PI / 2);
  const p = geo.attributes.position, cols = [];
  const g1 = new THREE.Color("#6fae4f"), g2 = new THREE.Color("#4f8f3c"), g3 = new THREE.Color("#8cc063"), sand = new THREE.Color("#d9c48f"), bed = new THREE.Color("#5f7d61");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), h = H(x, z);
    p.setY(i, h);
    const c = g1.clone().lerp(g2, smooth(0.2, 1.3, h) * 0.8).lerp(g3, noise(x * 1.6 + 9, z * 1.6) * 0.5);
    const lm = lakeMask(x, z);
    if (lm > 0.01) c.lerp(sand, smooth(0.01, 0.15, lm) * smooth(0.2, 0.02, h)).lerp(bed, smooth(0.3, 0.7, lm));
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, terrainMat);
  terrain.receiveShadow = true; terrain.castShadow = true;
  front.add(terrain);
}

// Side walls: soil strata following the terrain edge, like a cut-out diorama.
{
  const N = 120, pos = [], cols = [], idx = [];
  const grass = new THREE.Color("#5c9a43"), soilA = new THREE.Color("#8a5f3e"), soilB = new THREE.Color("#6e4a30"), clay = new THREE.Color("#b07d55"), stone = new THREE.Color("#7d7468");
  const edges = [
    (t) => [-W / 2 + W * t, D / 2], (t) => [W / 2, D / 2 - D * t],
    (t) => [W / 2 - W * t, -D / 2], (t) => [-W / 2, -D / 2 + D * t],
  ];
  for (const edge of edges) {
    const base = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const [x, z] = edge(i / N), h = H(x, z);
      const levels = [BOTTOM];
      for (let r = 1; r < 9; r++) levels.push(BOTTOM + (h - 0.12 - BOTTOM) * (r / 9));
      levels.push(h - 0.12, h - 0.05, h);
      for (const y of levels) {
        pos.push(x, y, z);
        const d = h - y;
        let c;
        if (d < 0.07) c = grass;
        else {
          const band = Math.sin(y * 17 + noise(x * 2, z * 2) * 2.5);
          c = band > 0.55 ? clay : band < -0.6 ? soilB : soilA;
          if (y < BOTTOM + 0.18) c = stone;
        }
        tmpC.copy(c).multiplyScalar(0.92 + noise(x * 9, y * 9) * 0.16);
        cols.push(tmpC.r, tmpC.g, tmpC.b);
      }
    }
    const L = 12;
    for (let i = 0; i < N; i++) for (let r = 0; r < L - 1; r++) {
      const a = base + i * L + r, b = base + (i + 1) * L + r;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  const walls = new THREE.Mesh(geo, wallMat);
  walls.receiveShadow = true; walls.castShadow = true;
  card.add(walls);
}

// ---------------------------------------------------------------- front: lake with real reflections
let water;
{
  const shape = new THREE.Shape();
  shape.absellipse(0, 0, LAKE.rx * 1.12, LAKE.rz * 1.12, 0, Math.PI * 2);
  const geo = new THREE.ShapeGeometry(shape, 48);
  const dpr = renderer.getPixelRatio();
  water = new Reflector(geo, {
    textureWidth: Math.floor(innerWidth * dpr * 0.6), textureHeight: Math.floor(innerHeight * dpr * 0.6),
    clipBias: 0.003,
    shader: {
      name: "LakeShader",
      uniforms: { color: { value: new THREE.Color("#2b82a8") }, sunDir: { value: SUN_DIR }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: timeU },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec2 vP; varying vec3 vW;
        #include <common>
        #include <logdepthbuf_pars_vertex>
        void main(){ vP = position.xy; vW = (modelMatrix * vec4(position, 1.0)).xyz; vUv = textureMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `uniform vec3 color; uniform vec3 sunDir; uniform sampler2D tDiffuse; uniform float time; varying vec4 vUv; varying vec2 vP; varying vec3 vW;
        #include <logdepthbuf_pars_fragment>
        void main(){
          #include <logdepthbuf_fragment>
          vec2 d = vec2(sin(vP.x * 11.0 + time * 1.4) + sin(vP.y * 17.0 - time * 1.9),
                        cos(vP.y * 13.0 + time * 1.2) + sin(vP.x * 8.0 - time * 0.9)) * 0.0045;
          vec4 uv = vUv; uv.xy += d * uv.w;
          vec3 refl = texture2DProj(tDiffuse, uv).rgb;
          float r = length(vP / vec2(${(LAKE.rx * 1.12).toFixed(3)}, ${(LAKE.rz * 1.12).toFixed(3)}));
          vec3 V = normalize(cameraPosition - vW);
          vec3 N = normalize(vec3(d.x * 18.0, 1.0, d.y * 18.0));
          float fres = 0.12 + 0.7 * pow(1.0 - max(V.y, 0.0), 3.0);
          vec3 c = mix(color, refl * 1.1 + vec3(0.04, 0.07, 0.1), fres);
          c = mix(c, color * 0.8, 0.25 * smoothstep(0.6, 0.98, r));
          float spec = pow(max(dot(reflect(-V, N), sunDir), 0.0), 120.0);
          float sheen = pow(max(dot(reflect(-V, N), sunDir), 0.0), 12.0);
          c += vec3(1.0, 0.93, 0.78) * (spec * 2.2 + sheen * 0.12);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    },
  });
  water.rotation.x = -Math.PI / 2;
  water.position.set(LAKE.x, LAKE.level, LAKE.z);
  front.add(water);
}

// ---------------------------------------------------------------- front: trees, rocks, cabin, life
const placed = [];
function freeSpot(x, z, r) { return placed.every((p) => Math.hypot(p[0] - x, p[1] - z) > r + p[2]); }
function scatter(n, test, r, tries = 4000) {
  const out = [];
  for (let k = 0; k < tries && out.length < n; k++) {
    const x = rr(-W / 2 + 0.2, W / 2 - 0.2), z = rr(-D / 2 + 0.2, D / 2 - 0.2);
    if (lakeMask(x, z) > 0.03 || Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) < 1.25 || nameMask(x, z) > 0.05 || cabinMask(x, z) > 0.02) continue;
    const h = H(x, z);
    if (!test(x, z, h) || !freeSpot(x, z, r)) continue;
    placed.push([x, z, r]); out.push({ x, z, h });
  }
  return out;
}
// Pines on the hills.
{
  const foliage = mergeGeoms([
    new THREE.ConeGeometry(0.34, 0.5, 7).translate(0, 0.45, 0),
    new THREE.ConeGeometry(0.27, 0.42, 7).translate(0, 0.72, 0),
    new THREE.ConeGeometry(0.18, 0.34, 7).translate(0, 0.96, 0),
  ]);
  const trunk = new THREE.CylinderGeometry(0.045, 0.06, 0.3, 6).translate(0, 0.15, 0);
  const spots = scatter(95, (x, z, h) => h > 0.18 || (z < -0.6 && rand() < 0.5), 0.17);
  const greens = ["#2f6b3a", "#3b7a41", "#285c35", "#46874a", "#335f3b"];
  const items = spots.map((s) => ({ x: s.x, y: s.h - 0.02, z: s.z, s: rr(0.6, 1.05), ry: rr(0, 6.28), c: pick(greens) }));
  front.add(makeInstanced(foliage, leafMat, items));
  front.add(makeInstanced(trunk, trunkMat, items.map((i) => ({ ...i, c: null }))));
}
// Round trees and bushes on the lowlands.
{
  const crown = mergeGeoms([
    new THREE.IcosahedronGeometry(0.26, 1).translate(0, 0.55, 0),
    new THREE.IcosahedronGeometry(0.2, 1).translate(0.15, 0.45, 0.05),
    new THREE.IcosahedronGeometry(0.18, 1).translate(-0.12, 0.47, -0.06),
  ]);
  const trunk = new THREE.CylinderGeometry(0.04, 0.055, 0.42, 6).translate(0, 0.21, 0);
  const spots = scatter(30, (x, z, h) => h < 0.6, 0.22);
  const cols = ["#5f9e3f", "#79b04a", "#8fbf4f", "#e8a04a", "#d9b44a"];
  const items = spots.map((s) => ({ x: s.x, y: s.h - 0.02, z: s.z, s: rr(0.75, 1.15), ry: rr(0, 6.28), c: pick(cols) }));
  front.add(makeInstanced(crown, leafMat, items));
  front.add(makeInstanced(trunk, trunkMat, items.map((i) => ({ ...i, c: null }))));
  const bush = new THREE.IcosahedronGeometry(0.11, 0).translate(0, 0.07, 0);
  const bspots = scatter(50, () => true, 0.1);
  front.add(makeInstanced(bush, leafMat, bspots.map((s) => ({ x: s.x, y: s.h, z: s.z, s: rr(0.7, 1.4), sy: rr(0.6, 0.9), ry: rr(0, 6), c: pick(["#3f7f3a", "#5a9a45", "#4c8a3e"]) }))));
}
// Rocks, a ring around the lake shore plus a few loose ones.
{
  const rock = new THREE.DodecahedronGeometry(0.1, 0);
  const items = [];
  for (let k = 0; k < 26; k++) {
    const a = rr(0, Math.PI * 2), f = rr(1.0, 1.12);
    const x = LAKE.x + Math.cos(a) * LAKE.rx * f, z = LAKE.z + Math.sin(a) * LAKE.rz * f;
    if (nameMask(x, z) > 0.1) continue;
    items.push({ x, y: Math.max(H(x, z), LAKE.level) + 0.01, z, s: rr(0.4, 1.0), sy: rr(0.45, 0.7), ry: rr(0, 6), rx: rr(-0.3, 0.3), c: pick(["#9a958c", "#b3ada2", "#857f76"]) });
  }
  for (const s of scatter(16, () => true, 0.12)) items.push({ x: s.x, y: s.h, z: s.z, s: rr(0.5, 1.3), sy: rr(0.5, 0.8), ry: rr(0, 6), c: pick(["#9a958c", "#a8a296"]) });
  // Stepping stones from the cabin to the name.
  for (let k = 0; k < 7; k++) {
    const t = k / 6, x = CABIN.x + 0.35 + t * 0.9 + Math.sin(t * 3) * 0.15, z = CABIN.z + 0.45 + t * 1.0;
    items.push({ x, y: H(x, z) + 0.005, z, s: 0.75, sy: 0.18, ry: rr(0, 6), c: "#c2bcb0" });
  }
  front.add(makeInstanced(rock, rockMat, items));
}
// Mushrooms.
{
  const cap = new THREE.SphereGeometry(0.05, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.06, 0);
  const stem = new THREE.CylinderGeometry(0.015, 0.02, 0.06, 6).translate(0, 0.03, 0);
  const spots = scatter(18, (x, z, h) => h < 0.9, 0.06);
  const items = spots.map((s) => ({ x: s.x, y: s.h, z: s.z, s: rr(0.7, 1.3), ry: rr(0, 6), c: pick(["#e0473a", "#f08a3c", "#e0473a"]) }));
  front.add(makeInstanced(cap, std({ roughness: 0.5 }), items));
  front.add(makeInstanced(stem, std({ color: "#f3ead8" }), items.map((i) => ({ ...i, c: null }))));
}
// Cabin with a chimney.
{
  const g = new THREE.Group();
  const wood = std({ color: "#a8754a" }), roof = std({ color: "#b5483a", flatShading: true });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.36, 0.42), wood); body.position.y = 0.18;
  const r = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.66, 3, 1).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), roof);
  r.position.y = 0.36 + 0.15; r.scale.set(1, 0.85, 1);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.2, 0.02), std({ color: "#5b3a24" })); door.position.set(0.05, 0.1, 0.215);
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.02), std({ color: "#ffe39a", emissive: "#ffcf6a", emissiveIntensity: 0.6 })); win.position.set(-0.15, 0.2, 0.215);
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.08), std({ color: "#8d8479" })); chim.position.set(0.16, 0.6, -0.08);
  for (const m of [body, r, door, win, chim]) { m.castShadow = m.receiveShadow = true; g.add(m); }
  g.position.set(CABIN.x, H(CABIN.x, CABIN.z) - 0.01, CABIN.z); g.rotation.y = 0.35;
  front.add(g);
}
// Little dock on the lake.
{
  const plank = std({ color: "#9b6b44" });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.03, 0.2), plank);
  const dx = LAKE.x - LAKE.rx * 0.82, dz = LAKE.z + 0.25;
  deck.position.set(dx + 0.22, LAKE.level + 0.06, dz); deck.castShadow = deck.receiveShadow = true; front.add(deck);
  for (const ox of [0.0, 0.42]) for (const oz of [-0.08, 0.08]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 6), plank);
    post.position.set(dx + ox + 0.02, LAKE.level + 0.0, dz + oz); post.castShadow = true; front.add(post);
  }
}
// Ducks paddling around the lake.
const ducks = [];
{
  const white = std({ color: "#fbf8f0", roughness: 0.6 }), orange = std({ color: "#f29a2e" }), green = std({ color: "#2f6b4a" });
  for (let k = 0; k < 3; k++) {
    const d = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), k === 0 ? white : std({ color: "#c49a6c" })); body.scale.set(1.4, 0.8, 1);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), k === 0 ? white : green); head.position.set(0.07, 0.06, 0);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.04, 6), orange); beak.rotation.z = -Math.PI / 2; beak.position.set(0.115, 0.055, 0);
    for (const m of [body, head, beak]) { m.castShadow = true; d.add(m); }
    d.userData = { phase: k * 2.1, r: 0.45 + k * 0.12, speed: 0.18 + k * 0.03 };
    front.add(d); ducks.push(d);
  }
}
// Butterflies over the flower name.
const butterflies = [];
{
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0); wingShape.bezierCurveTo(0.02, 0.06, 0.08, 0.07, 0.07, 0.01); wingShape.bezierCurveTo(0.07, -0.04, 0.02, -0.04, 0, 0);
  const wingGeo = new THREE.ShapeGeometry(wingShape, 6).rotateX(-Math.PI / 2);
  for (const col of ["#ffb3d1", "#ffe17a", "#b9a3ff", "#9fd8ff"]) {
    const b = new THREE.Group();
    const m = std({ color: col, side: THREE.DoubleSide, roughness: 0.5 });
    const L = new THREE.Group(), R = new THREE.Group();
    const wl = new THREE.Mesh(wingGeo, m), wr = new THREE.Mesh(wingGeo, m);
    wr.scale.x = -1; wl.castShadow = wr.castShadow = true;
    L.add(wl); R.add(wr); b.add(L, R);
    b.userData = { L, R, seed: rand() * 100 };
    front.add(b); butterflies.push(b);
  }
}

// ---------------------------------------------------------------- flower text
// Draw text on a canvas, sample the ink and put a flower on each sample.
function sampleText(text, { width, height, spacing, weight = 700 }) {
  const pxPerUnit = 160;
  const cw = Math.ceil(width * pxPerUnit), ch = Math.ceil(height * pxPerUnit);
  const cv = document.createElement("canvas"); cv.width = cw; cv.height = ch;
  const ctx = cv.getContext("2d");
  let size = ch * 0.9;
  const font = (s) => `${weight} ${s}px Fredoka, "Arial Rounded MT Bold", "Arial Black", sans-serif`;
  ctx.font = font(size);
  const mw = ctx.measureText(text).width;
  if (mw > cw * 0.98) { size *= (cw * 0.98) / mw; ctx.font = font(size); }
  ctx.textBaseline = "middle"; ctx.textAlign = "center"; ctx.fillStyle = "#000";
  ctx.fillText(text, cw / 2, ch * 0.54);
  const data = ctx.getImageData(0, 0, cw, ch).data;
  const pts = [], step = spacing * pxPerUnit;
  let row = 0;
  for (let py = step / 2; py < ch; py += step * 0.87, row++) {
    for (let px = (row % 2 ? step / 2 : 0) + step / 4; px < cw; px += step) {
      const jx = px + (rand() - 0.5) * step * 0.35, jy = py + (rand() - 0.5) * step * 0.35;
      const a = data[(Math.floor(jy) * cw + Math.floor(jx)) * 4 + 3];
      if (a > 120) pts.push([jx / pxPerUnit - width / 2, jy / pxPerUnit - height / 2]);
    }
  }
  return pts;
}
const petalGeo = (() => {
  const s = new THREE.Shape(), n = 40;
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2, r = 0.55 + 0.45 * Math.abs(Math.cos(t * 2.5));
    i ? s.lineTo(Math.cos(t) * r, Math.sin(t) * r) : s.moveTo(Math.cos(t) * r, Math.sin(t) * r);
  }
  const g = new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, (x * x + z * z) * 0.22); }
  g.computeVertexNormals();
  return g;
})();
const centerGeo = new THREE.IcosahedronGeometry(0.32, 0).scale(1, 0.55, 1).translate(0, 0.12, 0);
function flowerMeshes(points, { cx, cz, y = 0, size, colors, heightAt }) {
  const items = points.map(([px, pz]) => {
    const x = cx + px, z = cz + pz;
    return { x, y: (heightAt ? heightAt(x, z) : 0) + y + rr(0, 0.012), z, s: size * rr(0.8, 1.15), ry: rr(0, 6.28), rx: rr(-0.25, 0.25), rz: rr(-0.25, 0.25), c: pick(colors) };
  });
  const g = new THREE.Group();
  g.add(makeInstanced(petalGeo, petalMat, items, { cast: true }));
  g.add(makeInstanced(centerGeo, centerMat, items.map((i) => ({ ...i, c: null })), { cast: false }));
  return g;
}

// Grass blades.
const bladeGeo = new THREE.ConeGeometry(0.012, 0.11, 3, 1).translate(0, 0.055, 0);
function grassField(count, test, heightAt) {
  const items = [];
  const shades = ["#5f9f45", "#70b04f", "#4e8d3b", "#82bd58", "#5a9840"];
  for (let k = 0; k < count * 3 && items.length < count; k++) {
    const x = rr(-W / 2 + 0.03, W / 2 - 0.03), z = rr(-D / 2 + 0.03, D / 2 - 0.03);
    const s = test(x, z); if (!s) continue;
    items.push({ x, y: heightAt(x, z) - 0.01, z, s: s * rr(0.7, 1.3), ry: rr(0, 6.28), rx: rr(-0.2, 0.2), c: pick(shades) });
  }
  return makeInstanced(bladeGeo, grassMat, items, { cast: false, receive: true });
}

// ---------------------------------------------------------------- back side
const back_links = [];
let qrHit;
function buildBack() {
  // Grass ground.
  {
    const geo = new THREE.PlaneGeometry(W, D, 86, 54).rotateX(-Math.PI / 2);
    const p = geo.attributes.position, cols = [];
    const a = new THREE.Color("#6eab4e"), b = new THREE.Color("#8cc063");
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      p.setY(i, (noise(x * 2, z * 2) - 0.5) * 0.03);
      tmpC.copy(a).lerp(b, noise(x * 1.3 + 4, z * 1.3)); cols.push(tmpC.r, tmpC.g, tmpC.b);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3)); geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, terrainMat); ground.receiveShadow = true; back.add(ground);
  }
  // QR plaque on the left, raised modules so it catches the sun.
  const QX = -2.2, QZ = -0.05, size = 3.05, n = QR.length, quiet = 2.2, mod = size / (n + quiet * 2);
  {
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(size, 0.1, size), std({ color: "#f6f1e4", roughness: 0.7 }));
    plaque.position.set(QX, 0.05, QZ); plaque.castShadow = plaque.receiveShadow = true; back.add(plaque);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(size + 0.16, 0.08, size + 0.16), std({ color: "#8a5e3c" }));
    frame.position.set(QX, 0.03, QZ); frame.receiveShadow = frame.castShadow = true; back.add(frame);
    const items = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (QR[r][c] === "1")
      items.push({ x: QX - size / 2 + (quiet + c + 0.5) * mod, y: 0.1 + 0.015, z: QZ - size / 2 + (quiet + r + 0.5) * mod, sx: mod * 1.0, sy: 0.03, sz: mod * 1.0 });
    back.add(makeInstanced(new THREE.BoxGeometry(1, 1, 1), std({ color: "#15301f", roughness: 0.9 }), items, { cast: false, receive: true }));
    qrHit = new THREE.Mesh(new THREE.BoxGeometry(size, 0.3, size), new THREE.MeshBasicMaterial({ visible: false }));
    qrHit.position.set(QX, 0.1, QZ); qrHit.userData.url = PROFILE.site; back.add(qrHit);
    // Wooden sign under the QR.
    const cv = document.createElement("canvas"); cv.width = 512; cv.height = 96;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#c79a6b"; ctx.fillRect(0, 0, 512, 96);
    ctx.fillStyle = "#4a2f1c"; ctx.font = '700 52px Fredoka, "Arial Rounded MT Bold", sans-serif'; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("shiqilin.org", 256, 50);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.3), [std({ color: "#a87a4f" }), std({ color: "#a87a4f" }), std({ map: tex }), std({ color: "#a87a4f" }), std({ color: "#a87a4f" }), std({ color: "#a87a4f" })]);
    sign.position.set(QX, 0.04, QZ + size / 2 + 0.33); sign.castShadow = sign.receiveShadow = true; back.add(sign);
  }
  // Links spelled in flowers on the right.
  const links = PROFILE.links, lx0 = -0.25, lx1 = 4.05, lw = lx1 - lx0;
  const top = -2.15, bottom = 2.2, lh = (bottom - top) / links.length;
  links.forEach((l, i) => {
    const cz = top + lh * (i + 0.5), cx = (lx0 + lx1) / 2;
    const pts = sampleText(l.label, { width: lw, height: Math.min(lh * 0.9, 0.95), spacing: 0.048 });
    const shades = [l.color, l.color, l.color, "#ffffff", tmpC.set(l.color).offsetHSL(0, 0.05, -0.08).getStyle()];
    const g = flowerMeshes(pts, { cx: 0, cz: 0, y: 0.035, size: 0.04, colors: shades });
    const holder = new THREE.Group(); holder.position.set(cx, 0, cz); holder.add(g); back.add(holder);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(lw, 0.3, lh * 0.95), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(cx, 0.1, cz); hit.userData.url = l.url; hit.userData.link = holder; back.add(hit);
    back_links.push({ hit, holder, url: l.url, label: l.label, lift: 0 });
  });
  // Grass (kept off the QR and the words) and a few bushes on the border.
  const onQR = (x, z) => Math.abs(x - QX) < size / 2 + 0.12 && Math.abs(z - QZ) < size / 2 + 0.55;
  back.add(grassField(isSmall ? 4500 : 6500, (x, z) => (onQR(x, z) ? 0 : x > lx0 - 0.1 ? 0.55 : 0.8), () => 0));
  const bush = new THREE.IcosahedronGeometry(0.12, 0).translate(0, 0.07, 0), bi = [];
  for (let k = 0; k < 26; k++) {
    const t = rand(), side = k % 4;
    const x = side < 2 ? -W / 2 + t * W : side === 2 ? -W / 2 + 0.12 : W / 2 - 0.12;
    const z = side === 0 ? -D / 2 + 0.12 : side === 1 ? D / 2 - 0.12 : -D / 2 + t * D;
    if (onQR(x, z)) continue;
    bi.push({ x, y: 0, z, s: rr(0.6, 1.2), sy: rr(0.6, 0.9), ry: rr(0, 6), c: pick(["#3f7f3a", "#5a9a45", "#4c8a3e"]) });
  }
  back.add(makeInstanced(bush, leafMat, bi));
  const wild = [];
  for (let k = 0; k < 60; k++) {
    const x = rr(-W / 2 + 0.1, W / 2 - 0.1), z = rr(-D / 2 + 0.1, D / 2 - 0.1);
    if (onQR(x, z) || (x > lx0 - 0.2 && Math.abs(z) < 2.3)) continue;
    wild.push([x, z]);
  }
  back.add(flowerMeshes(wild, { cx: 0, cz: 0, y: 0.03, size: 0.035, colors: ["#ffffff", "#ffd1e3", "#fff2a8"] }));
}

// ---------------------------------------------------------------- build the front name, grass, back
async function build() {
  try { await Promise.race([document.fonts.load('700 100px "Fredoka"'), new Promise((r) => setTimeout(r, 1800))]); } catch {}
  const b = NAME_BAND;
  const namePts = sampleText(PROFILE.name, { width: b.x1 - b.x0, height: b.z1 - b.z0, spacing: 0.052 });
  const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
  const firstPts = [], lastPts = [];
  // Split by the gap between words so each word gets its own palette.
  const xs = namePts.map((p) => p[0]).sort((a, z) => a - z);
  let gapX = 0, gap = 0;
  for (let i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] > gap && Math.abs(xs[i]) < 1.5) { gap = xs[i] - xs[i - 1]; gapX = (xs[i] + xs[i - 1]) / 2; }
  for (const p of namePts) (p[0] < gapX ? firstPts : lastPts).push(p);
  front.add(flowerMeshes(firstPts, { cx, cz, y: 0.05, size: 0.045, colors: ["#ff6fa5", "#ff8fb8", "#ffffff", "#ff4f8b", "#ff6fa5"], heightAt: H }));
  front.add(flowerMeshes(lastPts, { cx, cz, y: 0.05, size: 0.045, colors: ["#a77bf0", "#ffc43d", "#ffffff", "#8f5be8", "#ffc43d"], heightAt: H }));
  // Scattered wildflowers and grass on the front.
  const wild = [];
  for (let k = 0; k < 400 && wild.length < 140; k++) {
    const x = rr(-W / 2 + 0.1, W / 2 - 0.1), z = rr(-D / 2 + 0.1, D / 2 - 0.1);
    if (lakeMask(x, z) > 0.02 || nameMask(x, z) > 0.02 || cabinMask(x, z) > 0.1) continue;
    wild.push([x, z]);
  }
  front.add(flowerMeshes(wild, { cx: 0, cz: 0, y: 0.03, size: 0.035, colors: ["#ffffff", "#ffe27a", "#ffb0cc", "#d7c2ff"], heightAt: H }));
  front.add(grassField(isSmall ? 7000 : 10000, (x, z) => {
    if (lakeMask(x, z) > 0.12 || cabinMask(x, z) > 0.4) return 0;
    return nameMask(x, z) > 0.3 ? 0.45 : 1;
  }, H));
  buildBack();
}

// ---------------------------------------------------------------- camera, controls, flip
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.enablePan = false; controls.rotateSpeed = 0.7;
controls.minPolarAngle = 0.05; controls.maxPolarAngle = 1.42;
controls.target.set(0, 0.15, 0.1);
function fitDistance() {
  const vfov = THREE.MathUtils.degToRad(camera.fov);
  const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
  const needW = (W * 0.5 * 1.04) / Math.tan(hfov / 2) + 0.9;
  const needH = (D * 0.5 * 1.25) / Math.tan(vfov / 2) + 1.2;
  return Math.max(needW, needH);
}
const sph = new THREE.Spherical();
function setCam(radius, polar, azimuth) {
  sph.set(radius, polar, azimuth);
  camera.position.setFromSpherical(sph).add(controls.target);
  camera.lookAt(controls.target);
}
let baseDist = fitDistance();
controls.minDistance = baseDist * 0.45; controls.maxDistance = baseDist * 1.5;
setCam(baseDist, 0.9, 0);

let flipped = false, flipT = 0, flipFrom = 0, flipTo = 0, flipStart = -1;
const camTween = { start: -1 };
const hint = document.getElementById("hint");
function flip() {
  flipped = !flipped;
  flipFrom = flipT; flipTo = flipped ? 1 : 0; flipStart = performance.now();
  sph.setFromVector3(camera.position.clone().sub(controls.target));
  Object.assign(camTween, { start: performance.now(), r0: sph.radius, p0: sph.phi, a0: sph.theta,
    r1: baseDist * (flipped ? 1.0 : 1), p1: flipped ? 0.32 : 0.9, a1: 0 });
  hint.textContent = flipped ? "scan the QR · tap a flower word to open it" : "drag to look around the forest";
  idle = false;
}
document.getElementById("flip").addEventListener("click", flip);
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Save contact as a vCard.
document.getElementById("save").addEventListener("click", () => {
  const p = PROFILE, social = p.links.filter((l) => l.url.startsWith("http"));
  const lines = ["BEGIN:VCARD", "VERSION:3.0", `N:${p.last};${p.first};;;`, `FN:${p.name}`, `ORG:${p.org}`, `TITLE:${p.title}`,
    `EMAIL;TYPE=INTERNET:${p.email}`, p.phone ? `TEL;TYPE=CELL:${p.phone}` : null, `URL:${p.site}`,
    ...social.map((l) => `X-SOCIALPROFILE;TYPE=${l.label.toLowerCase()}:${l.url}`),
    `NOTE:${social.map((l) => `${l.label}: ${l.url}`).join("\\n")}`, "END:VCARD"].filter(Boolean);
  const blob = new Blob([lines.join("\r\n")], { type: "text/vcard" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "Shiqi-Lin.vcf";
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
});

// Accessible links + fallback.
for (const l of [{ label: "Website", url: PROFILE.site }, ...PROFILE.links]) {
  const a = document.createElement("a"); a.href = l.url; a.textContent = l.label; a.target = "_blank"; a.rel = "noopener";
  document.getElementById("links").appendChild(a);
}
function showFallback() {
  const box = document.getElementById("fallback"); box.style.display = "grid";
  for (const l of [{ label: "shiqilin.org", url: PROFILE.site }, ...PROFILE.links]) {
    const a = document.createElement("a"); a.href = l.url; a.textContent = l.label; box.querySelector("#fallback-links").appendChild(a);
  }
  document.getElementById("loading").classList.add("done");
}

// Taps on the back: open links; hovering lifts the word.
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let downAt = null, hovered = null, idle = !reduceMotion;
function hitTest(e) {
  if (!flipped || flipT < 0.95) return null;
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects([qrHit, ...back_links.map((l) => l.hit)], false);
  return hits.length ? hits[0].object : null;
}
canvas.addEventListener("pointerdown", (e) => { downAt = [e.clientX, e.clientY]; idle = false; });
canvas.addEventListener("pointerup", (e) => {
  if (!downAt) return;
  const moved = Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]); downAt = null;
  if (moved > 8) return;
  const obj = hitTest(e);
  if (obj) {
    const url = obj.userData.url;
    if (url.startsWith("mailto:")) location.href = url; else window.open(url, "_blank", "noopener");
  }
});
canvas.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse") return;
  const obj = hitTest(e);
  hovered = obj && obj.userData.link ? obj.userData.link : null;
  canvas.style.cursor = obj ? "pointer" : "grab";
});

addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  const nd = fitDistance(), ratio = nd / baseDist; baseDist = nd;
  controls.minDistance = baseDist * 0.45; controls.maxDistance = baseDist * 1.5;
  camera.position.sub(controls.target).multiplyScalar(ratio).add(controls.target);
});

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
function tick() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  timeU.value = reduceMotion ? 0 : t;
  const now = performance.now();

  if (flipStart >= 0) {
    const k = Math.min(1, (now - flipStart) / 1100);
    flipT = flipFrom + (flipTo - flipFrom) * ease(k);
    if (k >= 1) flipStart = -1;
  }
  pivot.rotation.x = Math.PI * flipT;
  pivot.position.y = Math.sin(Math.PI * flipT) * 1.2;

  if (camTween.start >= 0) {
    const k = Math.min(1, (now - camTween.start) / 1100), e = ease(k);
    let da = camTween.a1 - camTween.a0; da = Math.atan2(Math.sin(da), Math.cos(da));
    setCam(camTween.r0 + (camTween.r1 - camTween.r0) * e, camTween.p0 + (camTween.p1 - camTween.p0) * e, camTween.a0 + da * e);
    if (k >= 1) camTween.start = -1;
  } else if (idle && !flipped) {
    sph.setFromVector3(camera.position.clone().sub(controls.target));
    setCam(sph.radius, sph.phi, Math.sin(t * 0.22) * 0.5);
  }
  controls.enabled = camTween.start < 0;
  controls.update();

  if (!reduceMotion) {
    for (const d of ducks) {
      const u = d.userData, a = u.phase + t * u.speed;
      d.position.set(LAKE.x + Math.cos(a) * u.r * LAKE.rx / LAKE.rz * 0.75, LAKE.level + 0.02 + Math.sin(t * 2 + u.phase) * 0.004, LAKE.z + Math.sin(a) * u.r * 0.75);
      d.rotation.y = -a - Math.PI / 2 + Math.PI;
    }
    for (const b of butterflies) {
      const u = b.userData, s = u.seed, tt = t * 0.35 + s;
      const x = Math.sin(tt * 0.9 + s) * 3.0, z = 1.6 + Math.sin(tt * 1.3 + s * 2) * 0.7;
      const nx = Math.sin((tt + 0.05) * 0.9 + s) * 3.0, nz = 1.6 + Math.sin((tt + 0.05) * 1.3 + s * 2) * 0.7;
      b.position.set(x, H(x, z) + 0.35 + Math.sin(t * 2.3 + s) * 0.08, z);
      b.rotation.y = Math.atan2(nx - x, nz - z) - Math.PI / 2;
      const f = Math.sin(t * 18 + s) * 1.0;
      u.L.rotation.z = f; u.R.rotation.z = -f;
    }
  } else {
    for (const b of butterflies) b.visible = false;
  }
  for (const l of back_links) {
    const target = hovered === l.holder ? 0.07 : 0;
    l.lift += (target - l.lift) * Math.min(1, dt * 10);
    l.holder.position.y = l.lift + (reduceMotion ? 0 : Math.sin(t * 1.5 + l.hit.position.z) * 0.006);
  }

  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}

build().then(() => {
  document.getElementById("loading").classList.add("done");
  if (location.hash === "#back") { flip(); flipT = 1; flipStart = -1; camTween.start = performance.now() - 2000; }
  tick();
}).catch((e) => { console.error(e); showFallback(); });
