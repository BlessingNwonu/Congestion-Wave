// Space-time cell averages on a fixed Eulerian road grid. The two models only share their initial data.
function buildDensityFields(run, equilibrium, cells = 384) {
  const {p, frames, u0} = run;
  const dx = p.L / cells, c = p.hesitation;
  const micro = new Float32Array(frames.length * cells), macro = new Float32Array(micro.length);
  const brakeWeight = new Float64Array(cells), selected = new Set(p.brakedCars);
  const row = new Float64Array(cells);
  // Integrate the piecewise constant headway field exactly over each road cell, including the seam.
  for (let t = 0; t < frames.length; t++) {
    const x = frames[t].x, offset = Math.floor(x[0] / p.L) * p.L;
    row.fill(0);
    for (let j = 0; j < p.N; j++) {
      const left = (x[j] - offset) / dx;
      const right = ((j + 1 === p.N ? x[0] + p.L : x[j+1]) - offset) / dx;
      const rho = (p.mass / dx) / (right - left);
      for (let k = Math.floor(left); k < Math.ceil(right); k++) {
        const weight = Math.min(right, k+1) - Math.max(left, k);
        const bin = (k % cells + cells) % cells;
        row[bin] += weight * rho;
        if (t === 0 && selected.has(j)) brakeWeight[bin] += weight;
      }
    }
    micro.set(row, t * cells);
  }
  // Conservative relaxed ARZ: Q=(rho, rho*w), F=u*Q, w=u+c*log(rho/rhoBar).
  // Changing the reference density just adds a constant to w.
  const density = new Float64Array(cells).fill(p.rho), z = new Float64Array(cells);
  const rho1 = new Float64Array(cells), z1 = new Float64Array(cells);
  const massFlux = new Float64Array(cells), zFlux = new Float64Array(cells);
  const w = new Float64Array(cells), slopeR = new Float64Array(cells), slopeW = new Float64Array(cells);
  for (let i = 0; i < cells; i++) z[i] = p.rho * u0 * (1 - p.brakeFraction * brakeWeight[i]);
  macro.set(density);
  function minmod(a, b) {
    return a*b <= 0 ? 0 : (a > 0 ? Math.min(a,b) : Math.max(a,b));
  }
  function flux(r, y) {
    for (let i = 0; i < cells; i++) w[i] = y[i] / r[i];
    for (let i = 0; i < cells; i++) {
      const l = i === 0 ? cells-1 : i-1, n = i+1 === cells ? 0 : i+1;
      slopeR[i] = .5 * minmod(r[i]-r[l], r[n]-r[i]);
      slopeW[i] = .5 * minmod(w[i]-w[l], w[n]-w[i]);
    }
    let maxSpeed = 0;
    for (let i = 0; i < cells; i++) {
      const n = i+1 === cells ? 0 : i+1;
      const rl = r[i]+slopeR[i], rr = r[n]-slopeR[n], wl = w[i]+slopeW[i], wr = w[n]-slopeW[n];
      const ul = wl-c*Math.log(rl/p.rho), ur = wr-c*Math.log(rr/p.rho);
      const speed = Math.max(Math.abs(ul),Math.abs(ur),Math.abs(ul-c),Math.abs(ur-c));
      maxSpeed = Math.max(maxSpeed,speed);
      massFlux[i] = .5 * (ul*rl + ur*rr - speed*(rr-rl));
      zFlux[i] = .5 * (ul*rl*wl + ur*rr*wr - speed*(rr*wr-rl*wl));
    }
    return maxSpeed;
  }
  function relax(r, y, dt) {
    const factor = -Math.expm1(-dt / p.tau);
    for (let i = 0; i < cells; i++) {
      const target = r[i] * (equilibrium(r[i],p) + c*Math.log(r[i]/p.rho));
      y[i] += factor * (target - y[i]);
    }
  }
  function advance(to, from) {
    let time = from;
    while (time < to) {
      const speed = flux(density,z);
      const dt = Math.min(to-time, .35*dx/speed);
      if (!(dt > 0 && time+dt > time)) throw new Error("The ARZ solver could not advance at this resolution.");
      const s = dt/dx;
      for (let i = 0; i < cells; i++) {
        const l = i === 0 ? cells-1 : i-1;
        rho1[i] = density[i] - s*(massFlux[i]-massFlux[l]);
        z1[i] = z[i] - s*(zFlux[i]-zFlux[l]);
      }
      flux(rho1,z1);
      for (let i = 0; i < cells; i++) {
        const l = i === 0 ? cells-1 : i-1;
        density[i] = .5*(density[i]+rho1[i]-s*(massFlux[i]-massFlux[l]));
        z[i] = .5*(z[i]+z1[i]-s*(zFlux[i]-zFlux[l]));
        if (!(density[i] > 0 && Number.isFinite(z[i]))) throw new Error("The ARZ solver lost a finite positive state.");
      }
      relax(density,z,dt);
      time += dt;
    }
  }
  const uniform = !selected.size || !p.brakeFraction || selected.size === p.N;
  for (let t = 1; t < frames.length; t++) {
    if (!uniform) advance(frames[t].t, frames[t-1].t);
    macro.set(density,t*cells);
  }
  let low = p.rho, high = p.rho;
  for (let i = 0; i < macro.length; i++) {
    low = Math.min(low,micro[i],macro[i]); high = Math.max(high,micro[i],macro[i]);
  }
  // Roundoff in a spatially constant solution must not fill the entire color scale.
  if (high-low < 1e-6*p.rho) { low = p.rho; high = p.rho; }
  return {cells,dx,micro,macro,low,high};
}
if (typeof module !== "undefined" && module.exports) module.exports = buildDensityFields;
