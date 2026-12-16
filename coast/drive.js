import { plantPalms } from './palms.js?v=3';
import { paintWorld, paintSky } from './paint.js?v=4';
import { installInk } from './ink.js?v=3';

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
  day: { top: 0x414ac4, mid: 0x81c5fa, farHor: 0xffd7cd, water: 0x16b3c8, hemiSky: 0xcacaff },
  night: { top: 0x120d34, mid: 0x33276a, farHor: 0x4c2c63, hemiSky: 0x7163bd, water: 0x262063 },
  dawn: { top: 0x504bb8, mid: 0xdf91dc, sunHor: 0xffbf77, farHor: 0xff9eb9, water: 0x7757cf }
};

export function styleDrive(game, { UI, Post }) {
  UI.drawGauges = drawCluster;
  const { LIGHTING, SkyClock } = window;
  for (const [name, colors] of Object.entries(palette)) Object.assign(LIGHTING[name], colors);
  SkyClock.cache = {};
  SkyClock.apply(game, true);

  paintSky(game.env.sky.material);
  paintWorld(game);
  plantPalms(window.World, window.InstLod, window.Lod);
  Post.mat.uniforms.maxBlur.value = 0;
  installInk(game, Post);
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
  c.transform(1, 0, -.18, 1, 52, 0);
  c.fillStyle = 'rgba(26,13,48,.89)';
  c.fillRect(74, 68, 504, 226);
  c.fillStyle = '#fff1d9';
  c.fillRect(74, 294, 504, 6);
  for (const [i, color] of ['#ff206f', '#ff795b', '#ffce62'].entries()) {
    c.fillStyle = color;
    c.fillRect(74 + 42 * i, 294, 42, 6);
  }
  for (let i = 0; i < 32; i++) {
    c.fillStyle = i >= 26 ? '#ff2771' : i >= 20 ? '#ff9964' : '#ffcf62';
    c.globalAlpha = i < ticks ? 1 : .24;
    c.fillRect(88 + 15 * i, 86, 11, 36);
  }
  c.globalAlpha = 1;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '900 22px Archivo, sans-serif';
  c.fillStyle = '#ffc85b';
  c.fillText('RPM × 1000', 165, 149);
  for (let k = 3; k <= 8; k++) c.fillText(k, 82 + k * 60, 149);
  c.fillRect(97, 182, 95, 92);
  c.fillStyle = '#211431';
  c.font = '900 72px Archivo, sans-serif';
  c.fillText(gear, 145, 233);
  c.fillStyle = '#fff6dc';
  c.textAlign = 'right';
  c.font = '900 147px Archivo, sans-serif';
  c.fillText(speed, 431, 234, 224);
  c.fillStyle = '#ff7194';
  c.font = '900 40px Archivo, sans-serif';
  c.fillText('MPH', 551, 260);
  c.restore();
}
