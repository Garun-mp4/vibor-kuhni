import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
export async function start(host, reduced, selected, onLoss) {
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "low-power",
  });
  const canvas = renderer.domElement,
    scene = new T.Scene(),
    camera = new T.PerspectiveCamera(33, 1, 0.08, 30);
  renderer.setPixelRatio(Math.min(1.65, devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const loader = new T.TextureLoader();
  const [tex, wood, marble] = await Promise.all(
    ["oak_veneer_01", "natural_walnut_veneer", "marble_01"].map(
      async (name) => {
        const texture = await loader.loadAsync("/" + name + ".webp");
        texture.colorSpace = T.SRGBColorSpace;
        texture.wrapS = texture.wrapT = T.RepeatWrapping;
        texture.anisotropy = Math.min(
          8,
          renderer.capabilities.getMaxAnisotropy(),
        );
        return texture;
      },
    ),
  );
  marble.offset.set(0.025, 0.025);
  marble.repeat.set(0.2, 0.2);

  // Prefilter a small indoor environment once for metal and appliance reflections.
  const room = new RoomEnvironment(),
    pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, 0.03, 0.1, 30, {
    size: 128,
  }).texture;
  scene.environmentIntensity = 0.42;
  pmrem.dispose();
  room.dispose();
  const mat = (color, roughness = 0.7, metalness = 0, map = null) =>
    new T.MeshStandardMaterial({ color, roughness, metalness, map });
  const oak = mat(0xe0b28f, 0.44, 0, tex),
    walnut = mat(0x8e613b, 0.45, 0, wood);
  const cream = mat(0xeee9df, 0.48),
    core = mat(0x463c32),
    stone = mat(0xfff9f3, 0.34, 0, marble),
    black = mat(0x101112, 0.23, 0.32),
    steel = mat(0xa7a6a4, 0.25, 0.88),
    glass = mat(0x17181a, 0.1, 0.53),
    tile = mat(0x979281, 0.4);
  oak.bumpMap = tex;
  oak.bumpScale = 0.001;
  const light = new T.MeshBasicMaterial({ color: 0xfff4ce });
  // Analytic contact shadows, strip lighting and soft daylight in room coordinates.
  // This costs no additional screen passes on phones.
  for (const m of [
    cream,
    oak,
    core,
    stone,
    tile,

    walnut,
    steel,
    glass,
    black,
  ]) {
    m.onBeforeCompile = (shader) => {
      shader.vertexShader =
        "varying vec3 roomPos;\n" +
        shader.vertexShader.replace(
          "#include <worldpos_vertex>",
          "#include <worldpos_vertex>\n roomPos=(modelMatrix*vec4(transformed,1.)).xyz;",
        );
      shader.fragmentShader =
        "varying vec3 roomPos;\n" +
        shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `
       vec3 p=roomPos;
       float d=min(p.x,p.z);
       float ao=1.-.33*exp(-abs(p.y-2.64)*9.);
       ao*=1.-.26*exp(-abs(p.x-.62)*10.)*exp(-abs(p.z-.62)*10.);
       ao*=1.-.28*exp(-abs(p.x-3.18)*13.)*exp(-abs(p.z-.6)*4.);
       if(p.y<.10){
        ao*=.22+.78*smoothstep(.5,.91,d);
        ao*=.99-.78*exp(-pow(length(p.xz-vec2(2.28,1.96))/.52,2.));
        vec2 delta=abs(abs(p.xz-vec2(2.28,1.96))-vec2(.725,0.))-.146;
        ao*=1.-.67*exp(-length(delta)*21.);
       }
       if(p.y>1.49 && p.y<2.28 && d<.38) ao*=1.-.64*exp((p.y-2.28)*5.);
       if(p.y<.88) ao*=.65+.35*smoothstep(.05,.87,p.y);
       if(p.y<.92) ao*=1.-.36*exp(-abs(p.y-.87)*50.);
       if(p.y>.919&&p.y<.923){
         ao*=.38+.62*smoothstep(.04,.16,d);
         ao*=.4+.6*smoothstep(.02,.19,abs(p.x-3.18));
         ao*=.3+.7*smoothstep(.06,.17,length(p.xz-vec2(2.86,.32)));
         ao*=.35+.65*smoothstep(.04,.15,length(vec2(abs(p.x-1.37)-.09,p.z-.213)));
       }
       if(p.y>.765&&p.y<.779){
         ao*=.18+.82*smoothstep(.065,.19,length(p.xz-vec2(2.49,1.87)));
         ao*=.29+.71*smoothstep(.04,.16,length(p.xz-vec2(2.09,2.05)));
       }
       float beam=p.x-p.z*.47+p.y*.85;
       float sunshine=smoothstep(.62,.85,beam)*(1.-smoothstep(2.97,3.2,beam));
       sunshine*=smoothstep(.0,.11,abs(beam-2.44));
       outgoingLight*=ao*(.76+sunshine*vec3(.42,.31,.18));
       if(p.y>=.919 && p.y<1.51 && p.x<3.19 && p.z<2.36 && d<.65){
        float strip=exp(-abs(p.y-1.505)*6.)*exp(-max(0.,d-.055)*42.);
        float bounce=exp(-abs(p.y-.92)*18.)*exp(-abs(d-.3)*2.);
        outgoingLight+=vec3(1.,.68,.36)*(strip*1.50+bounce*.085);
       }
       #include <opaque_fragment>`,
        );
    };
  }
  // Combine the static parts into one draw call per finish.
  const batches = new Map();
  function add(geo, m, x, y, z, rot = 0) {
    if (geo.index) geo = geo.toNonIndexed();
    geo.rotateY(rot);
    geo.translate(x, y, z);
    if (m === oak) {
      const uv = geo.attributes.uv,
        pos = geo.attributes.position;
      for (let i = 0; i < uv.count; i++)
        uv.setXY(i, (pos.getX(i) + pos.getZ(i)) * 0.62, pos.getY(i) * 0.65);
    }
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
      st = side ? 0.042 : 0;
    put(
      core,
      (len + st) / 2,
      side ? 0.365 : 0.47,
      0.29,
      len - st - 0.008,
      side ? 0.595 : 0.81,
      0.58,
    );
    put(core, (len + st) / 2, 0.858, 0.56, len - st, 0.037, 0.032);
    put(steel, (len + st) / 2, 0.868, 0.567, len - st, 0.022, 0.015);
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
          h - 0.012,
          0.044,
          0.004,
        );
        y += h;
      }
      pos += w;
    }
    if (!side) put(stone, 1.59, 0.899, 0.32, 3.18, 0.044, 0.64, 0.004);
    else {
      put(stone, 0.8, 0.899, 0.32, 0.32, 0.044, 0.64, 0.002);
      put(stone, 2.02, 0.899, 0.32, 0.68, 0.044, 0.64, 0.002);
      for (const x of [0.08, 0.56])
        put(stone, 1.32, 0.899, x, 0.72, 0.044, 0.16, 0.002);
    }
    put(tile, (len + st) / 2, 1.22, 0.02, len - st, 0.6, 0.04);
    for (let x = st; x < len; x += 0.049)
      put(core, x, 1.22, 0.041, 0.001, 0.59, 0.001);
    for (let y = 0.922; y < 1.51; y += 0.049)
      put(core, (len + st) / 2, y, 0.041, len - st, 0.001, 0.001);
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
          step - 0.009,
          h - 0.006,
          0.044,
          0.004,
        );
      put(m, len + 0.001, y, d / 2, 0.01, h, d);
      put(m, (start + len) / 2, y + h / 2, d / 2, len - start, 0.006, d);
    }
    put(light, (len + st) / 2, 1.497, 0.34, len - st, 0.012, 0.027);
    put(cream, len + 0.001, 0.48, 0.299, 0.012, 0.78, 0.595);
  }
  run(false);
  run(true);
  // Inner return and tall appliance housing
  box(steel, 0.294, 1.323, 3.015, 0.61, 2.64, 0.008);
  box(core, 0.294, 1.32, 2.69, 0.61, 2.64, 0.65);
  for (const [y, h] of [
    [0.42, 0.82],
    [1.75, 1.82],
  ])
    box(steel, 0.61, y, 2.69, 0.053, h, 0.64, 0.014);
  box(black, 0.641, 1.62, 2.69, 0.007, 0.28, 0.11);
  for (let j = 0; j < 3; j++)
    box(light, 0.646, 1.68 - j * 0.021, 2.69, 0.002, 0.003, 0.04);
  box(cream, 3.5, 2.64, 0.318, 0.641, 0.008, 0.636);
  box(core, 3.5, 1.325, 0.578, 0.636, 2.61, 0.012);

  box(cream, 3.5, 1.32, 0.289, 0.64, 2.64, 0.578, 0.005);
  for (const [y, h] of [
    [0.28, 0.39],
    [1.97, 0.61],
    [2.46, 0.36],
  ])
    box(cream, 3.5, y, 0.609, 0.632, h, 0.047, 0.005);
  // Upper microwave with side controls and a separate oven below.
  const brushed = mat(0x92908e, 0.33, 0.79);
  box(black, 3.5, 1.375, 0.61, 0.631, 0.535, 0.055, 0.008);
  box(glass, 3.46, 1.37, 0.64, 0.506, 0.49, 0.018, 0.009);
  box(black, 3.46, 1.37, 0.651, 0.378, 0.285, 0.005, 0.008);
  box(steel, 3.72, 1.37, 0.653, 0.002, 0.47, 0.003);
  box(black, 3.5, 0.79, 0.61, 0.631, 0.61, 0.055, 0.01);
  box(glass, 3.5, 0.745, 0.64, 0.525, 0.401, 0.014, 0.014);
  box(brushed, 3.5, 1.038, 0.645, 0.62, 0.107, 0.019);
  box(black, 3.5, 1.038, 0.656, 0.21, 0.087, 0.014);
  box(brushed, 3.5, 0.507, 0.645, 0.62, 0.045, 0.02);
  for (const [x, y] of [
    [3.767, 1.29],
    [3.767, 1.41],
    [3.295, 1.038],
    [3.705, 1.038],
  ]) {
    for (const [r, m, z] of [
      [0.036, black, 0.66],
      [0.03, steel, 0.67],
      [0.026, brushed, 0.681],
    ]) {
      add(
        new T.CylinderGeometry(r, r, 0.012, 36).rotateX(Math.PI / 2),
        m,
        x,
        y,
        z,
      );
    }
    box(black, x, y + 0.019, 0.688, 0.002, 0.012, 0.002);
    for (let i = 0; i < 11; i++) {
      const t = (i - 5) * 0.49;
      box(
        x > 3.74 ? steel : black,
        x + Math.sin(t) * 0.04,
        y + Math.cos(t) * 0.04,
        0.661,
        0.003,
        0.003,
        0.003,
      );
    }
  }
  box(steel, 3.5, 0.94, 0.688, 0.53, 0.024, 0.044, 0.008);
  box(black, 3.5, 0.916, 0.657, 0.579, 0.006, 0.014);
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
  // Undermounted two-bowl sink
  for (const x of [0.153, 0.487])
    box(black, x, 0.825, 1.32, 0.022, 0.2, 0.75, 0.004);
  for (const z of [0.96, 1.418, 1.68])
    box(black, 0.32, 0.825, z, 0.34, 0.2, 0.017, 0.003);
  box(glass, 0.32, 0.732, 1.32, 0.33, 0.023, 0.73, 0.01);
  for (const z of [1.18, 1.55]) {
    cyl(steel, 0.32, 0.745, z, 0.046, 0.006);
    cyl(black, 0.32, 0.75, z, 0.032, 0.006);
  }
  for (const y of [0.79]) {
    for (let i = 0; i < 5; i++)
      box(core, 3.5, y - 0.1 - i * 0.021, 0.647, 0.463, 0.004, 0.002);
    for (const x of [3.26, 3.74])
      box(steel, x, y + 0.15, 0.66, 0.022, 0.02, 0.055, 0.004);
  }
  for (let i = 0; i < 7; i++)
    box(steel, 1.99 + 0.015 * i, 0.936, 0.56, 0.008, 0.001, 0.006);
  cyl(steel, 0.102, 0.929, 1.3, 0.04, 0.019);
  cyl(black, 0.102, 0.941, 1.3, 0.031, 0.004);
  cyl(steel, 0.31, 1.226, 1.3, 0.017, 0.041);
  cyl(black, 0.31, 1.206, 1.3, 0.014, 0.003);
  box(steel, 0.092, 0.936, 1.862, 0.08, 0.031, 0.082, 0.006);
  cyl(mat(0x362416, 0.36), 0.093, 1.015, 1.862, 0.038, 0.16);

  cyl(black, 0.093, 1.106, 1.862, 0.019, 0.05);
  box(steel, 0.116, 1.138, 1.862, 0.079, 0.011, 0.014, 0.004);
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
  function turned(m, x, y, z, profile) {
    add(
      new T.LatheGeometry(
        profile.map(([r, h]) => new T.Vector2(r, h)),
        56,
      ),
      m,
      x,
      y,
      z,
    );
  }
  // Dining group with profiled rim, fluted pedestal and curved chair rails
  turned(walnut, 2.28, 0, 1.96, [
    [0, 0.723],
    [0.47, 0.723],
    [0.51, 0.746],
    [0.517, 0.758],
    [0.51, 0.774],
    [0.5, 0.777],
    [0, 0.777],
  ]);
  cyl(walnut, 2.28, 0.365, 1.96, 0.21, 0.73, 0.14);
  for (let i = 0; i < 68; i++) {
    const a = (i / 68) * Math.PI * 2;
    add(
      new T.CylinderGeometry(0.008, 0.011, 0.704, 8).rotateZ(0.097),
      walnut,
      2.28 + Math.cos(a) * 0.177,
      0.365,
      1.96 - Math.sin(a) * 0.177,
      a,
    );
  }
  const cloth = mat(0xbda387, 0.98);
  for (const sign of [-1, 1]) {
    const x = 2.28 + sign * 0.725;
    turned(cloth, x, 0, 1.96, [
      [0, 0.413],
      [0.185, 0.413],
      [0.215, 0.427],
      [0.22, 0.455],
      [0.214, 0.47],
      [0.172, 0.48],
      [0, 0.483],
    ]);
    cyl(walnut, x, 0.405, 1.96, 0.207, 0.03);
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        add(
          new T.CylinderGeometry(0.022, 0.012, 0.426, 16)
            .rotateZ(a * 0.1)
            .rotateX(-b * 0.1),
          walnut,
          x + a * 0.146,
          0.206,
          1.96 + b * 0.146,
        );
      }
    for (const b of [-1, 1])
      pipe(walnut, 0.016, [
        [x + sign * 0.118, 0.4, 1.96 + b * 0.133],
        [x + sign * 0.164, 0.65, 1.96 + b * 0.135],
        [x + sign * 0.188, 0.807, 1.96 + b * 0.138],
      ]);
    const rail = new T.CylinderGeometry(
      0.247,
      0.233,
      0.102,
      42,
      1,
      true,
      -1.34,
      2.68,
    );
    add(rail, walnut, x, 0.77, 1.96, (sign * Math.PI) / 2);
    for (const [h, r] of [
      [0.821, 0.247],
      [0.719, 0.233],
    ]) {
      const curve = [];
      for (let j = 0; j <= 16; j++) {
        const a = 1.34 * (j / 8 - 1);
        curve.push([x + sign * r * Math.cos(a), h, 1.96 + r * Math.sin(a)]);
      }
      pipe(walnut, 0.009, curve);
    }
  }
  walnut.side = T.DoubleSide;
  const clay = mat(0x37312b, 0.72),
    leaf = mat(0x525628),
    pear = mat(0xb6984a);
  turned(clay, 2.49, 0.777, 1.87, [
    [0, 0],
    [0.075, 0],
    [0.11, 0.04],
    [0.117, 0.12],
    [0.107, 0.17],
    [0.05, 0.235],
    [0.04, 0.27],
    [0.031, 0.27],
    [0.03, 0.22],
  ]);
  turned(cream, 2.09, 0.777, 2.05, [
    [0, 0],
    [0.06, 0],
    [0.112, 0.034],
    [0.14, 0.073],
    [0.147, 0.09],
    [0.138, 0.09],
    [0.113, 0.06],
    [0.06, 0.02],
    [0, 0.018],
  ]);
  for (const [x, z] of [
    [2.03, 2.06],
    [2.12, 2.1],
    [2.1, 2.015],
  ]) {
    turned(pear, x, 0.816, z, [
      [0, 0],
      [0.042, 0.02],
      [0.046, 0.058],
      [0.035, 0.081],
      [0.02, 0.123],
      [0, 0.126],
    ]);
    cyl(walnut, x, 0.95, z, 0.002, 0.027);
  }
  for (let i = 0; i < 9; i++) {
    const dx = Math.cos(i * 2.4) * 0.26,
      dz = Math.sin(i * 2.4) * 0.27,
      y = 1.23 + i * 0.067;
    const stem = new T.CatmullRomCurve3(
      [
        [2.49, 0.994, 1.87],
        [2.49 + dx * 0.5, 1.18, 1.87 + dz * 0.55],
        [2.49 + dx, y, 1.87 + dz],
      ].map((v) => new T.Vector3(...v)),
    );
    add(new T.TubeGeometry(stem, 22, 0.0024, 6), walnut, 0, 0, 0);
    for (let j = 0; j < 12; j++) {
      const anchor = stem.getPoint(1 - j * 0.049);
      const yaw = j * 2.4 + i * 1.11,
        lean = 0.64 + j * 0.069;
      const length = 0.034 + 0.02 * Math.abs(Math.sin(j + 2 * i));
      const blade = new T.SphereGeometry(1, 9, 5)
        .scale(0.011, length, 0.002)
        .translate(0, length * 0.9, 0)
        .rotateZ(lean);
      add(blade, leaf, anchor.x, anchor.y, anchor.z, yaw);
    }
  }
  // Counter accessories
  for (const [x, h] of [
    [0.87, 0.39],
    [1.025, 0.31],
  ]) {
    box(
      walnut,
      x,
      0.921 + h / 2,
      0.095 + x * 0.03,
      0.24,
      h,
      0.027,
      0.012,
      0.11,
    );
    box(walnut, x, 0.921 + h, 0.095 + x * 0.03, 0.057, 0.12, 0.02, 0.01);
  }
  for (const x of [1.28, 1.46]) {
    cyl(cream, x, 1.01, 0.213, 0.069, 0.178);
    cyl(walnut, x, 1.109, 0.213, 0.071, 0.02);
  }
  for (let i = 0; i < 4; i++)
    turned(cream, 2.86, 0.921 + i * 0.022, 0.32, [
      [0, 0],
      [0.064, 0],
      [0.115, 0.046],
      [0.116, 0.053],
      [0.104, 0.053],
      [0.064, 0.01],
      [0, 0.01],
    ]);
  // Printed display behind the oven glass
  const digits = document.createElement("canvas");
  digits.width = 256;
  digits.height = 88;
  const ctx = digits.getContext("2d");
  ctx.fillStyle = "#101416";
  ctx.fillRect(0, 0, 256, 88);
  ctx.fillStyle = "#fff6ec";
  ctx.font = "44px monospace";
  ctx.fillText("12:30", 62, 58);
  const display = new T.MeshBasicMaterial({ map: new T.CanvasTexture(digits) });
  add(new T.PlaneGeometry(0.151, 0.05), display, 3.5, 1.038, 0.666);
  add(new T.PlaneGeometry(0.072, 0.029), display, 3.765, 1.553, 0.662);
  for (const [m, parts] of batches) {
    const mesh = new T.Mesh(mergeGeometries(parts), m);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    parts.forEach((g) => g.dispose());
  }
  batches.clear();
  // Only shadows are visible on the transparent ground.
  const ground = new T.Mesh(
    new T.PlaneGeometry(28, 28),
    new T.ShadowMaterial({
      opacity: 0.115,
      transparent: true,
      depthWrite: false,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const contact = document.createElement("canvas");
  contact.width = contact.height = 128;
  const ctx2 = contact.getContext("2d");
  const grad = ctx2.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "#391c0f55");
  grad.addColorStop(0.55, "#391c0f28");
  grad.addColorStop(1, "#391c0f00");
  ctx2.fillStyle = grad;
  ctx2.fillRect(0, 0, 128, 128);
  const shade = new T.MeshBasicMaterial({
    map: new T.CanvasTexture(contact),
    transparent: true,
    depthWrite: false,
  });
  function shadow(x, z, w, d) {
    const patch = new T.Mesh(new T.PlaneGeometry(w, d), shade);
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(x, 0.001, z);
    scene.add(patch);
  }
  shadow(1.95, 0.32, 5.4, 1.27);
  shadow(0.32, 1.55, 1.34, 4.2);
  shadow(2.28, 1.96, 1.34, 1.34);
  for (const sign of [-1, 1])
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        shadow(2.28 + sign * 0.725 + a * 0.166, 1.96 + b * 0.166, 0.24, 0.24);
  const sun = new T.DirectionalLight(0xffedda, 1.51);
  sun.position.set(6, 5, 6);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -4,
    right: 4,
    bottom: -4,
    top: 4,
    near: 0.1,
    far: 16,
  });
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.normalBias = 0.005;
  sun.shadow.radius = 4;
  scene.add(sun, new T.HemisphereLight(0xfffaff, 0xded8d2, 0.94));
  const views = [
    [1.75, 1.24, 1.32, 0.55, 0.36, 1],
    [0.32, 1.026, 1.31, 1.19, 0.47, 0.255],
    [3.15, 1.16, 0.55, 0.18, 0.12, 0.35],
  ];
  let state = views[selected()].slice(),
    base,
    anim;
  function draw() {
    const [x, y, z, a, b, r] = state;
    camera.position.set(
      x + base * r * Math.sin(a) * Math.cos(b),
      y + base * r * Math.sin(b),
      z + base * r * Math.cos(a) * Math.cos(b),
    );

    camera.position.x = Math.max(camera.position.x, 0.75);
    camera.position.z = Math.max(camera.position.z, 0.76);
    const distance = Math.hypot(
      camera.position.x - 2.49,
      camera.position.z - 1.87,
    );
    camera.position.y = Math.max(camera.position.y, 1.94 - 0.85 * distance);
    camera.lookAt(x, y, z);
    renderer.render(scene, camera);
  }
  function resize() {
    const w = host.clientWidth,
      h = host.clientHeight;
    base = Math.max(7.55, 10.05 / (w / h));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    draw();
  }
  if (renderer.getContext().isContextLost())
    throw new Error("WebGL context lost");
  resize();
  const sizeObserver = new ResizeObserver(resize);
  canvas.addEventListener(
    "webglcontextlost",
    () => {
      cancelAnimationFrame(anim);
      sizeObserver.disconnect();
      onLoss();
    },
    { once: true },
  );
  host.replaceChildren(canvas);
  sizeObserver.observe(host);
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
          0.2,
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
      -0.32,
      1.42,
    );
    state[4] = T.MathUtils.clamp(
      state[4] + (e.clientY - last[1]) * 0.006,
      0.015,
      0.58,
    );
    last = [e.clientX, e.clientY];
    cancelAnimationFrame(anim);
    anim = requestAnimationFrame(draw);
  };
}
