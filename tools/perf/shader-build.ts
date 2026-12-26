// Compiles the WGSL that three.js would send to the GPU for each world, in plain Node with no GPU.
//
// World modules are loaded through Vite (they use import.meta.glob and extensionless imports), and
// three's own node builder turns each material into WGSL. The renderer never starts: it gets a
// stand-in canvas and device, because building shader text asks neither for real work.
// `backend.createNodeBuilder` is not public three API, so shader-build.test.ts checks that it still
// behaves; the pinned three version keeps it from changing unnoticed.
import { join, relative } from 'node:path';
import type {
  Material,
  Mesh,
  Object3D,
  PerspectiveCamera,
  Scene,
  Sprite,
  WebGPURenderer,
} from 'three/webgpu';
import { createServer, type ViteDevServer } from 'vite';
import { loadViewpointsNode } from '../../src/capture/viewpoints/node.ts';
import { discoverWorldsNode } from '../../src/worlds/registry.node.ts';
import type { Stage, StageContext, WorldFactory, WorldModule } from '../../src/worlds/stage.ts';

const root = join(import.meta.dirname, '..', '..');

/** The phone that budgets are about, for the share of the screen a mesh covers. CSS pixels. */
export const REFERENCE_VIEW = { width: 390, height: 844 } as const;

/** One shader program and how it is drawn. */
export interface ShaderProgram {
  /** Stable within a world, and used as the key of its budget. */
  readonly key: string;
  /** Meshes drawn with this program, or with one that differs only in the value of constants. */
  readonly meshes: number;
  /** Different shader texts among those meshes. Each one is a pipeline the browser compiles. */
  readonly variants: number;
  readonly vertex: string;
  readonly fragment: string;
  /** Draws per mesh: 2 when three draws back faces and then front faces. */
  readonly passes: number;
  readonly blend: 'opaque' | 'blended' | 'additive';
  /** MSAA samples of the target. The fragment shader still runs once per pixel inside a triangle. */
  readonly samples: number;
  readonly instances: number;
  /**
   * Share of the reference view inside the outline of the mesh's bounding sphere, from the world's
   * default viewpoint. Null when that says nothing: screen-sized quads, labels, points.
   */
  readonly coveredFraction: number | null;
}

export interface WorldShaders {
  readonly id: string;
  readonly programs: readonly ShaderProgram[];
}

/** Where to look. Tests pass a folder of fixture worlds. */
export interface ScanOptions {
  readonly worldsDir?: string;
}

interface NodeBuilder {
  scene: Scene;
  material: Material;
  camera: PerspectiveCamera;
  readonly context: { material?: Material };
  build(): void;
  readonly vertexShader: string;
  readonly fragmentShader: string;
}

/** The private parts of three r184 that this file relies on. */
interface HeadlessRenderer {
  _initialized: boolean;
  readonly samples: number;
  readonly backend: {
    device: { features: Set<string>; limits: object };
    createNodeBuilder(object: Object3D, renderer: WebGPURenderer): NodeBuilder;
  };
}

type Drawn = Mesh | Sprite;

function isDrawn(object: Object3D): object is Drawn {
  return 'material' in object;
}

/** A canvas that accepts every call and draws nothing. Labels measure and draw text at setup. */
function standInCanvas(): object {
  const context = new Proxy(
    {},
    {
      get: (_, property) => (property === 'measureText' ? () => ({ width: 100 }) : () => undefined),
      set: () => true,
    },
  );
  return {
    width: 1,
    height: 1,
    style: {},
    getContext: () => context,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    setAttribute: () => undefined,
  };
}

/** Runs `work` with the few browser globals that building a world touches, then removes them. */
async function withBrowserGlobals<T>(work: () => Promise<T>): Promise<T> {
  class StandInFontFace {
    load(): Promise<this> {
      return Promise.resolve(this);
    }
  }
  const stand: Record<string, unknown> = {
    document: {
      createElement: standInCanvas,
      createElementNS: standInCanvas,
      fonts: { add: () => undefined },
    },
    FontFace: StandInFontFace,
    location: new URL('http://localhost/'),
    self: globalThis,
  };
  const before = new Map(
    Object.keys(stand).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]),
  );
  for (const [name, value] of Object.entries(stand)) {
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
  try {
    return await work();
  } finally {
    for (const [name, descriptor] of before) {
      if (descriptor === undefined) Reflect.deleteProperty(globalThis, name);
      else Object.defineProperty(globalThis, name, descriptor);
    }
  }
}

