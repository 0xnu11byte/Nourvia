import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
export const sites = [
  [-1.65, -1.16],
  [-0.36, 2.34],
  [0.7, -3.5],
  [3.35, -1.5],
  [3.18, 1.74],
  [-3.6, 1.6],
];
const wall = "#fff5da",
  pine = "#105543",
  glass = "#164749",
  lime = "#c1fa71",
  slate = "#254a40",
  mint = "#89d7b3",
  gold = "#f6aa4f";
export const vec = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
export function model() {
  const root = new T.Group(),
    van = new T.Group(),
    chart = new T.Group();
  const rounded = new RoundedBoxGeometry(1, 1, 1, 1, 0.115),
    sphere = new T.SphereGeometry(0.5, 12, 9),
    can = new T.CylinderGeometry(0.5, 0.5, 1, 20);
  const bucket = new Map<
    T.BufferGeometry,
    { matrix: T.Matrix4; color: T.Color }[]
  >();
  function piece(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    g: T.BufferGeometry = rounded,
    angle = 0,
  ) {
    const rows = bucket.get(g) || [];
    rows.push({
      matrix: new T.Matrix4().compose(
        vec(x, y, z),
        new T.Quaternion().setFromAxisAngle(vec(0, 1, 0), angle),
        vec(w, h, d),
      ),
      color: new T.Color(color),
    });
    bucket.set(g, rows);
  }
  function finish(parent: T.Group) {
    for (const [g, rows] of bucket) {
      const mesh = new T.InstancedMesh(
        g,
        new T.MeshStandardMaterial({ roughness: 0.76 }),
        rows.length,
      );
      rows.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color);
      });
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
    }
    bucket.clear();
  }
  function tree(x: number, z: number, r: number) {
    piece(x, 0.24, z, 0.085, 0.55, 0.085, slate, can);
    piece(
      x,
      0.47 + r * 0.25,
      z,
      r,
      0.3 + r,
      r,
      ["#56ba78", "#238563", "#93d265"][Math.floor(r * 20) % 3],
      sphere,
    );
    piece(x, 0.018, z, r * 0.88, 0.036, r * 0.88, "#173d30", can);
  }
  function pad(x: number, z: number, w: number, d: number) {
    piece(x, -0.39, z, w, 0.34, d, "#0b312b");
    piece(x, -0.23, z, w * 0.995, 0.04, d * 0.995, "#59ac81");
    piece(x, -0.13, z, w, 0.18, d, "#185d49");
    piece(x, -0.042, z, w - 0.13, 0.08, d - 0.13, "#377b57");
    piece(x, 0.005, z, w - 0.58, 0.05, d - 0.55, "#87ae83");
    for (let i = 0; i < 5; i++)
      tree(
        x + (i % 2 ? 1 : -1) * (w / 2 - 0.29),
        z + (i / 4 - 0.5) * (d - 0.54),
        0.29 + 0.11 * (i % 3),
      );
  }
  function block(x: number, z: number, w: number, d: number, h: number) {
    piece(x, h / 2, z, w, h, d, wall);
    piece(x, h * 0.56, z, w + 0.02, h * 0.54, d + 0.02, glass);
    for (let i = 0; i <= 6; i++)
      piece(
        x + w * (i / 6 - 0.5),
        h * 0.55,
        z + d / 2,
        0.055,
        h * 0.65,
        0.06,
        wall,
      );
    for (let i = 0; i <= 4; i++)
      piece(
        x + w / 2,
        h * 0.55,
        z + d * (i / 4 - 0.5),
        0.06,
        h * 0.65,
        0.055,
        wall,
      );
    piece(x, h, z, w + 0.12, 0.115, d + 0.12, wall);
    piece(x, h + 0.07, z, w - 0.1, 0.04, d - 0.1, "#c2d2b7");
    piece(x - 0.1, h * 0.29, z + d / 2 + 0.09, w * 0.35, h * 0.51, 0.17, pine);
    piece(x - 0.1, h * 0.6, z + d / 2 + 0.18, w * 0.46, 0.055, 0.36, lime);
  }
  function solar(x: number, y: number, z: number, n: number) {
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 3; k++)
        piece(x + i * 0.23, y, z + k * 0.14, 0.216, 0.05, 0.126, "#30626a");
  }
  function meals(x: number, z: number, n: number, cols: number, base: number) {
    for (let i = 0; i < n; i++) {
      const a = x + (i % cols) * 0.135,
        b = z + Math.floor(i / cols) * 0.115;
      piece(a, base, b, 0.125, 0.07, 0.098, wall);
      piece(a, base + 0.042, b, 0.11, 0.026, 0.087, i >= n - 2 ? gold : lime);
    }
  }
  const islands = sites.map(([x, z], i) => {
    if (i === 0) {
      pad(x, z, 3.85, 3.34);
      block(x - 0.32, z - 0.26, 2.27, 1.42, 1.25);
      block(x + 0.79, z + 0.08, 0.92, 1.62, 0.78);
      solar(x - 1.18, 1.09 + 0.27, z - 0.68, 6);
      for (let j = 0; j < 2; j++) {
        piece(x + 0.43, 1.52, z - 0.7 + j * 0.48, 0.35, 0.42, 0.35, pine, can);
        piece(x + 0.43, 1.74, z - 0.7 + j * 0.48, 0.39, 0.065, 0.39, wall, can);
      }
      piece(x - 0.42, 0.18, z + 1.02, 1.59, 0.34, 0.55, slate);
      piece(x - 0.42, 0.36, z + 1.02, 1.66, 0.065, 0.61, wall);
      meals(x - 1.09, z + 0.87, 36, 9, 0.43);
    } else if (i === 1) {
      pad(x, z, 2.86, 2.27);
      block(x - 0.34, z - 0.21, 1.29, 1.06, 0.92);
      piece(x - 0.34, 1.02, z - 0.21, 1.14, 0.06, 0.84, pine);
      piece(x + 0.61, 0.12, z + 0.05, 0.76, 0.2, 1.21, slate);
      meals(x + 0.34, z - 0.42, 45, 5, 0.26);
    } else if (i === 5) {
      pad(x, z, 2.35, 2.22);
      block(x - 0.28, z - 0.19, 0.91, 0.88, 0.72);
      for (let j = 0; j < 2; j++) {
        piece(x + 0.42, 0.37, z - 0.45 + j * 0.71, 0.63, 0.72, 0.63, mint, can);
        piece(
          x + 0.42,
          0.75,
          z - 0.45 + j * 0.71,
          0.67,
          0.095,
          0.67,
          pine,
          can,
        );
        piece(
          x + 0.42,
          0.82,
          z - 0.45 + j * 0.71,
          0.45,
          0.12,
          0.45,
          lime,
          sphere,
        );
      }
      for (let j = 0; j < 12; j++)
        piece(
          x - 0.7 + (j % 5) * 0.13,
          0.13,
          z + 0.53 + Math.floor(j / 5) * 0.09,
          0.18,
          0.24,
          0.14,
          j % 2 ? gold : lime,
          sphere,
        );
    } else {
      pad(x, z, 2.19, 2.16);
      block(x, z, 1.22, 1.08, 0.85);
      piece(x, 0.98, z, 1.12, 0.17, 0.96, pine);
      solar(x - 0.39, 1.1, z - 0.3, 4);
      piece(x, 0.04, z + 0.79, 0.48, 0.04, 0.38, wall);
    }
    const island = new T.Group();
    finish(island);
    root.add(island);
    return island;
  });
  piece(0, 0.28, 0, 0.74, 0.49, 0.47, wall);
  piece(0.47, 0.21, 0, 0.28, 0.36, 0.46, lime);
  piece(0.47, 0.32, 0, 0.29, 0.16, 0.47, glass);
  piece(0.47, 0.42, 0, 0.31, 0.045, 0.49, lime);
  piece(-0.03, 0.29, 0.24, 0.52, 0.11, 0.02, pine);
  for (const x of [-0.23, 0.43])
    for (const z of [-0.22, 0.22])
      piece(x, 0.1, z, 0.19, 0.2, 0.1, "#102a25", sphere);
  finish(van);
  root.add(van);
  for (let i = 0; i < 9; i++) {
    const h = [3, 5, 4, 7, 6, 9, 8, 10, 9][i] * 0.08;
    piece(-0.7 + i * 0.17, h / 2, 0, 0.11, h, 0.11, i === 7 ? lime : mint);
  }
  finish(chart);
  chart.position.set(-1.82, 1.56, -1.25);
  root.add(chart);
  const paths = [
    [1, 3],
    [3, 4],
    [0, 1],
    [0, 5],
    [0, 2],
  ].map(([a, b], i) => {
    const [x, z] = sites[a],
      [u, v] = sites[b],
      curve = new T.CatmullRomCurve3([
        vec(x, 0.09, z + 0.81),
        vec(
          x + (u - x) * 0.46,
          i < 2 ? 0.34 : 0.11,
          z + (v - z) * 0.5 + (i === 0 ? 0.55 : 0.96),
        ),
        vec(u, 0.09, v + 0.81),
      ]);
    const road = new T.Mesh(
      new T.TubeGeometry(curve, 48, 0.105, 8, false),
      new T.MeshStandardMaterial({ color: "#277655" }),
    );
    const line = new T.Mesh(
      new T.TubeGeometry(curve, 48, 0.024, 6, false),
      new T.MeshBasicMaterial({
        color: i < 2 ? lime : i === 4 ? "#418976" : mint,
      }),
    );
    line.position.y = 0.108;
    root.add(road, line);
    for (let j = 1; j < 16; j++) {
      const p = curve.getPoint(j / 16);
      piece(
        p.x,
        p.y + 0.116,
        p.z,
        0.062,
        0.064,
        0.062,
        i === 4 ? mint : lime,
        sphere,
      );
    }
    return { curve, line, road };
  });
  const dots = new T.Group();
  finish(dots);
  root.add(dots);
  const loads = [30, 15].map((n) => {
    const load = new T.Group();
    meals(-0.25, -0.2, n, 5, 0);
    finish(load);
    root.add(load);
    return load;
  });
  return { root, paths, chart, van, islands, dots, loads };
}
