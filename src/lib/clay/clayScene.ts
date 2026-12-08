import type * as THREE from 'three';
import { STANDARD_SET } from '../renderSet';
import type { RenderShot } from '../export/shotsBlock';
import type { LayoutObject } from '../../types/blueprint';
import { cameraAt, figureMotion, type FigurePose } from './pose';

type Three = typeof THREE;

/** The numbers shot8-style SHOTS carry, as a three.js picture. Blender's axes (z up, y away from the camera) are kept inside `world`, which is turned upright. */
export interface ClayScene {
  render(fr: number): void;
  /** Draws the set (figures as at the start) from any point, looking at another: for moving around a model by hand. */
  view(pos: readonly [number, number, number], target: readonly [number, number, number]): void;
  /** For the interactive viewer: a new picture size. */
  resize(w: number, h: number): void;
  dispose(): void;
}

/** Only for the interactive viewer, never for a render: a floor of its own grey and dark outlines, so furniture tops do not melt into the floor. */
export interface ViewerExtras {
  ground?: number;
  edges?: boolean;
}

const grey = (v: number) => [v, v, v] as const;

/**
 * Workbench's "studio" light, as far as it can be copied: the shading depends on which way a surface faces relative to the camera (the light is
 * fixed to the camera, so it does not change when the camera moves), not on where the surface is in the set. `light` is the direction the light
 * comes from in the camera's own axes (x right, y up, z toward the viewer).
 */
export interface Look {
  ambient: number;
  diffuse: number;
  light: [number, number, number];
}
/** Fitted to a Blender Workbench frame of the standard set (12 surfaces facing different ways, within about 2% of the picture). */
export const DEFAULT_LOOK: Look = { ambient: 0, diffuse: 0.54, light: [-0.27, 0.36, 0.89] };

/**
 * Builds the set, the figures and the camera of one shot and draws any frame of it on `canvas`. This is the browser stand-in for the
 * Blender Workbench render: flat grey objects, a ground plane, a plain sky, simple studio light. It is an experiment; compare with the
 * Colab render before trusting it for a real generation.
 */
