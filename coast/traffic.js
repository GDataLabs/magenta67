// Some stretches of road are isolated. A driver can try dozens of
// starting points before finding a connected pair. The route planner
// still chooses every trip, but it needn't search across separate islands
// or assemble and discard a fresh 3D car on each failed attempt.
function prepareRoads(traffic) {
  const graph = traffic.graph();
  const component = new Int32Array(graph.nodes.length);
  const stack = [];
  for (let i=0; i<component.length; i++) {
    if (component[i]) continue;
    component[i] = i+1;
    stack.push(i);
    while (stack.length) {
      const neighbors = graph.adj[stack.pop()];
      for (let k=0; k<neighbors.length; k+=2) {
        const next = neighbors[k];
        if (component[next]) continue;
        component[next] = i+1;
        stack.push(next);
      }
    }
  }
  const route = traffic.route;
  traffic.route = function (a,b,wander) {
    if (this.G === graph && component[a] !== component[b]) return null;
    return route.call(this,a,b,wander);
  };

  for (const name of ['spawnRoad','spawnFar']) {
    const spawn = traffic[name];
    traffic[name] = function (game,driver) {
      const trial = Object.create(this);
      let candidate;
      trial.makeCar = (g,kind,rv) => {
        if (!candidate) candidate = this.makeCar(g,kind,rv);
        else g.scene.add(candidate.V.mesh);
        return candidate;
      };
      trial.launch = car => this.launch(car);
      return spawn.call(trial,game,driver);
    };
  }
}

// A few models generate detailed wheel and lamp textures the first time
// they're built. Assemble the opening cast under the title artwork once.
// The game's normal spawn still picks the order, route, form and audio.
function stageDrivers(game, traffic) {
  if (!game.goWaiting || !window.RivalData.ready()) return null;
  const staged = new Map();
  const make = traffic.makeCar;
  const drivers = traffic.cast(game).slice(0,Math.min(4,traffic.N()));
  for (const rv of drivers) {
    const car = make.call(traffic,game,'road',rv);
    car.V.mesh.visible = false;
    staged.set(rv.name,car);
  }
  traffic.makeCar = function (g,kind,rv) {
    const car = staged.get(rv.name);
    if (!car || car.rv.kind !== rv.kind || car.rv.color !== rv.color) return make.call(this,g,kind,rv);
    staged.delete(rv.name);
    car.kind = kind;
    car.rv = rv;
    car.V.mesh.visible = !car.warming;
    return car;
  };
  let started;
  return () => {
    if (game.goWaiting) return true;
    started ??= game.t;
    if (staged.size && game.driving && game.t-started < 8) return true;
    for (const car of staged.values()) car.V.mesh.removeFromParent();
    staged.clear();
    traffic.makeCar = make;
    return false;
  };
}

// A rival can bring 20+ new textures into the first frame it's visible.
// Use the engine's texture collector with a separate, short-lived queue
// for nearby traffic. Keep touch devices on their on-demand memory budget.
function trafficTextures({ renderer, player }) {
  const { Roamers, TexUp, Race } = window;
  if (navigator.maxTouchPoints || !TexUp?.add) return () => {};
  const seen = new WeakSet();
  const pending = [];
  return () => {
    if (Race.state !== 'free') { pending.length = 0; return; }
    for (const { V, ghost } of Roamers.list) {
      if (ghost || seen.has(V.mesh) || V.pos.distanceToSquared(player.pos) > 370*370) continue;
      seen.add(V.mesh);
      const batch = { mesh:V.mesh, q:[], has:new Set(), age:0 };
      TexUp.add.call(batch,renderer,V.mesh);
      pending.push(batch);
    }
    while (pending.length) {
      const batch = pending[0];
      const { mesh, q } = batch;
      if (!mesh.parent || !q.length || ++batch.age > 360) {
        pending.shift();
        continue;
      }
      for (let i=q.length; i>0; i--) {
        const tex = q.shift();
        const im = tex.image;
        if (!tex.version || !im?.width || im.complete === false) { q.push(tex); continue; }
        if (renderer.properties.get(tex).__version === tex.version || im.width*im.height > 2048*2048) continue;
        // A failed optional upload must not interrupt steering or drawing.
        try { renderer.initTexture(tex); } catch { /* Retry on first use. */ }
        return;
      }
      return;
    }
  };
}

// At a distance the full cars can be fewer than ten pixels tall. Reuse
// their existing shadow model, glass and real wheel and lamp locations.
// No decals, chrome, paint masks or interior textures are needed there.
export function trafficDetail(game, { RIVAL_HQ }) {
  const { THREE:T, Roamers, Split } = window;
  // The road graph is static. Build it under the title artwork instead
  // of in the first physics update after a driver presses the gas.
  if (Roamers.N()) prepareRoads(Roamers);
  let staging = Roamers.N() && stageDrivers(game,Roamers);
  const upload = trafficTextures(game);
  const cars = new Map();
  const swaps = [];
  const rubber = new T.MeshLambertMaterial({ color:0x20182d });
  const glass = new T.MeshLambertMaterial({ color:0x383356 });
  const front = new T.MeshBasicMaterial({ color:0xffedbb });
  const rear = new T.MeshBasicMaterial({ color:0xff253d });
  const tire = new T.CylinderGeometry(1,1,1,8).rotateZ(Math.PI/2);
  const bulb = new T.OctahedronGeometry();

  function build(rv, { geo, glassGeo, D }) {
    const model = new T.Group();
    model.add(new T.Mesh(geo.userData.lod,new T.MeshLambertMaterial({ color:rv.color })));
    if (glassGeo) model.add(new T.Mesh(glassGeo,glass));
    for (const { x,y,z,w,r } of D.wheels) {
      const wheel = new T.Mesh(tire,rubber);
      wheel.position.set(x,y,z);
      wheel.scale.set(w,r,r);
      model.add(wheel);
    }
    for (const lamps of [D.head,D.tail]) {
      const ahead = lamps === D.head;
      for (const [x,y,z,r] of lamps) {
        const lens = new T.Mesh(bulb,ahead ? front : rear);
        lens.position.set(x,y,z+(ahead ? .055 : -.055));
        lens.scale.set(Math.max(.16,r),.11,.085);
        model.add(lens);
      }
    }
    model.visible = false;
    model.userData.dynamic = true;
    game.scene.add(model);
    return { model, original:null };
  }

  function prepare() {
    if (staging && !staging()) staging = null;
    upload();
    for (const { rv, V } of Roamers.list) {
      const root = V.mesh;
      if (!root.visible || root.parent !== game.scene || !root.userData.hq ||
          V.form === 'orb' || V.ship || V.boat || V.ride) continue;
      if (root.position.distanceToSquared(game.camera.position) < 155*155 ||
          (Split.on && root.position.distanceToSquared(Split.cam2.position) < 155*155)) continue;
      const source = RIVAL_HQ[rv.kind];
      if (!source?.geo?.userData.lod) continue;
      // Each stock driver appears at most once. Never swap player cars,
      // remote players, or a special form with a different silhouette.
      const key = rv.kind + ':' + rv.color;
      if (!cars.has(key)) cars.set(key,build(rv,source));
      const swap = cars.get(key);
      const { model } = swap;
      model.position.copy(root.position);
      model.quaternion.copy(root.quaternion);
      model.scale.copy(root.scale);
      model.visible = true;
      root.visible = false;
      swap.original = root;
      swaps.push(swap);
    }
  }

  function restore() {
    for (const swap of swaps) {
      swap.original.visible = true;
      swap.model.visible = false;
      swap.original = null;
    }
    swaps.length = 0;
  }

  return { prepare, restore };
}
