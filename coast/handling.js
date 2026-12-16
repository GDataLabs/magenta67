// Split.start builds a fresh player vehicle each time someone joins.
// Apply the correction to the two local drivers only, leaving AI alone.
export function installSteering(driver, split) {
  steadySteering(driver);
  const start = split.start;
  split.start = function (...args) {
    const previous = this.P2;
    const result = start.apply(this,args);
    if (this.P2 && this.P2 !== previous) steadySteering(this.P2);
    return result;
  };
}

// The shared Vehicle.drive integrates yaw before stepWorld moves the car.
// Correct it within the same physics substep. Keep the tyre forces,
// wheelspin, weather and splash depths intact.
export function steadySteering(car) {
  const drive = car.drive;
  const { smoothstep } = window.THREE.MathUtils;
  car.drive = function (dt, input) {
    const yaw = this.yawRate;
    const launch = this.launchK;
    const h = this.heading;
    const speed = Math.abs(this.vx * Math.sin(h) + this.vz * Math.cos(h));
    drive.call(this, dt, input);
    if (!this.feel || !this.onGround || this.surface !== 'road' || this.sph ||
        this.tw || this.bd || input.handbrake || this.burnout) return;

    // In Vehicle.drive the launch wobble comes after yaw damping. Wheelspin
    // still costs acceleration and shakes the camera.
    let correction = launch > .05 ? -Math.sin(this._sq) * .9 * launch * dt : 0;
    if (this.puddle > 0) {
      // Unequal front-wheel drag adds rotation before the yaw response.
      // Remove just that impulse with the same slide / collision damping.
      const sliding = Math.abs(this.vL) > 2.5;
      const k = sliding ? 3.2 : 9;
      const bump = 1 - smoothstep(this.bumpT, .5, 1.2);
      const retained = 1 - Math.min(1, (k + (10 - k) * bump) * dt);
      const pull = (this.puddleL - this.puddleR) * .9 * smoothstep(speed, 8, 30) * dt * 6;
      correction -= pull * retained;

      // Deep water normally cuts steering by up to 51%. Limit that cut to
      // 17% on rolling tyres. Leave the existing slide recovery alone.
      if (!sliding && this.aqua > 0) {
        const turn = this.yawRate + correction - yaw * retained;
        correction += turn * (.4 * this.aqua) / (1 - .6 * this.aqua);
      }
    }
    if (!correction) return;
    this.yawRate += correction;
    this.heading = h + this.yawRate * dt;
    if (this.heading > Math.PI) this.heading -= 2 * Math.PI;
    if (this.heading < -Math.PI) this.heading += 2 * Math.PI;
    this.accL = this.vF * this.yawRate;
  };
}