/** three reports a broken node graph on the console and carries on. Here that is an error. */
async function failOnThreeWarnings<T>(work: () => Promise<T>): Promise<T> {
  const { warn, error } = console;
  const heard: string[] = [];
  const listen =
    (pass: (...args: unknown[]) => void) =>
    (...args: unknown[]): void => {
      const text = args.map(String).join(' ');
      if (text.includes('THREE.')) heard.push(text);
      else pass(...args);
    };
  console.warn = listen(warn);
  console.error = listen(error);
  try {
    const result = await work();
    if (heard.length > 0) throw new Error(`three.js reported:\n${heard.join('\n')}`);
    return result;
  } finally {
    console.warn = warn;
    console.error = error;
  }
}

/** Compiles every program of every world in the folder, in order of world id. */
export async function buildWorldShaders(options: ScanOptions = {}): Promise<WorldShaders[]> {
  const worldsDir = options.worldsDir ?? join(root, 'src', 'worlds');
  const worlds = await discoverWorldsNode(worldsDir);
  if (worlds.length === 0) throw new Error(`no worlds in ${worldsDir}`);
  const viewpoints = await loadViewpointsNode();

  return withBrowserGlobals(async () => {
    const server = await createServer({
      root,
      configFile: false,
      server: { middlewareMode: true, hmr: false, ws: false },
      optimizeDeps: { noDiscovery: true, include: [] },
      appType: 'custom',
      logLevel: 'error',
    });
    try {
      const result: WorldShaders[] = [];
      for (const world of worlds) {
        const viewpoint = viewpoints.find((v) => v.id === world.defaultViewpointId);
        if (viewpoint === undefined) {
          throw new Error(`world ${world.id}: no viewpoint "${world.defaultViewpointId}"`);
        }
        const context: StageContext = {
          viewpoint,
          reversedDepth: viewpoint.reversedDepthBuffer,
          maxAnisotropy: 1,
          // As in a capture, the date is the viewpoint's own, so every run builds the same text.
          captureId: viewpoint.id,
          params: new URLSearchParams(),
        };
        const file = `/${relative(root, join(worldsDir, `${world.id}.ts`))}`;
        const programs = await failOnThreeWarnings(async () =>
          compileStage(await loadStage(server, file, context), viewpoint.reversedDepthBuffer),
        );
        result.push({ id: world.id, programs });
      }
      return result;
    } finally {
      await server.close();
    }
  });
}

async function loadStage(
  server: ViteDevServer,
  file: string,
  context: StageContext,
): Promise<Stage> {
  const world = (await server.ssrLoadModule(file)) as WorldModule;
  if (world.createStage !== undefined) return world.createStage(context);
  if (world.factory === undefined)
    throw new Error(`${file} exports neither createStage nor factory`);
  const { wrapWorldFactory } = (await server.ssrLoadModule('/src/worlds/stage.ts')) as {
    wrapWorldFactory(factory: WorldFactory, context: StageContext): Promise<Stage>;
  };
  return wrapWorldFactory(world.factory, context);
}

