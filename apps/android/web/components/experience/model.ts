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
  pine = "#27384E",
  glass = "#20344D",
  lime = "#FF863D",
  slate = "#52657D",
  mint = "#45D9F5",
  gold = "#FFBD59";
export const vec = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
export function model() {
  const root = new T.Group(),
    steam = new T.Group(),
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
  // Loading crates and neutral raised platforms replace ornamental landscaping.
  function crate(x: number, z: number, y = 0.12) {
    piece(x, y, z, 0.34, 0.23, 0.3, "#C58C62");
    piece(x, y + 0.12, z, 0.3, 0.04, 0.26, wall);
    piece(x, y + 0.02, z + 0.158, 0.13, 0.048, 0.014, pine);
  }
  function pad(x: number, z: number, w: number, d: number) {
    piece(x, -0.39, z, w, 0.34, d, "#17243B");
    piece(x, -0.23, z, w * 0.995, 0.04, d * 0.995, "#45D9F5");
    piece(x, -0.13, z, w, 0.18, d, "#34475F");
    piece(x, -0.042, z, w - 0.13, 0.08, d - 0.13, "#52657D");
    piece(x, 0.005, z, w - 0.3, 0.05, d - 0.3, "#BAAFA0");
    crate(x - w / 2 + 0.27, z - d / 2 + 0.3);
    crate(x + w / 2 - 0.27, z - d / 2 + 0.3);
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
    piece(x, h + 0.07, z, w - 0.1, 0.04, d - 0.1, "#D9D0C0");
    piece(x - 0.1, h * 0.29, z + d / 2 + 0.09, w * 0.35, h * 0.51, 0.17, pine);
    piece(x - 0.1, h * 0.6, z + d / 2 + 0.18, w * 0.46, 0.055, 0.36, lime);
  }
  // The same shared rounded/cylinder geometry is reused for every kitchen detail.
  function counter(x: number, z: number, w: number, d: number, y = 0.18) {
    piece(x, y, z, w, 0.34, d, "#8696A6");
    piece(x, y + 0.19, z, w + 0.07, 0.06, d + 0.06, "#E2E8ED");
    piece(x, y + 0.03, z + d / 2 + 0.012, w * 0.65, 0.05, 0.025, pine);
  }
  function pot(x: number, y: number, z: number, r: number) {
    piece(x, y, z, r, 0.2, r, "#C7D2DD", can);
    piece(x, y + 0.11, z, r * 0.9, 0.025, r * 0.9, gold, can);
    piece(x, y, z, r * 1.35, 0.045, 0.07, pine);
  }
  function kitchen(x: number, z: number) {
    // Back wall and partial low roof reveal the commercial prep line to the camera.
    piece(x - 0.28, 0.6, z - 0.9, 2.65, 1.2, 0.12, wall);
    piece(x - 1.55, 0.6, z - 0.46, 0.14, 1.2, 0.85, pine);
    piece(x - 0.28, 1.22, z - 0.64, 2.72, 0.14, 0.72, pine);
    piece(x - 0.28, 1.1, z - 0.27, 2.7, 0.19, 0.08, lime);
    piece(x - 0.28, 0.95, z - 0.85, 2.35, 0.055, 0.13, gold);
    // Vent hood, cooker, food preparation trays and serving counter.
    piece(x - 0.86, 0.88, z - 0.54, 1.12, 0.15, 0.5, "#B8C4D1");
    piece(x - 0.86, 1.2, z - 0.65, 0.32, 0.44, 0.28, "#A9B6C4");
    counter(x - 0.85, z - 0.38, 1.18, 0.65);
    for (let n = 0; n < 3; n++) pot(x - 1.23 + n * 0.38, 0.49, z - 0.37, 0.3);
    counter(x + 0.54, z - 0.36, 1.05, 0.66);
    for (let n = 0; n < 3; n++) {
      const tx = x + 0.2 + n * 0.33;
      piece(tx, 0.44, z - 0.38, 0.29, 0.08, 0.45, "#D6DEE5");
      piece(
        tx,
        0.495,
        z - 0.38,
        0.25,
        0.055,
        0.38,
        [gold, "#FFF5DA", "#A44D29"][n],
      );
    }
    // Side cold-storage unit, saffron service canopy and boxed orders.
    piece(x + 1.17, 0.49, z - 0.27, 0.48, 0.96, 0.7, "#B8C4D1");
    piece(x + 1.17, 0.72, z + 0.085, 0.4, 0.06, 0.04, mint);
    counter(x - 0.35, z + 0.69, 2.15, 0.58);
    piece(x - 0.35, 0.2, z + 1.0, 1.94, 0.23, 0.025, lime);
    meals(x - 1.22, z + 0.54, 24, 8, 0.45);
    crate(x + 1.18, z + 0.6);
  }
  function receiving(x: number, z: number, i: number) {
    // Warm community dining canopy with two communal serving tables.
    const accent = [gold, wall, "#D6C7EE"][i - 2] || wall;
    piece(x, 0.47, z - 0.53, 1.58, 0.9, 0.13, wall);
    piece(x, 0.95, z - 0.37, 1.7, 0.14, 0.7, accent);
    piece(x, 0.81, z + 0.03, 1.68, 0.16, 0.08, pine);
    piece(x - 0.74, 0.42, z + 0.32, 0.09, 0.84, 0.09, pine);
    piece(x + 0.74, 0.42, z + 0.32, 0.09, 0.84, 0.09, pine);
    piece(x, 0.3, z - 0.19, 1.25, 0.07, 0.38, wall);
    piece(x, 0.3, z + 0.45, 1.25, 0.07, 0.38, wall);
    for (const dz of [-0.47, 0.76]) {
      piece(x, 0.17, z + dz, 1.15, 0.1, 0.16, accent);
    }
    for (const dz of [-0.19, 0.45]) {
      for (let n = 0; n < 3; n++) {
        piece(x - 0.42 + n * 0.42, 0.37, z + dz, 0.23, 0.07, 0.23, wall, can);
        piece(x - 0.42 + n * 0.42, 0.41, z + dz, 0.17, 0.035, 0.17, gold, can);
      }
    }
    crate(x + 0.71, z + 0.63);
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
      kitchen(x, z);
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
        piece(
          x + 0.42,
          0.37,
          z - 0.45 + j * 0.71,
          0.63,
          0.72,
          0.63,
          "#778DA5",
          can,
        );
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
          j % 2 ? gold : "#A86F4A",
        );
    } else {
      pad(x, z, 2.19, 2.16);
      receiving(x, z, i);
    }
    const island = new T.Group();
    finish(island);
    root.add(island);
    return island;
  });
  const vapor = new T.MeshBasicMaterial({
    color: "#F5F7FA",
    transparent: true,
    opacity: 0.19,
    depthWrite: false,
  });
  for (let i = 0; i < 3; i++) {
    const puff = new T.Mesh(sphere, vapor);
    puff.position.set(sites[0][0] - 1.23 + i * 0.38, 0.73, sites[0][1] - 0.37);
    puff.scale.set(0.15, 0.22, 0.15);
    steam.add(puff);
  }
  islands[0].add(steam);
  piece(0, 0.28, 0, 0.74, 0.49, 0.47, wall);
  piece(0.47, 0.21, 0, 0.28, 0.36, 0.46, lime);
  piece(0.47, 0.32, 0, 0.29, 0.16, 0.47, glass);
  piece(0.47, 0.42, 0, 0.31, 0.045, 0.49, lime);
  piece(-0.03, 0.29, 0.24, 0.52, 0.11, 0.02, lime);
  piece(-0.03, 0.29, -0.24, 0.52, 0.11, 0.02, lime);
  piece(-0.13, 0.38, 0.25, 0.16, 0.08, 0.015, pine);
  piece(-0.13, 0.38, -0.25, 0.16, 0.08, 0.015, pine);
  for (const x of [-0.23, 0.43])
    for (const z of [-0.22, 0.22])
      piece(x, 0.1, z, 0.19, 0.2, 0.1, "#101B30", sphere);
  finish(van);
  root.add(van);
  for (let i = 0; i < 9; i++) {
    const h = [3, 5, 4, 7, 6, 9, 8, 10, 9][i] * 0.08;
    piece(-0.7 + i * 0.17, h / 2, 0, 0.11, h, 0.11, i === 7 ? gold : mint);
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
      new T.MeshStandardMaterial({ color: "#35465D" }),
    );
    const line = new T.Mesh(
      new T.TubeGeometry(curve, 48, 0.024, 6, false),
      new T.MeshBasicMaterial({
        color: i < 2 ? mint : i === 4 ? gold : mint,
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
        i === 4 ? gold : lime,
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
  return { root, paths, chart, van, islands, dots, loads, steam };
}
