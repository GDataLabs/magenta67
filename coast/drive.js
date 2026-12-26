import { plantPalms } from './palms.js?v=20';
import { paintWorld, paintSky } from './paint.js?v=20';
import { brushTexture } from './brush.js?v=20';
import { paintHorizon } from './horizon.js?v=20';
import { paintBayview } from './bayview.js?v=20';
import { paintSea } from './sea.js?v=20';
import { styleMap } from './map.js?v=20';
import { paintLand } from './land.js?v=20';
import { tuneReflections, warmEffects } from './render.js?v=20';
import { trafficDetail } from './traffic.js?v=20';
import { installInk } from './ink.js?v=20';
import { paintWildlife } from './wildlife.js?v=20';
import { fitPhone } from './mobile.js?v=20';
import { paintSpray } from './night.js?v=20';
import { sunshine } from './sun.js?v=20';
import { orbitalStars } from './stars.js?v=20';
import { paintDeep } from './deep.js?v=20';
import { paintFire } from './fire.js?v=20';
import { paintCabin } from './cabin.js?v=20';
import { paintVerges, roadCover } from './verge.js?v=20';
import { paintRocks, standSigns } from './props.js?v=20';
import { paintMud } from './mud.js?v=20';
import { buildTown } from './town.js?v=20';
import { buildOldTown } from './oldtown.js?v=20';
import { scopeView } from './scope.js?v=20';
import { plantGrass } from './grass.js?v=20';

// A separate palette for the existing day cycle. The weather, fog distances,
// sun movement, and transitions are still handled by the game's sky clock.
const palette = {
  golden: {
    top: 0x49348c, mid: 0xec779a, sunHor: 0xffb050, farHor: 0xff96ae, fog: 0xd68caf,
    sunDir: [-1, .207, .135], sunColor: 0xffb573, sunI: 3.1,
    hemiSky: 0xc3acff, hemiGround: 0xff896f, hemiI: 1.65, water: 0x5455b5,
    biome: { m: 0xd68caf, d: 0xff9f77, a: 0xb793e8 }, lamps: .32, windows: .5
  },
  sunset: {
    top: 0x352277, mid: 0xb54291, sunHor: 0xff873e, farHor: 0xe36994, fog: 0xc37294,
    sunColor: 0xff985c, hemiSky: 0xbca0ff, hemiGround: 0xef607b, water: 0x544499,
    biome: { m: 0xc37294, d: 0xf1866c, a: 0x966aaa }
  },
  day: { top: 0x5279de, mid: 0x81c5fa, farHor: 0xffd7cd, water: 0x16b3c8, hemiSky: 0xcacaff },
  night: { top: 0x120d34, mid: 0x33276a, farHor: 0x4c2c63, hemiSky: 0x7163bd, water: 0x262063 },
  dawn: { top: 0x504bb8, mid: 0xdf91dc, sunHor: 0xffbf77, farHor: 0xff9eb9, water: 0x7757cf }
};

export function styleDrive(game, debug) {
  const { UI } = debug;
  UI.drawGauges = drawCluster;
  styleMap(game,UI);
  const { LIGHTING, SkyClock } = window;
  for (const [name, colors] of Object.entries(palette)) Object.assign(LIGHTING[name], colors);
  SkyClock.cache = {};
  SkyClock.apply(game, true);

  const { Atmos, THREE } = window;
  const sky = game.env.sky.material;
  const light = {
    printLight: { value: new THREE.Vector3() },
    coastSun: sky.uniforms.sunDir,
    coastLight: { value: 1 },
    coastGrain: { value: brushTexture() }
  };
  paintSky(game.env.sky,light);
  const stars = orbitalStars(game.env.sky);
  paintHorizon(window.World,light);
  paintBayview(game.scene);
  const updateSea = paintSea(window.World,window.Waves,debug.SimpleShade,light);
  // Car and streetlight positions, shared by the road and the verges.
  const shared = {};
  const cover = roadCover(game,window.World);
  Object.assign(shared,cover);
  const updateCar = paintWorld(game, light, shared);
  const nearVerges = paintVerges(game,window.World,{ ...light, ...cover });
  plantPalms(window.World, window.InstLod, window.Lod, light);
  const wildlife = paintWildlife(game,debug,light);
  const deep = paintDeep(game,debug,light,wildlife.warm);
  paintLand(game.scene,window.World.props,light,Object.assign(shared,deep.uniforms));
  const growGrass = plantGrass(game,shared,wildlife.warm);
  paintSpray(game,light);
  paintCabin(game,debug,light,wildlife.warm);
  paintRocks(game,debug,light,wildlife.warm);
  const updateMud=paintMud(game,debug,shared,wildlife.warm);
  window.__town = buildTown(game,debug,light,wildlife.warm);
  buildOldTown(game,debug,light,window.__town?.mat,wildlife.warm);
  const turnSigns = standSigns(game,window.__race.Race,light);
  const fire = paintFire(game,debug,light,wildlife.warm);
  const sun = sunshine(game,debug);
  const direct = installInk(game, debug, light.printLight);
  const view = {};
  const updateVisibility = tuneReflections(game,debug,view);
  const scope = view.scope = scopeView(game);
  const traffic = trafficDetail(game,debug);
  updateCar(game.player);
  fitPhone(game);
  warmEffects(game,debug,direct,wildlife,stars.points);
  const hideReef = farReef(game);
  const render = game.renderParts;
  game.renderParts = function (player) {
    light.printLight.value.set(THREE.MathUtils.smoothstep(game.env.sunDir.y,.28,.79) * (1-Atmos.night), Atmos.night, Atmos.wet);
    light.coastLight.value = Math.min(1,game.env.sun.intensity / 2) * (1 - .75 * Atmos.night);
    updateCar(player);
    updateSea();
    updateMud(player);
    hideReef();
    nearVerges(game.camera);
    sun.update(light);
    stars.update(debug.HighSky.spaceK(game.camera.position.y),Atmos.night,Atmos.wet,game.camera.position);
    wildlife.update(game.camera);
    updateVisibility();
    deep.update(game.camera);
    fire.update();
    turnSigns();
    growGrass();
    try {
      traffic.prepare();
      scope.before();
      render.call(this,player);
    } finally {
      scope.after();
      traffic.restore();
    }
  };
}

