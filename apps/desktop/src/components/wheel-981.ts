import * as THREE from "three";
import crestUrl from "../assets/porsche-crest.webp";
import { wideWheel, wheels, type WheelKey } from "./exterior-981";

// WM 14/14 pp. 6–8, PET 601-000 #1/#7. Contours are visual fits in mm,
// not manufacturing sections. Work in the fixed axle frame, not the camera.
type Point = [depth: number, up: number, across: number, color: number];
const silver = 0xa6a9b0, turned = 0xc6c9cd, graphite = 0x303238, dark = 0x101115;
const paint: Record<WheelKey, number> = {
  "395": silver, "400": 0xb8bbc1, "423-340": silver, "423-XDH": 0x484644,
  "423": 0x16171a, "427": graphite, "XRT": 0xa2a5ab, "429": graphite, "393": 0x232528,
};
const tau = Math.PI * 2;

function surface() {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const color = new THREE.Color();
  function vertex([x, y, z, hex]: Point) {
    positions.push(x, y, z);
    color.setHex(hex);
    colors.push(color.r, color.g, color.b);
    return positions.length / 3 - 1;
  }
  // Stitch cross sections with a shared normal along each edge.
  function loft(rows: Point[][], close = false) {
    let last: number[] = [];
    for (const row of rows) {
      const next = row.map(vertex);
      if (last.length) for (let i = 0; i < row.length - (close ? 0 : 1); i++) {
        const j = (i + 1) % row.length;
        indices.push(last[i], next[i], next[j], last[i], next[j], last[j]);
      }
      last = next;
    }
    return last;
  }
  function turn(profile: [number, number, number][], y = 0, z = 0, steps = 80) {
    const end = profile[profile.length - 1];
    const rows = end[1] === 0 ? profile.slice(0, -1) : profile;
    const ring = loft(rows.map(([x, r, hex]) => Array.from({ length: steps }, (_, i): Point =>
      [x, y + r * Math.cos(tau * i / steps), z + r * Math.sin(tau * i / steps), hex])), true);
    if (end[1] === 0) {
      const centre = vertex([end[0], y, z, end[2]]);
      for (let i = 0; i < steps; i++) indices.push(ring[i], centre, ring[(i + 1) % steps]);
    }
  }
  function finish(frame: THREE.Matrix4) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    g.setIndex(indices);
    g.applyMatrix4(frame);
    g.computeVertexNormals();
    g.addGroup(0, indices.length, 0);
    return g;
  }
  return { loft, turn, finish };
}

