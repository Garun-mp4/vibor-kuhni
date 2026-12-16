import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export function start(host, reduced) {
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "low-power",
  });
  const canvas = renderer.domElement,
    scene = new T.Scene(),
    camera = new T.PerspectiveCamera(33, 1, 0.05, 30);
  renderer.setPixelRatio(Math.min(1.65, devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const mat = (color, roughness = 0.7, metalness = 0, map = null) =>
    new T.MeshStandardMaterial({ color, roughness, metalness, map });
  function grain() {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 512;
    const g = c.getContext("2d");
    g.fillStyle = "#be8759";
    g.fillRect(0, 0, 512, 512);
    let seed = 5;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 3800; i++) {
      const x = rand() * 520 - 4,
        y = rand() * 1024 - 512;
      g.strokeStyle = rand() > 0.42 ? "#512707" : "#ffe9ae";
      g.globalAlpha = rand() * 0.16;
      g.lineWidth = i < 300 ? rand() * 10 : rand();
      g.beginPath();
      g.moveTo(x, y);
      g.bezierCurveTo(
        x + Math.sin(x * 0.09) * 6,
        y + 175,
        x + rand() * 5,
        y + 280,
        x,
        y + 530,
      );
      g.stroke();
    }
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }
  const tex = grain(),
    oak = mat(0xffffff, 0.5, 0, tex),
    walnut = mat(0x885738, 0.5, 0, tex);
  const cream = mat(0xf6f1e7),
    core = mat(0x877b70),
    stone = mat(0xe4ddcc),
    black = mat(0x171719, 0.22, 0.35),
    steel = mat(0xa6a59f, 0.31, 0.48),
    glass = mat(0x292a2b, 0.14, 0.15),
    tile = mat(0xbcb8a8);
  const light = new T.MeshBasicMaterial({ color: 0xfff4ce });
  // Combine the static parts into one draw call per finish.
  const batches = new Map();
  function add(geo, m, x, y, z, rot = 0) {
    if (geo.index) geo = geo.toNonIndexed();
    geo.rotateY(rot);
    geo.translate(x, y, z);
    if (!batches.has(m)) batches.set(m, []);
    batches.get(m).push(geo);
  }
  function box(m, x, y, z, w, h, d, r = 0, rot = 0) {
    add(
      r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d),
      m,
      x,
      y,
      z,
      rot,
    );
  }
  function cyl(m, x, y, z, r, h, rt = r) {
    add(new T.CylinderGeometry(rt, r, h, 36), m, x, y, z);
  }
  function pipe(m, r, pts) {
    add(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(pts.map((a) => new T.Vector3(...a))),
        28,
        r,
        10,
        false,
      ),
      m,
      0,
      0,
      0,
    );
  }
  // Metres. Local x follows each wall, z points into the room.
  function run(side) {
    const put = (m, x, y, z, w, h, d, r) =>
      side ? box(m, z, y, x, d, h, w, r) : box(m, x, y, z, w, h, d, r);
    const len = side ? 2.36 : 3.18,
      st = side ? 0.63 : 0;
    put(core, (len + st) / 2, 0.47, 0.29, len - st - 0.008, 0.81, 0.58);
    put(core, (len + st) / 2, 0.05, 0.26, len - st, 0.1, 0.52);
    let pos = 0.63;
    for (const [w, drawers] of side
      ? [
          [0.58, 1],
          [0.58, 1],
          [0.57, 1],
        ]
      : [
          [0.64, 3],
          [0.64, 1],
          [0.63, 1],
          [0.64, 3],
        ]) {
      let y = 0.1;
      for (const h of drawers === 1 ? [0.76] : [0.34, 0.21, 0.21]) {
        put(
          cream,
          pos + w / 2,
          y + h / 2,
          0.6,
          w - 0.007,
          h - 0.009,
          0.044,
          0.004,
        );
        y += h;
      }
      pos += w;
    }
    put(stone, (len + st) / 2, 0.899, 0.32, len - st, 0.044, 0.64, 0.005);
    put(tile, (len + st) / 2, 1.22, 0.02, len - st, 0.6, 0.04);
    for (let x = st; x < len; x += 0.049)
      put(stone, x, 1.22, 0.041, 0.002, 0.59, 0.002);
    for (let y = 0.922; y < 1.51; y += 0.049)
      put(stone, (len + st) / 2, y, 0.041, len - st, 0.002, 0.002);
    for (const [y, h, d, count, m] of [
      [1.89, 0.78, 0.36, side ? 4 : 5, oak],
      [2.46, 0.36, 0.61, side ? 3 : 4, cream],
    ]) {
      const start = side ? d : 0,
        step = (len - start) / count;
      put(
        core,
        (start + len) / 2,
        y,
        d / 2 - 0.022,
        len - start,
        h - 0.01,
        d - 0.044,
      );
      for (let j = 0; j < count; j++)
        put(
          m,
          start + step * (j + 0.5),
          y,
          d - 0.022,
          step - 0.006,
          h - 0.006,
          0.044,
          0.004,
        );
      put(m, len + 0.001, y, d / 2, 0.01, h, d);
      put(m, (start + len) / 2, y + h / 2, d / 2, len - start, 0.006, d);
    }
    put(light, (len + st) / 2, 1.497, 0.3, len - st, 0.012, 0.024);
    put(cream, len + 0.001, 0.48, 0.299, 0.012, 0.78, 0.595);
  }
  run(false);
  run(true);
  // Inner return and tall appliance housing
  box(tile, 0.02, 1.22, 0.333, 0.04, 0.6, 0.583);
  box(cream, 3.5, 1.32, 0.289, 0.64, 2.64, 0.578, 0.005);
  for (const [y, h] of [
    [0.28, 0.39],
    [1.97, 0.61],
    [2.46, 0.36],
  ])
    box(cream, 3.5, y, 0.609, 0.632, h, 0.047, 0.005);
  for (const [y, h] of [
    [0.79, 0.61],
    [1.374, 0.536],
  ]) {
    box(black, 3.5, y, 0.61, 0.631, h, 0.055, 0.01);
    box(glass, 3.5, y - 0.04, 0.64, 0.51, h - 0.17, 0.014, 0.016);
    box(steel, 3.5, y + h / 2 - 0.057, 0.645, 0.62, 0.107, 0.019);
    box(black, 3.5, y + h / 2 - 0.057, 0.656, 0.21, 0.087, 0.014);
    for (const x of [3.29, 3.71])
      add(
        new T.CylinderGeometry(0.032, 0.032, 0.026, 24).rotateX(Math.PI / 2),
        steel,
        x,
        y + h / 2 - 0.057,
        0.666,
      );
    box(steel, 3.5, y + h / 2 - 0.155, 0.688, 0.53, 0.024, 0.044, 0.008);
  }
  box(black, 2.03, 0.928, 0.34, 0.62, 0.014, 0.48, 0.006);
  for (const x of [1.89, 2.17])
    for (const z of [0.23, 0.45])
      add(
        new T.TorusGeometry(0.09, 0.0014, 6, 40).rotateX(Math.PI / 2),
        steel,
        x,
        0.937,
        z,
      );
  box(steel, 0.355, 0.924, 1.32, 0.443, 0.01, 0.77, 0.006);
  box(black, 0.355, 0.93, 1.32, 0.415, 0.01, 0.74, 0.004);
  for (const z of [1.18, 1.56])
    box(glass, 0.355, 0.935, z, 0.38, 0.008, z === 1.18 ? 0.429 : 0.251, 0.004);
  cyl(steel, 0.102, 1.04, 1.3, 0.032, 0.24);
  pipe(steel, 0.014, [
    [0.102, 1.1, 1.3],
    [0.102, 1.28, 1.3],
    [0.14, 1.35, 1.3],
    [0.25, 1.36, 1.3],
    [0.31, 1.31, 1.3],
    [0.31, 1.22, 1.3],
  ]);
  pipe(steel, 0.009, [
    [0.102, 1.08, 1.3],
    [0.102, 1.08, 1.37],
    [0.102, 1.15, 1.37],
  ]);
  // Dining group
  cyl(walnut, 2.28, 0.755, 1.96, 0.513, 0.055);
  cyl(walnut, 2.28, 0.364, 1.96, 0.225, 0.73, 0.11);
  walnut.side = T.DoubleSide;
  const cloth = mat(0xaa8e72);
  for (const sign of [-1, 1]) {
    const x = 2.28 + sign * 0.725;
    cyl(cloth, x, 0.458, 1.96, 0.216, 0.074);
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        cyl(
          walnut,
          x + a * 0.146,
          0.218,
          1.96 + b * 0.146,
          0.016,
          0.436,
          0.025,
        );
    for (const b of [-1, 1])
      cyl(walnut, x + sign * 0.167, 0.631, 1.96 + b * 0.15, 0.019, 0.36);
    add(
      new T.CylinderGeometry(0.233, 0.23, 0.15, 36, 1, true, -1.19, 2.38),
      walnut,
      x,
      0.77,
      1.96,
      (sign * Math.PI) / 2,
    );
  }

  cyl(cream, 2.29, 0.88, 1.93, 0.085, 0.185, 0.049);
  const leaf = mat(0x506135);
  for (let i = 0; i < 7; i++) {
    const dx = Math.cos(i * 2.4) * 0.12,
      dz = Math.sin(i * 2.4) * 0.14,
      y = 1.14 + i * 0.032;
    pipe(leaf, 0.003, [
      [2.29, 0.965, 1.93],
      [2.29 + dx * 0.5, 1.06, 1.93 + dz * 0.5],
      [2.29 + dx, y, 1.93 + dz],
    ]);
    for (let j = 0; j < 3; j++)
      add(
        new T.SphereGeometry(1, 8, 6)
          .scale(0.025, 0.069, 0.012)
          .rotateZ(j % 2 ? 0.84 : -0.7),
        leaf,
        2.29 + dx * (1 - j * 0.1),
        y - 0.05 * j,
        1.93 + dz,
        i,
      );
  }
  for (const [m, parts] of batches) {
    const mesh = new T.Mesh(mergeGeometries(parts), m);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    parts.forEach((g) => g.dispose());
  }
  batches.clear();
  const floor = new T.Mesh(
    new T.PlaneGeometry(30, 30),
    new T.ShadowMaterial({ opacity: 0.16 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const sun = new T.DirectionalLight(0xfff4df, 2.05);
  sun.position.set(5, 8, 4);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -5,
    right: 5,
    bottom: -5,
    top: 5,
    near: 0.1,
    far: 18,
  });
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.normalBias = 0.008;
  sun.shadow.radius = 3;
  scene.add(sun, new T.HemisphereLight(0xfffaff, 0xded8d2, 1.55));
  for (const [x, z] of [
    [0.48, 1.39],
    [1.22, 0.43],
    [2.48, 0.43],
  ]) {
    const led = new T.PointLight(0xffd69a, 0.52, 1.1, 1.4);
    led.position.set(x, 1.395, z);
    scene.add(led);
  }
  const views = [
    [1.78, 1.2, 1.08, 0.54, 0.39, 1],
    [0.34, 1.07, 1.32, 1.12, 0.42, 0.4],
    [3.1, 1.26, 0.55, -0.25, 0.25, 0.48],
  ];
  let state = views[0].slice(),
    base,
    anim;
  function draw() {
    const [x, y, z, a, b, r] = state;
    camera.position.set(
      x + base * r * Math.sin(a) * Math.cos(b),
      y + base * r * Math.sin(b),
      z + base * r * Math.cos(a) * Math.cos(b),
    );
    camera.lookAt(x, y, z);
    renderer.render(scene, camera);
  }
  function resize() {
    const w = host.clientWidth,
      h = host.clientHeight;
    base = Math.max(7.12, 8.75 / (w / h));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    draw();
  }
  resize();
  host.replaceChildren(canvas);
  new ResizeObserver(resize).observe(host);
  const buttons = document.querySelectorAll("#views button");
  function view(i) {
    cancelAnimationFrame(anim);
    buttons.forEach((b, j) => {
      b.classList.toggle("active", i === j);
      b.setAttribute("aria-pressed", i === j);
    });
    const from = state.slice(),
      start = performance.now();
    function tick(now) {
      const f = reduced ? 1 : Math.min(1, (now - start) / 650);
      state = from.map(
        (v, k) => v + (views[i][k] - v) * (0.5 - 0.5 * Math.cos(Math.PI * f)),
      );
      draw();
      if (f < 1) anim = requestAnimationFrame(tick);
    }
    tick(start);
  }
  buttons.forEach((b, i) => (b.onclick = () => view(i)));
  document.querySelector("#reset").onclick = () => view(0);
  document.querySelectorAll("[data-zoom]").forEach(
    (b) =>
      (b.onclick = () => {
        cancelAnimationFrame(anim);
        state[5] = T.MathUtils.clamp(
          state[5] * Number(b.dataset.zoom),
          0.32,
          1.42,
        );
        draw();
      }),
  );
  let last;
  canvas.onpointerdown = (e) => {
    cancelAnimationFrame(anim);
    canvas.setPointerCapture(e.pointerId);
    last = [e.clientX, e.clientY];
  };
  canvas.onpointermove = (e) => {
    if (!canvas.hasPointerCapture(e.pointerId) || !last) return;
    state[3] = T.MathUtils.clamp(
      state[3] - (e.clientX - last[0]) * 0.008,
      -0.36,
      1.86,
    );
    state[4] = T.MathUtils.clamp(
      state[4] + (e.clientY - last[1]) * 0.006,
      0.05,
      1.14,
    );
    last = [e.clientX, e.clientY];
    cancelAnimationFrame(anim);
    anim = requestAnimationFrame(draw);
  };
}
