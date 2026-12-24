import * as THREE from 'three';
import { paintFace, paintFaceMaps, shapeOf } from './faces';
import { DICE_SKINS, type DiceLook } from './skins';

/** Texture cells per row of the atlas; one cell per face */
const COLS = 4;
const CELL = 256;

interface Shape {
  /** Corners of the solid, before rounding */
  points: THREE.Vector3[];
  /** Faces as corner indices; face i shows the value i + 1 */
  faces: number[][];
  /** Radius of the rounded edges */
  round: number;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const SHAPES: Record<number, Shape> = {
  4: {
    points: [v(1, 1, 1), v(1, -1, -1), v(-1, 1, -1), v(-1, -1, 1)].map((p) => p.multiplyScalar(0.62)),
    faces: [[1, 2, 3], [0, 3, 2], [0, 1, 3], [0, 2, 1]],
    round: 0.09,
  },
  6: {
    points: [v(-1, -1, -1), v(1, -1, -1), v(1, 1, -1), v(-1, 1, -1), v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1)].map((p) => p.multiplyScalar(0.47)),
    // Opposite faces add up to 7
    faces: [[1, 2, 6, 5], [3, 7, 6, 2], [4, 5, 6, 7], [0, 3, 2, 1], [0, 1, 5, 4], [0, 4, 7, 3]],
    round: 0.13,
  },
  8: {
    points: [v(1, 0, 0), v(-1, 0, 0), v(0, 1, 0), v(0, -1, 0), v(0, 0, 1), v(0, 0, -1)].map((p) => p.multiplyScalar(0.86)),
    // Opposite faces add up to 9
    faces: [[0, 2, 4], [1, 4, 2], [0, 4, 3], [0, 5, 2], [1, 3, 4], [1, 2, 5], [0, 3, 5], [1, 5, 3]],
    round: 0.08,
  },
};

export interface DieModel {
  geometry: THREE.BufferGeometry;
  /** Rotation that turns each value to face +z, upright */
  facing: THREE.Quaternion[];
}

/** Outward normal of each face, with the direction its number reads upwards */
function frames({ points, faces }: Shape) {
  return faces.map((f) => {
    const corners = f.map((i) => points[i]);
    const center = corners.reduce((a, p) => a.add(p), v(0, 0, 0)).divideScalar(corners.length);
    const normal = center.clone().normalize();
    // Triangles point up at a corner, squares stand on a side
    const up = (corners.length === 3 ? corners[0].clone() : corners[0].clone().add(corners[1]).multiplyScalar(0.5)).sub(center).normalize();
    const right = up.clone().cross(normal);
    return { corners, center, normal, up, right };
  });
}

/** Solid with rounded edges and corners: flat faces (group 0, textured) and the rounding between them (group 1). */
function roundedSolid(shape: Shape): DieModel {
  const { points, faces, round } = shape;
  const sides = frames(shape);
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const triangle = (corners: { p: THREE.Vector3; n: THREE.Vector3; t?: [number, number] }[]) => {
    const [a, b, c] = corners;
    const out = b.p.clone().sub(a.p).cross(c.p.clone().sub(a.p)).dot(a.n) >= 0 ? [a, b, c] : [a, c, b];
    for (const { p, n, t = [0, 0] } of out) {
      position.push(p.x, p.y, p.z);
      normal.push(n.x, n.y, n.z);
      uv.push(...t);
    }
  };
  const rows = Math.ceil(faces.length / COLS);
  sides.forEach(({ corners, center, normal: n, up, right }, i) => {
    const radius = corners[0].distanceTo(center);
    const at = (p: THREE.Vector3) => {
      const d = p.clone().sub(center);
      const x = 0.5 + d.dot(right) / radius / 2;
      const y = 0.5 - d.dot(up) / radius / 2;
      return { p: p.clone().addScaledVector(n, round), n, t: [((i % COLS) + x) / COLS, 1 - (Math.floor(i / COLS) + y) / rows] as [number, number] };
    };
    for (let k = 1; k < corners.length - 1; k++) triangle([at(corners[0]), at(corners[k]), at(corners[k + 1])]);
  });
  const flat = position.length / 3;

  const STEPS = 5;
  const blend = (a: THREE.Vector3, b: THREE.Vector3, k: number) => a.clone().lerp(b, k).normalize();
  const on = (p: THREE.Vector3, n: THREE.Vector3) => ({ p: p.clone().addScaledVector(n, round), n });
  for (let a = 0; a < faces.length; a++)
    for (let b = a + 1; b < faces.length; b++) {
      const shared = faces[a].filter((i) => faces[b].includes(i));
      if (shared.length !== 2) continue;
      const [na, nb] = [sides[a].normal, sides[b].normal];
      const [p, q] = shared.map((i) => points[i]);
      for (let s = 0; s < STEPS; s++) {
        const [n0, n1] = [blend(na, nb, s / STEPS), blend(na, nb, (s + 1) / STEPS)];
        // The edge: a strip of a cylinder
        triangle([on(p, n0), on(q, n0), on(q, n1)]);
        triangle([on(p, n0), on(q, n1), on(p, n1)]);
        // Its part of both corners: a patch of a sphere
        for (const c of [p, q]) {
          const tip = c.clone().normalize();
          for (let r = 0; r < STEPS; r++) {
            const [k0, k1] = [r / STEPS, (r + 1) / STEPS];
            triangle([on(c, blend(tip, n0, k0)), on(c, blend(tip, n0, k1)), on(c, blend(tip, n1, k1))]);
            if (r) triangle([on(c, blend(tip, n0, k0)), on(c, blend(tip, n1, k1)), on(c, blend(tip, n1, k0))]);
          }
        }
      }
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.addGroup(0, flat, 0);
  geometry.addGroup(flat, position.length / 3 - flat, 1);
  const facing = sides.map(({ right, up, normal: n }) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, n)).invert());
  return { geometry, facing };
}

