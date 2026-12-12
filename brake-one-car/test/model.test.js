const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../model");

test("physical density and particle mass come from the same geometry in the solver and spectrum", () => {
  const config = {N:60,L:2000,rho:.054,massMode:"physical",endTime:20};
  const r = M.simulate(config), expected = M.simulate({...config,rho:.030,massMode:"fixedDensity"});
  assert.equal(r.p.rho,.030); assert.equal(r.p.mass,1);
  assert.equal(r.u0,expected.u0);
  assert.deepEqual(r.frames,expected.frames);
  assert.deepEqual(M.spectrum(config),expected.modes);
  assert.ok(r.fastest.sigma < 0);
});

test("spectrum agrees with the finite-N mode stability inequality", () => {
  for (const N of [30, 70, 150]) for (const rho of [0.018, 0.054]) {
    const p = {...M.defaults, N, rho}, mass = rho * p.L / N;
    const a = rho ** 2 * M.hesitationSlope(rho, p) / mass;
    const b = -(rho ** 2) * M.equilibriumSlope(rho, p) / mass;
    for (const mode of M.spectrum(p)) {
      const cs = Math.cos(2 * Math.PI * mode.m / N);
      const stable = (1 + 2 * a * p.tau) * (1 + a * p.tau * (1 - cs)) >= b * p.tau * (1 + cs);
      assert.equal(mode.sigma <= 0, stable);
      assert.equal(mode.k, 2 * Math.PI * mode.m / p.L);
    }
  }
});
test("periodic slow regions and Fourier amplitudes recover a shifted mode", () => {
  for (const N of [35, 70]) for (const phase of [0, 1.2]) {
    const u = Float64Array.from({length:N}, (_, j) => 15 + 2 * Math.cos(6 * Math.PI * j / N + phase));
    const d = M.measure(u, M.trigTable(N));
    assert.equal(d.bands, 3); assert.equal(d.dominant, 3);
    assert.ok(Math.abs(d.amplitudes[2] - 2) < 1e-12);
  }
  const nyquist = M.measure(Float64Array.from({length:30}, (_,j) => (-1) ** j), M.trigTable(30));
  assert.ok(Math.abs(nyquist.amplitudes[14] - 1) < 1e-12);
});
test("unperturbed flow translates uniformly and never reaches onset", () => {
  const r = M.simulate({brakeFraction:0, endTime:20});
  const f = r.frames.at(-1);
  assert.equal(r.onset, null); assert.equal(f.dominant, null);
  assert.ok(Math.max(...f.x.map((x, j) => Math.abs(x - j * r.p.L / r.p.N - f.t * r.u0))) < 1e-8);
});
test("default early-time rate, mode and slow-region count survive a halved step", () => {
  for (const dt of [0.2, 0.1]) {
    const r = M.simulate({dt}), f = r.frames[r.onset];
    assert.equal(r.fastest.m, 2); assert.equal(f.t, 146); assert.equal(f.dominant, 2); assert.equal(f.bands, 2);
    const fit = M.fitRates(r, 60, 120)[1];
    assert.ok(Math.abs(fit.slope - r.fastest.sigma) < 2e-5);
    assert.ok(fit.r2 > 0.999);
  }
});
test("all six presets preserve positive spacing and the stable case stays below onset", () => {
  for (const N of [30, 70, 150]) for (const rho of [.018, .054]) {
    const r = M.simulate({N, rho});
    for (const f of r.frames) {
      let prev = f.x[N - 1] - r.p.L;
      for (const x of f.x) {assert.ok(x > prev); prev = x;}
    }
    if (rho === .018) {assert.equal(r.onset, null); assert.ok(r.frames.at(-1).rms < r.frames[0].rms);}
    else assert.ok(r.onset > 0);
  }
});

test("selected cars receive identical initial speed reductions with uniform initial gaps", () => {
  const r = M.simulate({N:43, L:1735, brakedCars:[0, 5, 42], brakeFraction:.08, endTime:2});
  for (let j = 0; j < 43; j++) {
    assert.ok(Math.abs(r.frames[0].x[j] - j * 1735 / 43) < 1e-10);
    assert.ok(Math.abs(r.frames[0].u[j] - r.u0 * ([0,5,42].includes(j) ? .92 : 1)) < 1e-12);
  }
  assert.throws(() => M.simulate({N:43,brakedCars:[43]}), /distinct car IDs/);
  assert.throws(() => M.simulate({N:4,brakedCars:[2,2]}), /distinct car IDs/);
});
test("equally braking diametrically opposite cars selects even modes", () => {
  const r = M.simulate({N:150, brakedCars:[0,75]});
  assert.equal(r.fastest.m, 3);
  for (let j=0; j<r.frames[0].amplitudes.length; j+=2) assert.ok(r.frames[0].amplitudes[j]<1e-12);
  assert.equal(r.frames[r.onset].dominant, 4);
  assert.equal(r.frames[r.onset].t, 122);
});
test("large arbitrary grids have the same Fourier amplitudes as direct summation", () => {
  for (const N of [193, 256, 501]) {
    const u = Float64Array.from({length:N}, (_,j) => 10 + .2 * Math.cos(14 * Math.PI * j/N) + (j === 3 ? -.1 : 0));
    const {amplitudes} = M.measure(u, M.trigTable(N));
    for (let m=1; m<=Math.floor(N/2); m++) {
      let re=0, im=0;
      u.forEach((value,j) => {
        re += (value-10) * Math.cos(2*Math.PI*m*j/N); im -= (value-10)*Math.sin(2*Math.PI*m*j/N);
      });
      assert.ok(Math.abs(amplitudes[m-1]-(2*m === N ? 1 : 2)*Math.hypot(re,im)/N)<1e-11);
    }
  }
});
test("two cars have one resolvable wavenumber and compressed headways substep stably", () => {
  const minimal = M.simulate({N:2,L:2000,endTime:8});
  assert.equal(minimal.modes.length, 1);
  const coarse = M.simulate({N:51,L:50,endTime:8});
  const fine = M.simulate({N:51,L:50,dt:.02,endTime:8});
  assert.ok(Math.max(...coarse.frames.at(-1).u.map((v,i)=>Math.abs(v-fine.frames.at(-1).u[i]))) < 1e-4);
});
