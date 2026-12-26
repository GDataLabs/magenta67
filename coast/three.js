// Used only by the Coast import map. Simple shading chooses stand-ins
// before the game's ready event. Keep the cave floor on its own shader
// from the start, as its puddle calculations need the standard material.
export * from '../assets/three.module.min.js?v=1a86fc41';
import {
  Scene as ThreeScene, PMREMGenerator as Reflections,
  WebGLRenderer as Renderer, WebGLCubeRenderTarget as CubeTarget, WebGLRenderTarget as Target,
  TextureLoader as Loader, EquirectangularReflectionMapping
} from '../assets/three.module.min.js?v=1a86fc41';
import { appleMobile, trackDraws } from './mobile.js?v=21';

function resize(image,width,height) {
  const c = document.createElement('canvas');
  c.width=width;
  c.height=height;
  const pen = c.getContext('2d');
  if (!pen) return image;
  pen.drawImage(image,0,0,width,height);
  return c;
}

// The small lit-window masks account for a separate 512px RGBA texture
// on each building type. Preserve the full-colour facades and signage.
export class TextureLoader extends Loader {
  load(url,onLoad,progress,error) {
    if (!appleMobile || !/bld_\w+_win\.webp(?:\?|$)/.test(url)) return super.load(url,onLoad,progress,error);
    return super.load(url,t => {
      if (t.image.width>256) t.image=resize(t.image,256,256);
      onLoad?.(t);
    },progress,error);
  }
}

// The game keeps a filtered studio reflection for every sky / weather pair
// it has visited. The pinned Three build hardcodes 256 in fromScene. These
// are soft gradients and broad light panels, so 64 per face is sufficient
// on a phone. Keep the generator's own mip layout and sampling constants.
export class PMREMGenerator extends Reflections {
  _setSize(size) {
    super._setSize(appleMobile ? Math.min(64,size) : size);
  }
}

// The six faces of the Inner Moon sky live on the GPU even on the island.
export class WebGLCubeRenderTarget extends CubeTarget {
  constructor(size,options) {
    super(appleMobile ? Math.min(128,size) : size,options);
  }
}

// An existing Coast player can have upscaling or the rear-view mirror
// enabled. Their offscreen buffers request their own multisampling even
// with antialiasing disabled on the main WebGL context.
export class WebGLRenderTarget extends Target {
  constructor(width,height,options) {
    super(width,height,appleMobile && options?.samples ? {...options,samples:0} : options);
  }
}

export class WebGLRenderer extends Renderer {
  constructor(options) {
    super(appleMobile ? { ...options, antialias:false } : options);
    if (!appleMobile) return;
    this.coastCache = trackDraws(this);
    this.coastLinear = this.extensions.has('EXT_color_buffer_float') ||
      this.extensions.has('EXT_color_buffer_half_float');

    // The car's chrome has two more studio gradients. Shrink these before
    // Three derives its own full set of filtered reflections on compile.
    const compile = this.compile;
    const prepared = new WeakSet();
    this.compile = function (scene,camera,lights) {
      // The shared warmup prepares the island twice, for mirrors and
      // for the screen. With the linear ink pass both use the former.
      // Leave compilation of post effects, overlays and previews alone.
      if (this.coastLinear && !this.getRenderTarget() && camera.isPerspectiveCamera &&
          (lights || scene).fog) return new Set();
      if (!prepared.has(scene)) {
        prepared.add(scene);
        scene.traverse(o => {
          const t = o.material?.envMap;
          if (t?.mapping===EquirectangularReflectionMapping && t.isCanvasTexture && t.image.width>256) {
            t.image=resize(t.image,256,128);
            t.needsUpdate=true;
          }
        });
      }
      return compile.call(this,scene,camera,lights);
    };
  }
}

function keepPuddles({ child }) {
  if (child.material?.customProgramCacheKey?.() !== 'cavemud') return;
  child.material.userData.full = true;
  this.removeEventListener('childadded',keepPuddles);
}

function findCave({ child }) {
  if (child.name !== 'caveOuter') return;
  child.addEventListener('childadded',keepPuddles);
  this.removeEventListener('childadded',findCave);
}

export class Scene extends ThreeScene {
  constructor() {
    super();
    this.addEventListener('childadded',findCave);
  }
}