/** The d2 is a thick coin with a raised rim: 1 on one side, 2 on the other. */
function coin(): DieModel {
  const R = 0.8;
  const H = 0.075;
  const parts: { g: THREE.BufferGeometry; group: number }[] = [1, -1].map((side, i) => {
    const g = new THREE.CircleGeometry(R * 0.9, 48);
    const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (i + uv.getX(k)) / COLS, uv.getY(k));
    if (side < 0) g.rotateY(Math.PI);
    return { g: g.translate(0, 0, side * H), group: 0 };
  });
  const rim = [[R * 0.88, -H * 0.9], [R * 0.9, -H * 1.5], [R * 0.97, -H * 1.5], [R, -H * 0.9], [R, H * 0.9], [R * 0.97, H * 1.5], [R * 0.9, H * 1.5], [R * 0.88, H * 0.9]];
  parts.push({ g: new THREE.LatheGeometry(rim.map(([x, y]) => new THREE.Vector2(x, y)), 64).rotateX(Math.PI / 2), group: 1 });
  const geometry = new THREE.BufferGeometry();
  const flat = parts.map(({ g, group }) => ({ g: g.toNonIndexed(), group }));
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]] as const)
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(flat.flatMap(({ g }) => [...(g.attributes[name].array as Float32Array)]), size));
  let start = 0;
  for (const { g, group } of flat) {
    geometry.addGroup(start, g.attributes.position.count, group);
    start += g.attributes.position.count;
  }
  return { geometry, facing: [new THREE.Quaternion(), new THREE.Quaternion().setFromAxisAngle(v(0, 1, 0), Math.PI)] };
}

const models = new Map<number, DieModel>();
/** Shapes of the game: d2, d4, d6 and d8. Any other die is drawn as a d6 without a matching face. */
export function dieModel(sides: number): DieModel {
  const id = sides === 2 || SHAPES[sides] ? sides : 6;
  let model = models.get(id);
  if (!model) models.set(id, (model = id === 2 ? coin() : roundedSolid(SHAPES[id])));
  return model;
}

const materials = new Map<string, THREE.Material[]>();
/** Materials of a die: painted and engraved faces, and its edges. Kept for the whole session. */
export function dieMaterials(look: DiceLook, sides: number): THREE.Material[] {
  const count = sides === 2 ? 2 : (SHAPES[sides] ?? SHAPES[6]).faces.length;
  const id = `${look}|${count}`;
  const cached = materials.get(id);
  if (cached) return cached;
  const skin = DICE_SKINS[look];
  const shape = shapeOf(sides === 2 ? 2 : count);
  const rows = Math.ceil(count / COLS);
  const atlas = () => {
    const canvas = document.createElement('canvas');
    canvas.width = COLS * CELL;
    canvas.height = rows * CELL;
    return canvas.getContext('2d')!;
  };
  const [color, height, surface, light] = [atlas(), atlas(), atlas(), atlas()];
  for (let i = 0; i < count; i++) {
    for (const ctx of [color, height, surface, light]) {
      ctx.save();
      ctx.translate((i % COLS) * CELL, Math.floor(i / COLS) * CELL);
      ctx.beginPath();
      ctx.rect(0, 0, CELL, CELL);
      ctx.clip();
    }
    paintFace(color, look, i + 1, shape, CELL);
    paintFaceMaps(height, surface, light, look, i + 1, shape, CELL);
    for (const ctx of [color, height, surface, light]) ctx.restore();
  }
  const texture = (ctx: CanvasRenderingContext2D, srgb = false) => {
    const tex = new THREE.CanvasTexture(ctx.canvas);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  };
  const skinSurface = texture(surface);
  const made = [
    new THREE.MeshPhysicalMaterial({
      map: texture(color, true),
      bumpMap: texture(height),
      bumpScale: 2.2,
      roughnessMap: skinSurface,
      metalnessMap: skinSurface,
      roughness: 1,
      metalness: 1,
      emissiveMap: texture(light, true),
      emissive: '#ffffff',
      emissiveIntensity: 1.1,
      clearcoat: skin.body.clearcoat,
      clearcoatRoughness: 0.12,
    }),
    new THREE.MeshPhysicalMaterial({ ...skin.edge, clearcoat: skin.body.clearcoat, clearcoatRoughness: 0.12 }),
  ];
  materials.set(id, made);
  return made;
}

/** Studio light for the dice: soft boxes around them, baked into the reflections (no HDR download). */
export function studioLight(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#141a2c');
  const box = (color: string, power: number, at: [number, number, number], size: [number, number]) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    mesh.position.set(...at);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  };
  // Behind the table: a die at rest must not mirror it on the face that shows the result
  box('#fff2d8', 9, [0, 4.5, -5], [7, 3]);
  box('#9fd0ff', 5, [-6, 2, 3], [2, 6]);
  box('#ffc490', 4, [6, 1, 3], [2, 6]);
  box('#ffffff', 2.5, [0, -1, 7], [8, 0.8]);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const { texture } = pmrem.fromScene(scene, 0.02);
  pmrem.dispose();
  return texture;
}

