// Browser regression check against the loaded game. No rendering or player
// movement. Restore the weather before the next frame, even on failure.
export function checkHandling(player = window.__game.player) {
  const { Atmos, GroundDetail } = window;
  const wet = GroundDetail.U.wet;
  const previous = { grip: Atmos.grip, shelter: Atmos.shelter };
  const depth = wet.value;
  const results = [];
  try {
    Atmos.shelter = 0;
    for (const fps of [30, 60, 120]) {
      const hz = fps * (fps < 50 ? 3 : 2);
      for (const mph of [0, 37, 65, 85]) {
        for (const steer of [0, -.2, .2]) {
          const car = new player.constructor({ userData: {} });
          car.precise = true;
          car.pos.set(-151, 5, 439);
          car.vz = mph / 2.23694;
          wet.value = 1;
          Atmos.grip = window.WEATHER.rain.grip;
          const input = { throttle: 1, brake: 0, handbrake: false, nos: false, steer };
          let peak = 0;
          for (let i = 0; i < (steer ? .3 : 2) * hz; i++) {
            player.drive.call(car, 1 / hz, input);
            car.pos.x += car.vx / hz;
            car.pos.z += car.vz / hz;
            peak = Math.max(peak, car.puddle);
          }
          const offset = car.pos.x + 151;
          const ok = steer ? car.heading * steer < 0 :
            Math.abs(offset) < .001 && Math.abs(car.heading) < 1e-6 && (!mph || peak > .5);
          if (!ok) throw Error(JSON.stringify({ fps, mph, steer, offset, heading: car.heading, peak }));
          results.push({ fps, mph, steer, offset, heading: car.heading, peak });
        }
      }
    }
  } finally {
    Object.assign(Atmos, previous);
    wet.value = depth;
  }
  return results;
}
