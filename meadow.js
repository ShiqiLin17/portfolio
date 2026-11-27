// A pastel poppy meadow drawn behind the whole page with three.js.
// Layers, from front to back: wind-blown grass and poppies, the meadow floor,
// seven rolling hill ridges fading into a pastel haze, soft clouds and a sky.
// Scrolling the page walks the camera slowly through the meadow.
import * as THREE from "./vendor/three.module.min.js";

const canvas = document.getElementById("meadow");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const small = Math.min(window.innerWidth, window.innerHeight) < 700;
const weak = small || (navigator.hardwareConcurrency || 4) <= 4;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
} catch (e) {
  document.documentElement.classList.add("no-webgl");
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, weak ? 1.25 : 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;

const FOG = new THREE.Color("#f3e0ee");
const FOG_NEAR = 30, FOG_FAR = 700;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(FOG, FOG_NEAR, FOG_FAR);
const camera = new THREE.PerspectiveCamera(48, 1, 0.05, 2000);

scene.add(new THREE.HemisphereLight("#fff6f0", "#a6cfa0", 1.35));
const sun = new THREE.DirectionalLight("#fff1e0", 1.6);
sun.position.set(40, 60, -80);
scene.add(sun);

/* ---------- small helpers ---------- */
let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const range = (a, b) => a + (b - a) * rnd();
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

// gentle rolling ground under the grass
const groundH = (x, z) =>
  0.45 * Math.sin(x * 0.06 + 1.3) * Math.cos(z * 0.045) +
  0.25 * Math.sin(x * 0.13 + z * 0.09) +
  0.12 * Math.sin(x * 0.31 - z * 0.27) +
  Math.max(0, -z - 40) * 0.035;

const fogChunk = /* glsl */ `
  float fogF = smoothstep(uFogNear, uFogFar, vDepth);
  col = mix(col, uFog, fogF);
`;
const common = {
  uTime: { value: 0 },
  uFog: { value: FOG },
  uFogNear: { value: FOG_NEAR },
  uFogFar: { value: FOG_FAR },
};
const windGLSL = /* glsl */ `
  uniform float uTime;
  float wind(vec3 o) {
    return sin(uTime * 1.6 + o.x * 0.35 + o.z * 0.22) * 0.55
         + sin(uTime * 0.85 + o.x * 0.09 - o.z * 0.13) * 0.45
         + sin(uTime * 3.1 + o.x * 1.7 + o.z * 1.3) * 0.12;
  }
`;

/* ---------- sky ---------- */
{
  const geo = new THREE.SphereGeometry(1500, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color("#b9d4f4") },
      mid: { value: new THREE.Color("#e3d6f4") },
      low: { value: new THREE.Color("#fde0d8") },
      sunDir: { value: new THREE.Vector3(0.25, 0.1, -1).normalize() },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 top, mid, low, sunDir; varying vec3 vDir;
      void main(){
        float h = clamp(vDir.y, -0.2, 1.0);
        vec3 c = mix(low, mid, smoothstep(0.0, 0.22, h));
        c = mix(c, top, smoothstep(0.18, 0.75, h));
        float s = max(dot(normalize(vDir), sunDir), 0.0);
        c += vec3(1.0, 0.93, 0.82) * (pow(s, 40.0) * 0.55 + pow(s, 6.0) * 0.12);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  scene.add(new THREE.Mesh(geo, mat));
}

/* ---------- clouds: soft stacked puffs ---------- */
const clouds = [];
{
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.45, "rgba(255,250,250,.75)");
  grad.addColorStop(1, "rgba(255,245,248,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const tints = ["#ffffff", "#fff4f6", "#f9f2ff", "#fff8ef"];
  for (let i = 0; i < 9; i++) {
    const grp = new THREE.Group();
    const n = 6 + Math.floor(rnd() * 5);
    const mat = new THREE.SpriteMaterial({ map: tex, color: pick(tints), transparent: true, opacity: 0.9, depthWrite: false, fog: false });
    for (let j = 0; j < n; j++) {
      const s = new THREE.Sprite(mat);
      const k = range(28, 60);
      s.scale.set(k * 1.5, k, 1);
      s.position.set(range(-60, 60), range(-6, 12) + (j % 2) * 6, range(-10, 10));
      grp.add(s);
    }
    grp.position.set(range(-700, 700), range(90, 220), range(-650, -1000));
    grp.userData.speed = range(1.2, 3.2);
    scene.add(grp);
    clouds.push(grp);
  }
}

/* ---------- hill layers fading into the haze ---------- */
// soft round dots for far-off poppies
const dotMaterial = (size) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { ...common, uSize: { value: size }, uScale: { value: 1 } },
  vertexShader: /* glsl */ `
    attribute vec3 color; uniform float uSize, uScale; varying vec3 vCol; varying float vDepth;
    void main(){
      vCol = color;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vDepth = -mv.z;
      gl_PointSize = max(1.5, uScale * uSize * 900.0 / vDepth);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uFog; uniform float uFogNear, uFogFar; varying vec3 vCol; varying float vDepth;
    void main(){
      float d = length(gl_PointCoord - 0.5);
      float a = smoothstep(0.5, 0.3, d);
      if (a < 0.03) discard;
      vec3 col = vCol;
      ${fogChunk}
      gl_FragColor = vec4(col, a);
      #include <colorspace_fragment>
    }`,
});
const dotMats = [];
const HILLS = [
  { z: -95, h: 7, d: 70, color: "#a9d7a4", poppies: 2600, trees: 10 },
  { z: -140, h: 14, d: 80, color: "#bde3b3", poppies: 2200, trees: 9 },
  { z: -195, h: 24, d: 90, color: "#a9dcc9", poppies: 1400, trees: 8 },
  { z: -260, h: 36, d: 100, color: "#c3e6d6", poppies: 700, trees: 6 },
  { z: -340, h: 52, d: 110, color: "#c9d7f0", poppies: 0, trees: 0 },
  { z: -440, h: 74, d: 120, color: "#d9cdf0", poppies: 0, trees: 0 },
  { z: -560, h: 102, d: 140, color: "#efd6ea", poppies: 0, trees: 0 },
];
const POPPY_COLORS = ["#f49b92", "#f7b3a3", "#f5c0c6", "#f28d84", "#f9cdb4", "#fde9e4"];
const ridge = (L, i, x) => {
  const p = i * 1.7;
  return L.h * (0.55 + 0.28 * Math.sin(x * 0.008 + p) + 0.14 * Math.sin(x * 0.021 + p * 2.1) + 0.06 * Math.sin(x * 0.057 + p * 3.3));
};
const hillY = (L, i, x, v) => ridge(L, i, x) * Math.pow(Math.max(0, Math.sin(Math.PI * v)), 0.75) - 2;