async function compileStage(stage: Stage, reversedDepth: boolean): Promise<ShaderProgram[]> {
  // Imported the way world modules get it, so that both share one copy of three.
  const THREE = await import('three/webgpu');
  const { pass } = await import('three/tsl');

  const renderer = new THREE.WebGPURenderer({
    canvas: standInCanvas() as HTMLCanvasElement,
    antialias: true,
    reversedDepthBuffer: reversedDepth,
  });
  // The types leave these out because they are private; see the note at the top.
  const headless = renderer as unknown as HeadlessRenderer;
  headless.backend.device = { features: new Set(), limits: {} };
  headless._initialized = true;

  const compile = (object: Drawn, scene: Scene, camera: PerspectiveCamera): NodeBuilder => {
    const material = object.material as Material;
    const builder = headless.backend.createNodeBuilder(object, renderer);
    builder.scene = scene;
    builder.material = material;
    builder.camera = camera;
    builder.context.material = material;
    builder.build();
    return builder;
  };

  const { scene, camera } = stage;
  camera.aspect = REFERENCE_VIEW.width / REFERENCE_VIEW.height;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  scene.updateMatrixWorld(true);

  const drawn: Drawn[] = [];
  scene.traverse((object) => {
    if (isDrawn(object)) drawn.push(object);
  });

  const programs = new Map<string, ShaderProgram>();
  const texts = new Map<string, Set<string>>();
  const keys = new Set<string>();
  type Facts = Omit<ShaderProgram, 'key' | 'meshes' | 'variants' | 'vertex' | 'fragment'>;
  const add = (name: string, facts: Facts, builder: NodeBuilder): void => {
    const { vertexShader: vertex, fragmentShader: fragment } = builder;
    const code = `${vertex}\n${fragment}`;
    const id = JSON.stringify([name, withoutConstants(code), facts.passes, facts.blend]);
    const seen = (texts.get(id) ?? new Set<string>()).add(code);
    texts.set(id, seen);
    const same = programs.get(id);
    if (same !== undefined) {
      programs.set(id, {
        ...same,
        meshes: same.meshes + 1,
        variants: seen.size,
        instances: Math.max(same.instances, facts.instances),
        coveredFraction:
          same.coveredFraction === null || facts.coveredFraction === null
            ? null
            : Math.max(same.coveredFraction, facts.coveredFraction),
      });
      return;
    }
    let key = name;
    for (let n = 2; keys.has(key); n++) key = `${name} ${n}`;
    keys.add(key);
    programs.set(id, { key, meshes: 1, variants: 1, vertex, fragment, ...facts });
  };

  for (const object of drawn) {
    if (Array.isArray(object.material)) {
      throw new Error(`mesh "${object.name}" has several materials, which this scan cannot read`);
    }
    const { material } = object;
    const twice =
      material.transparent && material.side === THREE.DoubleSide && !material.forceSinglePass;
    const count =
      object.geometry instanceof THREE.InstancedBufferGeometry ? object.geometry.instanceCount : 1;
    add(
      programName(object),
      {
        passes: twice ? 2 : 1,
        blend: !material.transparent
          ? 'opaque'
          : material.blending === THREE.AdditiveBlending
            ? 'additive'
            : 'blended',
        samples: headless.samples,
        instances: count,
        coveredFraction: coveredFraction(object, camera, count),
      },
      compile(object, scene, camera),
    );
  }

  // The full-screen draw that takes the scene to the canvas. RenderPipeline keeps its quad private.
  const pipeline = new THREE.RenderPipeline(renderer, pass(scene, camera)) as unknown as {
    _update(): void;
    readonly _quadMesh: Mesh & { readonly camera: PerspectiveCamera };
  };
  pipeline._update();
  const quad = pipeline._quadMesh;
  add(
    'output pass',
    { passes: 1, blend: 'opaque', samples: 1, instances: 1, coveredFraction: 1 },
    compile(quad, new THREE.Scene(), quad.camera),
  );
  return [...programs.values()];
}

/**
 * Shader text with its fractional constants blanked. Two shaders that match after this cost the
 * same. Whole numbers stay, since they can be loop bounds, and so does the constant by which
 * wgsl-cost.ts recognises an inlined hash.
 */
function withoutConstants(code: string): string {
  return code.replaceAll(/\b\d+\.\d+(?:e[+-]?\d+)?\b/g, (n) => (n === '33.33' ? n : '#'));
}

/** Landmark labels differ in name only, so they share one budget. */
function programName(object: Drawn): string {
  if (object.name.startsWith('label ')) return 'labels';
  return object.name === '' ? `unnamed ${object.type}` : object.name;
}

function coveredFraction(
  object: Drawn,
  camera: PerspectiveCamera,
  instances: number,
): number | null {
  if (!('isMesh' in object) || instances !== 1 || !object.frustumCulled) return null;
  if (object.geometry.boundingSphere === null) object.geometry.computeBoundingSphere();
  const sphere = object.geometry.boundingSphere?.clone().applyMatrix4(object.matrixWorld);
  if (sphere === undefined || !(sphere.radius > 0)) return null;
  const centre = sphere.center.applyMatrix4(camera.matrixWorldInverse);
  const distance = centre.length();
  if (distance <= sphere.radius) return 1;
  const tanHalf = Math.tan((camera.fov * Math.PI) / 360);
  // Radius and centre of the outline in half-heights of the screen, treating it as a circle.
  const radius = Math.tan(Math.asin(sphere.radius / distance)) / tanHalf;
  if (centre.z >= 0) return 0;
  const x = centre.x / -centre.z / tanHalf;
  const y = centre.y / -centre.z / tanHalf;
  return circleInScreen(x, y, radius, camera.aspect);
}

/** Share of the screen (2·aspect by 2, centred on 0) inside a circle, by sampling it. */
function circleInScreen(x: number, y: number, radius: number, aspect: number): number {
  const steps = 200;
  let inside = 0;
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < steps; j++) {
      const dx = ((2 * i + 1) / steps - 1) * aspect - x;
      const dy = (2 * j + 1) / steps - 1 - y;
      if (dx * dx + dy * dy <= radius * radius) inside++;
    }
  }
  return inside / (steps * steps);
}