function rimGeometry(key: WheelKey, face: number, inner: number, mount: number, frame: THREE.Matrix4) {
  const { loft, turn, finish } = surface();
  const r = wheels[key].inch * 12.7 + 12, base = paint[key];
  const classic = key === "427", turbo = key === "429", techno = key === "XRT";
  const carrera = key.startsWith("423"), box = key === "395", fork = key === "400";
  const edge = classic || techno || key === "423" ? turned : base;
  const shadow = base === silver || fork || techno ? 0x555760 : 0x111316;
  const barrel = key === "423" || turbo || key === "393" ? 0x08090a : 0x202125;
  // Rolled inboard and outboard beads, drop centre, machined outer lip.
  turn([[inner, r - 1, barrel], [inner + 4, r, barrel], [inner + 9, r - 9, barrel],
    [face - 9, r - 9, barrel], [face - 5, r, base], [face, r, edge], [face + 1, r - 3, edge],
    [face, r - 5, base], [face - 2, r - 11, base], [face - 6, r - 14, shadow],
    [face - 12, r - 16, barrel],
    [face - 34, r - 18, barrel], [face - 52, r - 22, barrel], [inner + 9, r - 16, barrel],
    [inner, r - 12, barrel], [inner, r - 1, barrel]]);
  const centre = face - 12;
  turn([[mount, 37, graphite], [mount, 75, graphite], [centre - 8, 89, shadow],
    [centre - 1, 88, shadow], [centre + 2, 80, base], [centre, 52, shadow],
    [centre + 1, 44, base], [centre + 2, 39, shadow], [centre, 37, dark], [mount, 37, dark]]);
  const phase = box || fork || techno || turbo ? 0 : Math.PI / 10;
  for (let i = 0; i < 5; i++) {
    const bolt = (fork || techno ? 0 : Math.PI / 5) + i * tau / 5;
    turn([[centre + 1, 22, base], [centre + 4, 18, shadow], [centre + 5, 15, graphite],
      [centre + 2, 13, dark], [centre + 2, 9, dark], [centre + 3, 8, 0x67686b], [centre + 3, 0.1, graphite]], 65 * Math.cos(bolt), 65 * Math.sin(bolt), 20);
  }

  // Half widths, fork opening and crown depth are sampled along each blade.
  const count = box || fork || techno ? 5 : 10;
  for (let i = 0; i < count; i++) {
    const a = phase + i * tau / count, c = Math.cos(a), s = Math.sin(a);
    const blade = (branch: number) => {
      const start = fork ? 110 : turbo ? 98 : 73;
      const end = r - (turbo ? 2 : classic || techno ? 8 : 5);
      const rows = [0, .06, .15, .31, .56, .8, .93, 1].map((t): Point[] => {
        const radius = THREE.MathUtils.lerp(start, end, t);
        const root = (1 - t) ** 5, tip = t ** 7;
        const width = box ? 20 + 20 * root - 6 * t :
          fork ? 13 + 9 * root + 2 * tip :
          classic ? 10 + 6 * t + 6 * root :
          techno ? (branch > 0 ? 23 - 4 * t : 10) + 5 * root :
          turbo ? 7 + 4 * root + 1.8 * t :
          carrera ? 6.7 + 22 * (1 - t) ** 4 + 1.5 * tip : 13 + 5 * root + 2 * tip;
        const spread = fork ? 37 + 9 * t - 18 * root :
          turbo ? 12 + 3 * t - 5 * root :
          techno ? (branch > 0 ? 22 - 2 * t : 9 + 2 * t) - 2 * root : 0;
        const offset = branch * spread + (carrera ? (i % 2 ? -1 : 1) * 8 * (1 - t) ** 2 : 0);
        const x = face - 8 * root + (carrera ? 7 : 3) * Math.sin(t * Math.PI) - 2 * tip;
        const front = classic || turbo || techno ? turned : base;
        const bevel = classic || turbo ? base : shadow;
        const point = (u: number, h: number, color: number): Point => {
          const lateral = offset + u * width;
          return [x + h, c * radius - s * lateral, s * radius + c * lateral, color];
        };
        return [point(-1, -18, shadow), point(-.99, -6, bevel), point(-.78, -1, bevel),
          point(-.65, 0, front), point(0, carrera || box ? 2 : 0.4, front),
          point(.65, 0, front), point(.78, -1, bevel), point(.99, -6, bevel),
          point(1, -18, shadow), point(.8, -22, shadow), point(-.8, -22, shadow)];
      });
      loft(rows, true);
    };
    if (fork || turbo) {
      const half = fork ? 36 : 20;
      const foot = (d: number, w: number, x: number): Point[] =>
        [[-w, -17], [-w, -2], [0, 0], [w, -2], [w, -17]].map(([u, h]) =>
          [x + h, d * c - u * s, d * s + u * c, h ? shadow : base]);
      loft([foot(81, half, centre), foot(100, half + 2, face - 6),
        foot(fork ? 118 : 105, half, face - 6), foot(fork ? 125 : 110, half, face - 18)], true);
      if (turbo) loft([foot(193, 9, face - 17), foot(202, 10, face - 3),
        foot(210, 11, face), foot(r - 6, 12, face - 2)], true);
    }
    if (fork || turbo || techno) { blade(-1); blade(1); }
    else blade(0);
  }
  return finish(frame);
}