{
  const treeTrunk = new THREE.CylinderGeometry(0.25, 0.4, 3, 6).translate(0, 1.5, 0);
  const treeTop = new THREE.IcosahedronGeometry(2.6, 2).translate(0, 4.6, 0);
  const trees = [];
  HILLS.forEach((L, i) => {
    const W = 1500;
    const geo = new THREE.PlaneGeometry(W, L.d, 240, 14);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k), z = pos.getZ(k);
      const v = (z + L.d / 2) / L.d;
      pos.setY(k, hillY(L, i, x, 1 - v));
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: L.color, emissive: L.color, emissiveIntensity: i < 2 ? 0.05 : 0.18 + i * 0.05, fog: i < 2 }));
    mesh.position.z = L.z;
    scene.add(mesh);

    // poppy speckles across the near hills
    if (L.poppies) {
      const pts = new Float32Array(L.poppies * 3);
      const cols = new Float32Array(L.poppies * 3);
      const c = new THREE.Color();
      for (let k = 0; k < L.poppies; k++) {
        // clumps: pick a patch centre, scatter around it
        const cx = range(-420, 420), v = range(0.15, 0.85);
        const x = cx + range(-12, 12) * rnd();
        pts[k * 3] = x;
        pts[k * 3 + 1] = hillY(L, i, x, v) + 0.4;
        pts[k * 3 + 2] = L.z + (0.5 - (1 - v)) * L.d;
        c.set(pick(POPPY_COLORS));
        cols[k * 3] = c.r; cols[k * 3 + 1] = c.g; cols[k * 3 + 2] = c.b;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pts, 3));
      g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
      scene.add(new THREE.Points(g, (() => { const m = dotMaterial(0.5 - i * 0.07); dotMats.push(m); return m; })()));
    }
    for (let t = 0; t < L.trees; t++) {
      const x = range(-300, 300), v = range(0.35, 0.65);
      trees.push({ x, y: hillY(L, i, x, v) - 0.5, z: L.z + (0.5 - (1 - v)) * L.d, s: range(0.8, 1.5) * (1 + i * 0.35) });
    }
  });

  const TREE_COLORS = ["#a8dcb2", "#c2e6b6", "#f7c9d3", "#f6d6e0", "#b3e0d0"];
  const trunks = new THREE.InstancedMesh(treeTrunk, new THREE.MeshLambertMaterial({ color: "#c7a99a" }), trees.length);
  const tops = new THREE.InstancedMesh(treeTop, new THREE.MeshLambertMaterial({ color: "#ffffff", emissive: "#ffffff", emissiveIntensity: 0.12 }), trees.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
  trees.forEach((t, k) => {
    m.compose(p.set(t.x, t.y, t.z), q, s.setScalar(t.s));
    trunks.setMatrixAt(k, m);
    tops.setMatrixAt(k, m);
    tops.setColorAt(k, c.set(pick(TREE_COLORS)));
  });
  scene.add(trunks, tops);
}

