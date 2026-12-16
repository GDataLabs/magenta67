// Used only by the Coast import map. Simple shading chooses stand-ins
// before the game's ready event. Keep the cave floor on its own shader
// from the start, as its puddle calculations need the standard material.
export * from '../assets/three.module.min.js?v=1a86fc41';
import { Scene as ThreeScene } from '../assets/three.module.min.js?v=1a86fc41';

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