// Porsche Design System, p-crest (porsche-crest.19b4292@3x.webp).
// One local enamel texture for all four wheels, including PR -446 monochrome.
export function createCapMap(invalidate: () => void) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 192;
  const ctx = canvas.getContext("2d")!;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const crest = new Image();
  let current: WheelKey | undefined;
  function paintCap() {
    if (!current) return;
    ctx.fillStyle = "#" + paint[current].toString(16).padStart(6, "0");
    ctx.fillRect(0, 0, 192, 192);
    if (crest.naturalWidth) {
      ctx.filter = wheels[current].capPr.includes("-446") ? "grayscale(1)" : "none";
      ctx.drawImage(crest, 51, 36, 90, 120);
      ctx.filter = "none";
    }
    map.needsUpdate = true;
  }
  crest.onload = () => { paintCap(); invalidate(); };
  crest.src = crestUrl;
  return (key: WheelKey) => {
    current = key;
    paintCap();
    return map;
  };
}

function capGeometry(face: number, frame: THREE.Matrix4, side: number) {
  const { turn, finish } = surface(), x = face - 10, white = 0xffffff;
  turn([[x - 9, 37.3, dark], [x - 1, 37, dark], [x, 35, white], [x + 1, 32, white], [x + 2, 0, white]], 0, 0, 40);
  const g = finish(new THREE.Matrix4()), p = g.attributes.position;
  const uv = new THREE.BufferAttribute(new Float32Array(p.count * 2), 2);
  // Project from the outboard face before applying the mirrored axle transform.
  for (let i = 0; i < p.count; i++) uv.setXY(i, .5 - side * p.getZ(i) / 76, .5 + p.getY(i) / 76);
  g.setAttribute("uv", uv);
  return g.applyMatrix4(frame);
}

export function fitRimStyle(rim: THREE.Mesh, cap: THREE.Mesh, hub: THREE.Vector3, side: number, rear: boolean, mount: number) {
  const frame = rim.matrixWorld.clone().invert().multiply(
    new THREE.Matrix4().makeScale(side / 1000, .001, .001).setPosition(hub));
  const v = new THREE.Vector3(), pos = rim.geometry.getAttribute("position");
  let outer = -Infinity, inner = Infinity;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(rim.matrixWorld).sub(hub);
    if (Math.hypot(v.y, v.z) < .26) continue;
    outer = Math.max(outer, v.x * side * 1000);
    inner = Math.min(inner, v.x * side * 1000);
  }
  return (key: WheelKey, capMap: THREE.Texture) => {
    if (!Number.isFinite(outer) || outer - inner < 150) return;
    const width = wideWheel(key) ? 6.35 : rear && key === "395" ? -6.35 : 0;
    const et = rear ? wideWheel(key) ? 5 : key === "395" ? 2 : 0 : 0;
    const face = outer + width - et;
    for (const mesh of [rim, cap]) {
      const old = mesh.geometry;
      mesh.geometry = mesh === cap ? capGeometry(face, frame, side)
        : rimGeometry(key, face, inner - width - et, side * (mount - hub.x) * 1000, frame);
      old.dispose();
      for (const mat of [mesh.material].flat() as THREE.MeshPhysicalMaterial[]) {
        mat.color.setHex(0xffffff);
        mat.vertexColors = true;
        mat.side = THREE.DoubleSide;
        mat.map = mesh === cap ? capMap : null;
        mat.metalness = .55;
        mat.roughness = key === "393" || key === "423-XDH" ? .52 : key === "423" ? .2 : .32;
        if (mat.isMeshPhysicalMaterial) mat.clearcoat = key === "423" ? .55 : .12;
        mat.needsUpdate = true;
      }
    }
    const angle = key === "429" ? .9 * Math.PI : Math.PI;
    const seat = new THREE.Matrix4().makeRotationX(angle);
    if (side < 0) seat.multiply(new THREE.Matrix4().makeRotationY(Math.PI));
    const center = new THREE.Vector3(0, wheels[key].inch * .0127 + .003, 0).applyMatrix4(seat).add(hub);
    center.x += side * (face - 24) / 1000;
    return { corner: (rear ? "R" : "F") + (side > 0 ? "L" : "R"), seat: seat.setPosition(center) };
  };
}
