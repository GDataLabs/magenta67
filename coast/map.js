// The stock drivers' miniatures, rendered by CarIcons.shoot in the game's
// own studio. Cache only exact model / paint matches. Player builds and
// custom colours still take their own photo through the normal queue.
const models = [
  'longnose:2050615', 'longnose:15327951', 'mo15:789775', 'mo15:14197788',
  'muscle:2789258', 'muscle:15886875', 'nova:5909086', 'nova:14239263',
  'rho:7317724', 'rho:15856108', 'sting:12108751', 'vette:15790578',
  'player:shelby:12323665', 'player:shelby:3117055'
];
const sheet = new Image();
sheet.src = new URL('./traffic.webp', import.meta.url);

function stockIcons(game, icons) {
  const { W, H } = icons;
  if (sheet.naturalWidth !== W*4 || sheet.naturalHeight !== H*4) return;
  const drivers = window.Roamers?.N() ? window.Roamers.cast(game) : [];
  for (const color of [0xbc0b51, window.Split.PAINT]) {
    drivers.push({ kind:'player:shelby', color, base:'shelby',
      build:() => window.__dbg.buildCarMesh('shelby',color) });
  }
  for (const rv of drivers) {
    const key = rv.kind + ':' + rv.color;
    const i = models.indexOf(key);
    const old = icons.map.get(key);
    if (i < 0 || (old?.cv && old.full)) continue;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d');
    if (!ctx) break;
    ctx.drawImage(sheet,(i%4)*W,Math.floor(i/4)*H,W,H,0,0,W,H);
    if (!icons.alive(cv)) continue;
    if (old?.queued) icons.queue = icons.queue.filter(entry => entry !== old);
    icons.map.set(key,{ rv, cv, full: true, queued: false, n: 1 });
  }
}

// Print the base map once. The GPS, route, other racers, pins and names
// are separate live layers, so their colours and contrast stay intact.
function printMap(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  let img;
  try { img = ctx.getImageData(0,0,canvas.width,canvas.height); }
  catch { return; } // Keep the original if this browser cannot read the map.
  const pixels = img.data;
  for (let i=0; i<pixels.length; i+=4) {
    const r = pixels[i], g = pixels[i+1], b = pixels[i+2];
    const green = g > r*.94 && b < .9*g;
    const ocean = b > r+18 && g > r+6 && b > g;
    // Retain the roads and the special colours for decks and tunnels.
    if ((r > 228 && g > 199) || g > 228 || (r > 200 && g < 155)) continue;
    const ink = (r+2*g+b)/1020;
    pixels[i] = ocean ? 28+32*ink : green ? 41+99*ink : 52+124*ink;
    pixels[i+1] = ocean ? 68+115*ink : green ? 28+69*ink : 28+80*ink;
    pixels[i+2] = ocean ? 125+82*ink : green ? 65+93*ink : 68+84*ink;
  }
  ctx.putImageData(img,0,0);
}

export function styleMap(game, ui) {
  const seed = () => stockIcons(game,window.CarIcons);
  if (sheet.complete) seed();
  else sheet.addEventListener('load',seed,{ once:true });
  const draw = ui.drawMinimap;
  let image;
  function refresh() {
    const map = window.World.minimapImage;
    if (!map || image === map) return;
    image = map;
    printMap(map);
  }
  refresh();
  ui.drawMinimap = function () {
    refresh();
    draw.call(this);
  };
}