/* ---------- meadow floor ---------- */
{
  const geo = new THREE.PlaneGeometry(420, 200, 160, 80);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -60);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const a = new THREE.Color("#93c88f"), b = new THREE.Color("#b5dc9f"), c = new THREE.Color();
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), z = pos.getZ(k);
    pos.setY(k, groundH(x, z) - 0.02);
    c.copy(a).lerp(b, 0.5 + 0.5 * Math.sin(x * 0.21 + z * 0.17) * Math.cos(z * 0.11));
    cols[k * 3] = c.r; cols[k * 3 + 1] = c.g; cols[k * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  scene.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true })));
}

/* ---------- grass: instanced blades that sway in the wind ---------- */
function bladeGeometry() {
  const seg = 5, v = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const y = i / seg;
    const w = 0.5 * Math.pow(1 - y, 0.85);
    v.push(-w, y, 0, w, y, 0);
  }
  for (let i = 0; i < seg; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  g.setIndex(idx);
  return g;
}
function scatter(n, zNear, zFar, w0, slope) {
  const out = [];
  for (let k = 0; k < n; k++) {
    const z = range(zFar, zNear);
    const hw = w0 + (zNear - z) * slope;
    const x = range(-hw, hw);
    out.push([x, groundH(x, z), z]);
  }
  return out;
}
{
  const count = weak ? 45000 : 110000;
  const spots = [
    ...scatter(Math.floor(count * 0.8), 9, -58, 3, 0.5),
    ...scatter(Math.floor(count * 0.2), -58, -105, 33, 0.6),
  ];
  const geo = bladeGeometry();
  const off = new Float32Array(spots.length * 3);
  const prm = new Float32Array(spots.length * 4);
  spots.forEach(([x, y, z], k) => {
    const far = z < -58 ? 1.7 : 1;
    off.set([x, y, z], k * 3);
    prm.set([range(0.28, 0.72) * far, range(0, Math.PI), range(-0.15, 0.25), rnd()], k * 4);
  });
  geo.setAttribute("iOffset", new THREE.InstancedBufferAttribute(off, 3));
  geo.setAttribute("iParams", new THREE.InstancedBufferAttribute(prm, 4));
  geo.instanceCount = spots.length;
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      ...common,
      uBase: { value: new THREE.Color("#79b884") },
      uTip: { value: new THREE.Color("#dcf2bd") },
      uWidth: { value: 0.07 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 iOffset; attribute vec4 iParams;
      uniform float uWidth;
      varying float vY; varying float vJit; varying float vDepth;
      ${windGLSL}
      void main(){
        float y = position.y, h = iParams.x, yaw = iParams.y;
        float w = wind(iOffset);
        float bend = (iParams.z + 0.25 + w * 0.32) * y * y * h;
        vec3 p = vec3(position.x * uWidth * (0.8 + h), y * h, 0.0);
        p = vec3(p.x * cos(yaw), p.y, p.x * sin(yaw));
        p += vec3(bend * 0.75, -abs(bend) * 0.25, bend * 0.45);
        vec4 mv = modelViewMatrix * vec4(p + iOffset, 1.0);
        vY = y; vJit = iParams.w; vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uBase, uTip, uFog; uniform float uFogNear, uFogFar;
      varying float vY; varying float vJit; varying float vDepth;
      void main(){
        vec3 col = mix(uBase, uTip, pow(vY, 1.3));
        col *= 0.86 + 0.26 * vJit;
        col = mix(col, vec3(0.97, 0.86, 0.8), smoothstep(0.75, 1.0, vY) * 0.25 * vJit);
        ${fogChunk}
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
}

/* ---------- poppies: stem, four cupped petals, dark seed head ---------- */
function poppyGeometry() {
  const pos = [], part = [], idx = [];
  const add = (x, y, z, p) => { pos.push(x, y, z); part.push(p); return pos.length / 3 - 1; };
  // stem: a thin ribbon from the ground to the head (y 0..1, head at 1)
  const seg = 6;
  for (let i = 0; i <= seg; i++) {
    const y = i / seg;
    add(-0.012, y, 0, 0); add(0.012, y, 0, 0);
  }
  for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  // petals: four broad, cupped fans around the head, facing up and a little forward
  const R = 0.11, rings = 4, fan = 8;
  for (let p = 0; p < 4; p++) {
    const a0 = (p / 4) * Math.PI * 2 + 0.3;
    const centre = add(0, 1, 0, 1);
    const grid = [];
    for (let r = 1; r <= rings; r++) {
      const row = [];
      const rr = (r / rings) * R;
      for (let f = 0; f <= fan; f++) {
        const a = a0 - 0.95 + (f / fan) * 1.9;
        const edge = 1 - 0.18 * Math.pow(Math.abs(f / fan - 0.5) * 2, 2); // rounded petal tip
        const d = rr * edge;
        const cup = Math.pow(r / rings, 1.6) * 0.075;
        row.push(add(Math.cos(a) * d, 1 + cup, Math.sin(a) * d, 1 + r / rings));
      }
      grid.push(row);
    }
    for (let f = 0; f < fan; f++) idx.push(centre, grid[0][f], grid[0][f + 1]);
    for (let r = 0; r < rings - 1; r++)
      for (let f = 0; f < fan; f++) {
        const a = grid[r][f], b = grid[r][f + 1], c = grid[r + 1][f], d = grid[r + 1][f + 1];
        idx.push(a, c, b, b, c, d);
      }
  }
  // seed head: a small dark dome in the middle
  const cTop = add(0, 1.035, 0, 3);
  const ring = [];
  for (let f = 0; f <= 10; f++) {
    const a = (f / 10) * Math.PI * 2;
    ring.push(add(Math.cos(a) * 0.025, 1.012, Math.sin(a) * 0.025, 3));
  }
  for (let f = 0; f < 10; f++) idx.push(cTop, ring[f], ring[f + 1]);

  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("part", new THREE.Float32BufferAttribute(part, 1));
  g.setIndex(idx);
  return g;
}
{
  const n = weak ? 2200 : 5200;
  const spots = [];
  // poppies grow in drifts, so scatter clumps rather than evenly
  while (spots.length < n) {
    const z = range(-95, 4.5);
    const hw = 3 + (8 - z) * 0.6;
    const cx = range(-hw, hw);
    const m = 4 + Math.floor(rnd() * 14);
    for (let k = 0; k < m && spots.length < n; k++) {
      const x = cx + range(-1.6, 1.6), zz = z + range(-1.6, 1.6);
      spots.push([x, groundH(x, zz), zz]);
    }
  }
  const geo = poppyGeometry();
  const off = new Float32Array(n * 3), prm = new Float32Array(n * 4), col = new Float32Array(n * 3);
  const c = new THREE.Color();
  spots.forEach(([x, y, z], k) => {
    const far = z < -40 ? 1.6 : 1;
    off.set([x, y, z], k * 3);
    // height, size, tilt toward camera, yaw
    prm.set([range(0.55, 0.95) * far, range(0.85, 1.35) * far, range(0.25, 0.75), range(-0.6, 0.6)], k * 4);
    c.set(pick(POPPY_COLORS));
    col.set([c.r, c.g, c.b], k * 3);
  });
  geo.setAttribute("iOffset", new THREE.InstancedBufferAttribute(off, 3));
  geo.setAttribute("iParams", new THREE.InstancedBufferAttribute(prm, 4));
  geo.setAttribute("iColor", new THREE.InstancedBufferAttribute(col, 3));
  geo.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...common, uStem: { value: new THREE.Color("#8cc08c") }, uSeed: { value: new THREE.Color("#5f5468") } },
    vertexShader: /* glsl */ `
      attribute vec3 iOffset; attribute vec4 iParams; attribute vec3 iColor; attribute float part;
      varying float vPart; varying vec3 vCol; varying float vDepth;
      ${windGLSL}
      void main(){
        float h = iParams.x, s = iParams.y, tilt = iParams.z, yaw = iParams.w;
        vec3 p = position;
        bool head = part > 0.5;
        if (head) {
          // the flower head: scale, tip it toward the viewer, then lift it to the top of the stem
          vec3 q = (p - vec3(0.0, 1.0, 0.0)) * s;
          float ct = cos(tilt), st = sin(tilt);
          q = vec3(q.x, q.y * ct - q.z * st, q.y * st + q.z * ct);
          float cy = cos(yaw), sy = sin(yaw);
          q = vec3(q.x * cy + q.z * sy, q.y, -q.x * sy + q.z * cy);
          p = vec3(0.0, h, 0.0) + q;
        } else {
          p = vec3(p.x, p.y * h, 0.0);
        }
        float y = clamp(p.y / h, 0.0, 1.0);
        float w = wind(iOffset * 1.3 + 4.0);
        float bend = (0.18 + w * 0.3) * y * y * h;
        p += vec3(bend * 0.8, -abs(bend) * 0.2, bend * 0.35);
        vec4 mv = modelViewMatrix * vec4(p + iOffset, 1.0);
        vPart = part; vCol = iColor; vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uStem, uSeed, uFog; uniform float uFogNear, uFogFar;
      varying float vPart; varying vec3 vCol; varying float vDepth;
      void main(){
        vec3 col;
        if (vPart < 0.5) col = uStem;
        else if (vPart > 2.5) col = uSeed;
        else {
          float r = vPart - 1.0;               // 0 at the centre, 1 at the petal edge
          col = vCol * (0.78 + 0.32 * r);      // deeper at the base, glowing at the edge
          col = mix(uSeed, col, smoothstep(0.0, 0.3, r) * 0.85 + 0.15);
        }
        ${fogChunk}
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
}

/* ---------- loose petals drifting on the breeze ---------- */
const petals = (() => {
  const n = weak ? 90 : 200;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), phase = new Float32Array(n);
  const c = new THREE.Color();
  for (let k = 0; k < n; k++) {
    pos.set([range(-14, 14), range(0.3, 6), range(-30, 6)], k * 3);
    c.set(pick(POPPY_COLORS));
    col.set([c.r, c.g, c.b], k * 3);
    phase[k] = rnd() * 6.28;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setAttribute("phase", new THREE.BufferAttribute(phase, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: common.uTime, uScale: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 color; attribute float phase; uniform float uTime, uScale;
      varying vec3 vCol; varying float vRot;
      void main(){
        vCol = color; vRot = phase + uTime * (0.6 + fract(phase) );
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = uScale * 26.0 / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vCol; varying float vRot;
      void main(){
        vec2 p = gl_PointCoord - 0.5;
        float c = cos(vRot), s = sin(vRot);
        p = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
        float d = length(p * vec2(1.0, 1.9 + 0.8 * sin(vRot * 1.7)));
        float a = smoothstep(0.5, 0.36, d);
        if (a < 0.02) discard;
        gl_FragColor = vec4(vCol * (0.9 + 0.2 * p.y), a * 0.95);
        #include <colorspace_fragment>
      }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  scene.add(pts);
  return { g, n, mat };
})();

/* ---------- camera: scroll walks through the meadow ---------- */
let scrollP = 0, targetP = 0;
let mx = 0, my = 0, tmx = 0, tmy = 0;
const updateScroll = () => {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  targetP = max > 0 ? window.scrollY / max : 0;
};
window.addEventListener("scroll", updateScroll, { passive: true });
window.addEventListener("pointermove", (e) => {
  tmx = (e.clientX / window.innerWidth) * 2 - 1;
  tmy = (e.clientY / window.innerHeight) * 2 - 1;
}, { passive: true });
updateScroll();
scrollP = targetP;

function placeCamera() {
  const p = scrollP;
  const z = 7 - p * 28;
  const x = Math.sin(p * Math.PI * 1.4) * 2.2 + mx * 0.5;
  const y = groundH(x, z) + 1.05 + Math.sin(p * Math.PI) * 0.9 - my * 0.15;
  camera.position.set(x, y, z);
  camera.lookAt(x * 0.6 + mx * 1.5, y + 1.2 - p * 0.4 - my * 0.6, z - 40);
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // keep a wide view on tall phone screens
  camera.fov = w / h < 0.8 ? 62 : 48;
  camera.updateProjectionMatrix();
  petals.mat.uniforms.uScale.value = h / 900 * renderer.getPixelRatio();
  dotMats.forEach((m) => (m.uniforms.uScale.value = h / 900 * renderer.getPixelRatio()));
}
window.addEventListener("resize", resize);
resize();

const clock = new THREE.Clock();
let visible = true;
document.addEventListener("visibilitychange", () => { visible = !document.hidden; if (visible) clock.getDelta(); });

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = reduceMotion ? 0 : (common.uTime.value += dt);
  scrollP += (targetP - scrollP) * Math.min(1, dt * 4);
  mx += (tmx - mx) * Math.min(1, dt * 2.5);
  my += (tmy - my) * Math.min(1, dt * 2.5);
  placeCamera();

  if (!reduceMotion) {
    for (const c of clouds) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 900) c.position.x = -900;
    }
    // petals ride the breeze and loop around the camera
    const a = petals.g.attributes.position, ph = petals.g.attributes.phase;
    const cz = camera.position.z;
    for (let k = 0; k < petals.n; k++) {
      let x = a.getX(k), y = a.getY(k), z = a.getZ(k);
      const f = ph.getX(k);
      x += dt * (1.1 + Math.sin(t * 0.7 + f) * 0.6);
      y += dt * Math.sin(t * 1.3 + f * 2) * 0.35 - dt * 0.12;
      z += dt * Math.cos(t * 0.5 + f) * 0.3;
      if (x > camera.position.x + 14) x -= 28;
      if (y < 0.2) y = range(3, 6);
      if (z > cz + 4) z -= 34;
      if (z < cz - 30) z += 34;
      a.setXYZ(k, x, y, z);
    }
    a.needsUpdate = true;
  }
  renderer.render(scene, camera);
}

renderer.setAnimationLoop(() => { if (visible) frame(); });
document.documentElement.classList.add("meadow-ready");