// Retain the 600 x 336 instrument surface, including player two's copy.
function drawCluster() {
  const c = this.gg;
  const car = this.game.player;
  const speed = Math.round((car.shownSpeed ? car.shownSpeed() : car.speed) * 2.23694);
  const gear = car.form === 'orb' ? 'E' : car.gear < 0 ? 'R'
    : (car.speed < .5 && car.throttle < .05) ? 'N' : String(car.gear);
  const ticks = Math.min(32, Math.round(car.rpm / 250));
  const key = [speed, gear, ticks].join('|');
  if (key === this.ggKey) return;
  this.ggKey = key;
  c.clearRect(0, 0, 600, 336);
  c.save();
  c.transform(1, 0, -.17, 1, 30, 0);
  c.fillStyle = 'rgba(27,14,48,.92)';
  c.fillRect(74, 68, 504, 226);
  c.fillStyle = '#fff1d9';
  c.fillRect(74, 294, 504, 6);
  for (const [i, color] of ['#ff206f', '#ff795b', '#ffce62'].entries()) {
    c.fillStyle = color;
    c.fillRect(74 + 42 * i, 294, 42, 6);
  }
  for (let i = 0; i < 32; i++) {
    c.fillStyle = i >= 26 ? '#ff2771' : i >= 20 ? '#ff9964' : '#ffcf62';
    c.globalAlpha = i < ticks ? 1 : .25;
    c.fillRect(88 + 15 * i, 85, 11, 36);
    if (i < ticks) {
      c.fillStyle = '#fff1d9';
      c.fillRect(88 + 15*i,85,11,5);
    }
  }
  c.globalAlpha = 1;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '850 21px Archivo, sans-serif';
  c.fillStyle = '#ffc85b';
  c.fillText('RPM × 1000', 165, 149);
  for (let k = 3; k <= 8; k++) c.fillText(k, 82 + k * 60, 149);
  c.fillRect(97, 182, 95, 92);
  c.fillStyle = '#211431';
  c.font = '900 72px Archivo, sans-serif';
  c.fillText(gear, 145, 233);
  c.fillStyle = ticks >= 30 ? '#ff9a6a' : '#fff6dc';
  c.textAlign = 'right';
  c.font = '900 147px Archivo, sans-serif';
  c.fillText(speed, 433, 237, 222);
  c.fillStyle = '#ff7194';
  c.font = '900 40px Archivo, sans-serif';
  c.fillText('MPH', 554, 260);
  c.restore();
}

// The whale's skeleton has a third of a million triangles. From the far side
// of the island, down among the hills, it is a speck at most.
function farReef(game) {
  const parts = ['leviathan','reefBones'].map(n => game.scene.getObjectByName(n)).filter(Boolean);
  let hidden = false;
  return () => {
    const { x,y,z } = game.camera.position;
    const d = Math.hypot(x+800,z-880), away = y < 130 && d > (hidden ? 1380 : 1450);
    // The game puts them back on every frame.
    if (away || hidden) for (const o of parts) o.visible = !away;
    hidden = away;
  };
}
