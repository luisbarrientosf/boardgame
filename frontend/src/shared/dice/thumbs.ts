import * as THREE from 'three';
import { dieMaterials, dieModel, studioLight } from './die';
import type { DiceLook } from './skins';

const [W, H] = [360, 240];
let studio: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera } | null = null;
const cache = new Map<DiceLook, string>();
let queue: Promise<unknown> = Promise.resolve();

/** Pose of a die: its value towards the viewer, turned a little so three faces show */
const POSE = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.42, -0.5, 0.06));

function render(look: DiceLook): string {
  if (!studio) {
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(W, H, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene();
    scene.environment = studioLight(renderer);
    const key = new THREE.DirectionalLight('#fff3dc', 2.4);
    key.position.set(3, 6, 6);
    const rim = new THREE.DirectionalLight('#9fc4ff', 1.8);
    rim.position.set(-6, 2, -2);
    scene.add(new THREE.AmbientLight('#ffffff', 0.35), key, rim);
    const camera = new THREE.PerspectiveCamera(26, W / H, 0.1, 50);
    camera.position.set(0, 0, 5.3);
    studio = { renderer, scene, camera };
  }
  const { renderer, scene, camera } = studio;
  const dice = [
    { sides: 6, value: 6, x: -0.72, y: 0.02, z: 0, scale: 1.05 },
    { sides: 8, value: 8, x: 0.88, y: -0.1, z: 0.35, scale: 0.94 },
  ].map(({ sides, value, x, y, z, scale }) => {
    const model = dieModel(sides);
    const mesh = new THREE.Mesh(model.geometry, dieMaterials(look, sides));
    mesh.quaternion.copy(POSE).multiply(model.facing[value - 1]);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(scale);
    scene.add(mesh);
    return mesh;
  });
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/webp', 0.92);
  scene.remove(...dice);
  return url;
}

/** Picture of a set of dice. Drawn once per skin, one after another between frames, with a single WebGL context. */
export function diceThumb(look: DiceLook): Promise<string> {
  const cached = cache.get(look);
  if (cached) return Promise.resolve(cached);
  const job = queue.then(async () => {
    await document.fonts.load('900 80px "Cinzel Variable"').catch(() => undefined);
    await new Promise(requestAnimationFrame);
    const url = cache.get(look) ?? render(look);
    cache.set(look, url);
    return url;
  });
  queue = job.catch(() => undefined);
  return job;
}

/** Frees the WebGL context; the pictures stay. */
export function closeThumbStudio() {
  queue = queue.then(() => {
    // The painted materials are shared with the other canvases: only what this renderer uploaded goes away
    studio?.scene.environment?.dispose();
    studio?.renderer.dispose();
    studio?.renderer.forceContextLoss();
    studio = null;
  });
}
