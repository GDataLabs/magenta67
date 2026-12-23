import { appleMobile } from './mobile.js?v=15';

// One page of illustrations for the whole island. Paint the marks once in
// each animal's side view. Both detail levels use the same coordinates, so
// the spots stay on the same part of the coat when the camera pulls away.
// Entries are [tile, back, front, bottom, top] in the rig's local metres.
export const flanks = {
  horse:   [0, -.88, .94, .85, 1.61],
  deer:    [1, -.58, .62, .57, 1.02],
  bighorn: [2, -.61, .66, .45, .97],
  polar:   [3, -1, .8, .45, 1.26],
  possum:  [4, -.29, .24, .08, .32],
  seal:    [5, -.88, .96, .03, .55],
  iguana:  [6, -1.03, .44, .12, .51],
  gator:   [7, -1.01, .43, .08, .46]
};

export function makeCoatPrint() {
  const T = window.THREE;
  const page = document.createElement('canvas');
  page.width = page.height = appleMobile ? 512 : 1024;
  const c = page.getContext('2d');
  if (!c) {
    const empty = new T.DataTexture(new Uint8Array(4),1,1);
    empty.needsUpdate = true;
    return empty;
  }
  if (appleMobile) c.scale(.5,.5);
  const fill = (ink, path) => {
    c.fillStyle = ink;
    c.fill(new Path2D(path));
  };
  function oval(ink,x,y,w,h,turn=0) {
    c.fillStyle = ink;
    c.beginPath();
    c.ellipse(x,y,w,h,turn,0,Math.PI*2);
    c.fill();
  }
  // Leave a gutter for the mipmaps around each 480 x 160 illustration.
  const paint = (animal,draw) => {
    const [i] = flanks[animal];
    c.save();
    c.translate((i % 2)*512+16,Math.floor(i/2)*192+16);
    c.beginPath();
    c.rect(-7,-7,494,174);
    c.clip();
    draw();
    c.restore();
  };

  // Bay horses. The mane and stockings get their colour on the model.
  // A hooked brush mark follows each shoulder with dapples at the haunch.
  paint('horse',() => {
    fill('#601c4a55','M-5 61 Q32 6 93 16 Q133 19 161 55 Q104 19 69 56 L81 40 Q48 42 37 75 L32 52 L9 107Z');
    fill('#ffd38e80','M32 39 Q64 3 130 22 Q76 19 32 39 M111 29 Q149 27 170 56 L147 44 L151 52Z');
    fill('#551c4459','M-5 65 Q12 149 98 109 Q130 101 142 76 Q142 103 125 116 Q235 149 309 120 L289 134 Q350 126 358 81 Q369 121 391 109 L411 161 H-5Z');
    fill('#ffbd7078','M304 36 Q354 10 392 29 L376 31 L391 40 Q352 23 304 36 M372 49 Q391 67 368 82 Q382 59 358 47Z');
    fill('#44204252','M338 37 Q312 85 353 107 Q322 82 346 44Z');
    for (const [x,y,r] of [[48,79,5],[62,62,7],[85,51,6],[106,55,4],[80,80,5],[97,70,4],[62,94,3],[118,66,3]]) {
      oval('#ffdda18c',x,y,r*1.4,r,-.47);
    }
    fill('#ffe8bfa6','M54 36 Q73 23 94 27 L76 29 L78 31Z M360 26 L345 29 L362 30Z');
  });

  paint('deer',() => {
    fill('#8c2443aa','M0 46 Q66 -2 128 14 T266 29 L247 26 Q316 7 372 18 L329 2 L338 -6 H-6Z');
    fill('#ffefc9','M-6 22 Q57 16 31 90 L52 74 Q28 137 130 128 L121 122 Q210 148 289 119 L280 127 Q344 116 373 94 L385 170 H-6Z');
    fill('#fb863a70','M56 96 Q137 112 192 80 L172 97 Q311 81 359 36 Q306 112 166 119Z');
    for (const [x,y,r] of [[53,40,6],[72,28,5],[94,31,7],[119,35,6],[143,42,5],[168,47,4],[200,46,4],[231,45,3],[258,40,4],[274,38,3],
        [62,65,7],[83,49,8],[111,59,7],[134,66,5],[162,70,4],[194,66,4],[218,63,4],[80,85,6],[97,74,5],[116,91,4],[145,84,3],[57,88,4],[298,32,3]]) {
      oval('#ab3c326e',x-1,y+2,r*1.23,r,-.27);
      oval('#fff2ca',x,y,r*1.17,r*.88,-.27);
    }
    fill('#ffcf79','M292 37 Q323 16 346 27 L323 29 L329 32Z M305 100 Q344 91 356 72 Q344 98 305 100');
  });

  paint('bighorn',() => {
    fill('#55254788','M0 -6 H450 L397 44 L376 22 L368 61 L343 32 Q297 56 222 39 L248 35 Q162 28 130 55 L156 26 L58 48Z');
    fill('#fff2d0','M-8 5 L82 8 Q41 35 66 76 L49 67 Q63 113 142 125 L124 115 Q224 141 321 112 L311 122 L358 106 L382 171 H-8Z');
    fill('#ffc46c','M76 41 Q99 21 134 24 L103 31 L110 36Z M319 57 L335 42 L333 53 L348 49 L326 70 L328 59 L302 75Z');
    fill('#64224089','M336 72 Q325 101 350 115 L326 108 L335 122 L302 102Z M49 23 Q17 47 33 90 Q3 52 22 30Z');
  });

  paint('polar',() => {
    fill('#848be475','M0 20 Q25 122 130 112 L100 100 Q153 111 211 105 L191 111 Q250 120 339 87 L319 107 Q400 80 418 55 L483 135 L484 166 H-4Z');
    fill('#faf5ea','M26 65 L53 95 L40 70 Q69 101 112 97 L79 85 L105 84 Q50 69 42 32Z M350 44 Q371 57 354 85 Q391 60 368 43Z');
    fill('#8394d469','M308 103 L295 95 L319 77 L293 85 L325 56 L312 61 L355 30 Q344 46 341 70Z M99 27 L134 58 L129 44 L161 66 Q130 24 99 27Z');
    fill('#fffbe5','M110 21 L147 49 L141 36 L167 52 L147 29Z M336 63 L332 79 L344 72 L340 88 L358 63Z');
  });

  paint('possum',() => {
    fill('#392550','M-4 74 L64 31 L54 51 L128 27 L117 43 L203 31 L190 44 L250 40 L277 66 L277 47 L362 68 L350 49 L485 84 V-4 H-4Z');
    fill('#c7adf5','M28 35 L120 15 L94 25 L163 22 L85 39 L90 34 L32 52Z M167 29 L268 17 L214 32 L223 27Z M296 31 L361 40 L343 41 L369 53Z');
    fill('#ffeddc','M-2 153 L121 128 L98 139 L244 120 L225 132 L336 103 L311 117 L439 74 L430 105 L484 75 L485 165 H-3Z');
    fill('#382450ba','M42 101 L128 56 L114 71 L183 61 L95 93 L103 79Z M287 71 L368 92 L343 76 L388 82 L318 57 L338 72Z');
  });

  paint('seal',() => {
    fill('#e7f9fd','M0 113 Q122 127 251 100 Q332 87 363 65 Q403 41 463 66 L488 46 V170 H-4Z');
    fill('#83c9de','M4 103 Q95 127 181 100 Q120 126 4 109 M216 103 Q343 80 375 51 L358 71 Q332 96 216 103Z');
    for(const [x,y,r] of [[59,92,5],[85,73,8],[101,93,4],[111,58,5],[125,76,8],[144,93,4],[146,41,9],[161,62,5],[172,81,10],[189,49,9],[173,30,5],[210,68,6],[216,25,7],[235,44,5],[251,67,8],[263,25,4],[282,48,8],[306,64,4],[317,36,7],[335,49,4],[366,31,4]]) {
      oval('#242451',x,y,r*1.28,r,-.45);
      if(r>6) oval('#77adc7',x+2,y-2,r*.7,r*.48,-.5);
    }
    fill('#bbf7ffb3','M84 56 Q125 20 199 16 L176 20 L184 21 Q126 24 84 56 M260 14 L303 27 L277 23Z');
  });

  paint('iguana',() => {
    fill('#e3ff7c','M0 95 Q215 135 489 85 L490 166 H-4Z');
    for(const x of [3,73,147,220,295,367,427]) {
      c.save(); c.translate(x,0);
      fill('#095363','M-12 -4 H29 L54 56 L32 42 L28 91 L9 62 L2 74Z');
      fill('#05b89b','M-7 -4 L21 22 L33 37 L18 31 L14 62Z');
      oval('#ffe569',44,76,7,9,.3);
      oval('#f7ffc0',59,69,3,4,.3);
      c.restore();
    }
  });

  paint('gator',() => {
    fill('#0c3551','M-6 -5 H486 V69 L399 42 L386 66 L321 48 L250 70 L212 55 L146 64 L109 46 L29 72 L-6 57Z');
    fill('#ffe193','M-6 124 Q128 96 193 119 T404 110 L486 91 V170 H-6Z');
    for (let i=0; i<11; i++) {
      c.save(); c.translate(i*46,Math.sin(i*1.53)*7);
      fill('#28b99f','M-3 30 L17 18 L37 26 L30 40 L7 45Z');
      fill('#fbe784','M3 28 L13 20 L29 23 L15 23Z');
      fill('#19556b','M12 59 L28 53 L40 78 L28 99 L17 81 L2 74Z');
      fill('#9ade9e','M4 85 L13 94 L10 102 L-5 99Z');
      c.restore();
    }
  });

  // The bottom strip wraps around the convex eyes. Keep the glints large
  // enough to reduce cleanly to a few pixels in the chase camera.
  for (const [i,iris] of ['#da6c3a','#469bbd','#ffb41f','#9860b0'].entries()) {
    c.save();
    c.translate(128+i*256,896);
    c.fillStyle = '#170f2f';
    c.fillRect(-126,-126,252,252);
    const reptile = i === 2;
    oval(iris,0,7,98,98);
    if(reptile) {
      fill('#ffe866','M-93 29 Q-18 -23 97 11 Q53 150 -62 80Z');
      fill('#29152e','M4 -91 Q51 -15 1 96 Q-42 2 4 -91Z');
    } else {
      fill('#ffdc89','M-85 54 Q-18 97 90 43 Q38 130 -64 80Z');
      oval('#1a1234',4,-14,91,93);
    }
    oval('#fff9e1',39,-38,26,28,.3);
    oval('#fff5ec',-43,33,11,9);
    c.restore();
  }
  const texture = new T.CanvasTexture(page);
  texture.flipY = false;
  texture.colorSpace = T.SRGBColorSpace;
  texture.name = 'Coast wildlife illustrations';
  return texture;
}