export function buildClayScene(T: Three, canvas: HTMLCanvasElement | OffscreenCanvas, shot: RenderShot, size: { w: number; h: number }, fps: number, look: Look = DEFAULT_LOOK, extras: ViewerExtras = {}): ClayScene {
  T.ColorManagement.enabled = false; // the shader below does the sRGB step itself, as Blender's "Standard" view does
  const renderer = new T.WebGLRenderer({ canvas: canvas as HTMLCanvasElement, antialias: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = T.LinearSRGBColorSpace;
  renderer.setSize(size.w, size.h, false);
  const frames = Math.max(1, Math.round(shot.seconds * fps));
  const sky = shot.sky ?? 0.2;

  const scene = new T.Scene();
  const skyShown = sky <= 0.0031308 ? sky * 12.92 : 1.055 * sky ** (1 / 2.4) - 0.055; // Blender's sky number is a linear level
  scene.background = new T.Color(skyShown, skyShown, skyShown);
  const world = new T.Group();
  world.rotation.x = -Math.PI / 2; // Blender (x, y, z) -> three (x, z, -y)
  scene.add(world);


  const mats = new Map<string, THREE.Material>();
  const mat = (c: readonly number[]) => {
    const k = c.join(',');
    let m = mats.get(k);
    if (!m) {
      m = new T.ShaderMaterial({
        uniforms: { uColor: { value: new T.Vector3(c[0], c[1], c[2]) }, uAmb: { value: look.ambient }, uDiff: { value: look.diffuse }, uL: { value: new T.Vector3(...look.light).normalize() } },
        vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform vec3 uColor; uniform float uAmb; uniform float uDiff; uniform vec3 uL; varying vec3 vN; void main(){ float l = max(dot(normalize(vN), uL), 0.0); vec3 c = clamp(uColor * (uAmb + uDiff * l), 0.0, 1.0); vec3 s = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); gl_FragColor = vec4(s, 1.0); }',
      });
      mats.set(k, m);
    }
    return m;
  };
  const geoms: THREE.BufferGeometry[] = [];
  const geo = <G extends THREE.BufferGeometry>(g: G) => (geoms.push(g), g);
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => new T.Mesh(g, m);

  const ground = mesh(geo(new T.PlaneGeometry(200, 200)), mat(grey(extras.ground ?? 0.5)));
  world.add(ground);

  const objects: LayoutObject[] = shot.objects ?? STANDARD_SET.map((o) => ({ shape: o.shape, loc: [...o.loc] as [number, number, number], scale: [...o.scale] as [number, number, number], name: '', becomes: '' }));
  for (const o of objects) {
    const g = o.shape === 'cube' ? new T.BoxGeometry(2, 2, 2) : o.shape === 'sphere' ? new T.SphereGeometry(1, 48, 24).rotateX(Math.PI / 2) : o.shape === 'cylinder' ? new T.CylinderGeometry(1, 1, 2, 48).rotateX(Math.PI / 2) : new T.ConeGeometry(1, 2, 48).rotateX(Math.PI / 2);
    const m = mesh(geo(g), mat(grey(o.shade ?? 0.5)));
    m.position.set(o.loc[0], o.loc[1], o.loc[2]);
    m.scale.set(o.scale[0], o.scale[1], o.scale[2]);
    if (o.rot) m.rotation.set((o.rot[0] * Math.PI) / 180, (o.rot[1] * Math.PI) / 180, (o.rot[2] * Math.PI) / 180, 'ZYX');
    if (extras.edges) {
      const lm = new T.LineBasicMaterial({ color: 0x111111 });
      mats.set(`edges${mats.size}`, lm);
      m.add(new T.LineSegments(geo(new T.EdgesGeometry(g, 30)), lm));
    }
    world.add(m);
  }

  const lastSeconds = (frames - 1) / fps;
  const figs = shot.figures.map((f) => {
    const m = mat(f.color ?? grey(f.shade ?? 0.5));
    const root = new T.Group();
    root.rotation.order = 'ZYX';
    const neck = new T.Group();
    neck.position.set(0, 0, f.body_h);
    neck.rotation.order = 'ZYX';
    root.add(neck);
    const body = mesh(geo(new T.CylinderGeometry(f.body_r, f.body_r, f.body_h, 32).rotateX(Math.PI / 2)), m);
    body.position.z = f.body_h / 2;
    root.add(body);
    const hz = f.head_r; // head centre, relative to the neck
    const add = (g: THREE.BufferGeometry, x: number, z: number) => {
      const p = mesh(geo(g), m);
      p.position.set(x, 0, z);
      neck.add(p);
    };
    add(new T.SphereGeometry(f.head_r, 32, 16), 0, hz);
    add(new T.ConeGeometry(f.head_r * 0.45, f.head_r * 1.4, 24).rotateZ(-Math.PI / 2), f.head_r * 1.4, hz);
    if (f.hat) {
      const brim = f.head_r * 1.85;
      const crown = f.head_r * 1.7;
      add(new T.CylinderGeometry(f.head_r * 1.7, f.head_r * 1.7, 0.03, 32).rotateX(Math.PI / 2), 0, brim);
      add(new T.CylinderGeometry(f.head_r * 1.05, f.head_r * 1.05, crown, 32).rotateX(Math.PI / 2), 0, brim + crown / 2);
    }
    world.add(root);
    return { root, neck, motion: figureMotion(f, lastSeconds) };
  });

  const camera = new T.PerspectiveCamera(40, size.w / size.h, 0.05, 1000);
  // Blender's lens is on a 36 mm sensor across the width; three wants the vertical angle.
  camera.fov = (2 * Math.atan(18 / shot.lens / (size.w / size.h)) * 180) / Math.PI;
  camera.updateProjectionMatrix();
  const to3 = (v: readonly number[]) => new T.Vector3(v[0], v[2], -v[1]);

  const apply = (p: FigurePose, f: (typeof figs)[number]) => {
    f.root.position.set(p.x, p.y, p.z);
    f.root.rotation.set(0, p.lean, p.yaw);
    f.neck.rotation.set(0, p.neckPitch, p.neckYaw);
  };

  return {
    render(fr) {
      const t = (fr - 1) / fps;
      figs.forEach((f) => apply(f.motion(t), f));
      const c = cameraAt(shot, frames, fr);
      camera.position.copy(to3(c.pos));
      camera.up.set(0, 1, 0);
      camera.lookAt(to3(c.target));
      renderer.render(scene, camera);
    },
    view(pos, target) {
      figs.forEach((f) => apply(f.motion(0), f));
      camera.position.copy(to3(pos));
      camera.up.set(0, 1, 0);
      camera.lookAt(to3(target));
      renderer.render(scene, camera);
    },
    resize(w, h) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.fov = (2 * Math.atan(18 / shot.lens / (w / h)) * 180) / Math.PI;
      camera.updateProjectionMatrix();
    },
    dispose() {
      geoms.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      renderer.dispose();
    },
  };
}
