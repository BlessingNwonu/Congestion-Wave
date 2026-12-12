"use strict";
const $ = id => document.getElementById(id);
let run, fits, frameIndex = 0, playing = false, previousTime = 0, animation;
let unit = "km", worker = null, selectedCars = new Set();
const unitsPerMetre = () => unit === "km" ? .001 : 1;
const number = x => Number(x.toPrecision(5)).toString();
let revision = 0, recalcTimer, activeKey = "";
let lastSpectrum = null, comparison = null, selectedTime = 0;
let densityImages = null, probeCell = null, historyCache = null;
const distance = metres => number(metres * unitsPerMetre());
const palette = ["#e7895a","#edac7c","#e0caa2","#ccd7b6","#8cccc0","#55baa4","#27998e"];
function color(u) {
  const d = u / run.u0 - 1;
  const level = d < -.08 ? 0 : d < -.012 ? 1 : d < -.002 ? 2 : d < .002 ? 3 : d < .012 ? 4 : d < .08 ? 5 : 6;
  return palette[level];
}
function surface(id) {
  const canvas = $(id), W = canvas.clientWidth, H = canvas.clientHeight;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(W * ratio) || canvas.height !== Math.round(H * ratio)) {
    canvas.width = Math.round(W * ratio); canvas.height = Math.round(H * ratio);
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, W, H);
  return {ctx, W, H};
}
function stroke(c, x, y, xx, yy, ink, width = 1) {
  c.beginPath(); c.strokeStyle = ink; c.lineWidth = width; c.moveTo(x, y); c.lineTo(xx, yy); c.stroke();
}
function dot(c, x, y, r, fill, outline) {
  c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.fillStyle = fill; c.fill();
  if (outline) {c.strokeStyle = outline; c.lineWidth = 2; c.stroke();}
}
function label(c, str, x, y, align = "left", ink = "#536858", font = "11px system-ui") {
  c.font = font; c.textAlign = align; c.fillStyle = ink; c.fillText(str, x, y);
}
function ring() {
  const {ctx: c, W, H} = surface("ring"), f = run.frames[frameIndex];
  const x = W / 2, y = H / 2, r = Math.min(W / 2 - 21, H / 2 - 20);
  for (const offset of [-9, 9]) {
    c.strokeStyle = "#4b6557"; c.lineWidth = 1;
    c.beginPath(); c.arc(x, y, r + offset, 0, 2 * Math.PI); c.stroke();
  }
  for (let i = 0; i < 60; i++) {
    const a = i * Math.PI / 30;
    stroke(c, x + (r - 13) * Math.cos(a), y + (r - 13) * Math.sin(a),
      x + (r - (i % 5 === 0 ? 18 : 15)) * Math.cos(a), y + (r - (i % 5 === 0 ? 18 : 15)) * Math.sin(a), "#516e60");
  }
  function drawCar(j, selected) {
    const a = 2 * Math.PI * f.x[j] / run.p.L - Math.PI / 2;
    dot(c, x + r * Math.cos(a), y + r * Math.sin(a), selected ? 4.7 : Math.max(1, Math.min(4.2, 200 / run.p.N)),
      color(f.u[j]), selected ? "#ffffff" : undefined);
  }
  for (let j = 0; j < run.p.N; j++) if (!selectedCars.has(j)) drawCar(j, false);
  for (const j of selectedCars) drawCar(j, true);
  label(c, f.t + " s", x, y + 4, "center", "#f5f2d9", "36px Georgia");
  label(c, "SIMULATION TIME", x, y + 24, "center", "#bed1c3", "10px ui-monospace, monospace");
}

function pickCar(event) {
  if (!run) return;
  const canvas = $("ring"), box = canvas.getBoundingClientRect();
  const x = event.clientX - box.left - box.width / 2, y = event.clientY - box.top - box.height / 2;
  const radius = Math.min(box.width / 2 - 21, box.height / 2 - 20);
  let bestDistance = 14, chosen = null;
  run.frames[frameIndex].x.forEach((position, j) => {
    const angle = 2 * Math.PI * position / run.p.L - Math.PI / 2;
    const d = Math.hypot(x - radius * Math.cos(angle), y - radius * Math.sin(angle));
    if (d < bestDistance) {chosen = j; bestDistance = d;}
  });
  if (chosen === null) return;
  const ids = new Set($("brakedCars").value.split(",").map(v => v.trim()).filter(Boolean).map(Number));
  if (ids.has(chosen)) ids.delete(chosen); else ids.add(chosen);
  $("brakedCars").value = Array.from(ids).sort((a,b) => a-b).join(", ");
  refreshSettings($("brakedCars"));
}
function plotWindow(W,H) {
  const {p,frames} = run, t = frames[frameIndex].t;
  const duration = $("timeWindow").value === "120" ? Math.min(120,p.endTime) : p.endTime;
  const tMin = Math.max(0,t-duration), tMax = tMin+duration;
  const left = W<270 ? 42 : 62, right = W-(W<270 ? 12 : 19), top = 12, bottom = H-40;
  const X = x => left + (right - left) * x / p.L;
  const Y = time => bottom - (bottom - top) * (time - tMin) / (tMax - tMin);
  return {left,right,top,bottom,t,tMin,tMax,X,Y};
}
function spaceTimeAxes(c,W,H,view,grid) {
  const {left,right,top,bottom,tMin,tMax,X,Y} = view;
  const ticks=W<270 ? 2 : 4;
  for (let i = 0; i <= ticks; i++) {
    const pos=i*run.p.L/ticks, x=X(pos), time=tMin+i*(tMax-tMin)/ticks;
    if (grid) {stroke(c,x,top,x,bottom,"#dde2d6"); stroke(c,left,Y(time),right,Y(time),"#dde2d6");}
    label(c,distance(pos),x,bottom+15,"center");
    label(c,number(time),left-6,Y(time)+3,"right");
  }
  c.save(); c.translate(W<270 ? 9 : 14,(top+bottom)/2); c.rotate(-Math.PI/2);
  label(c,"Time (s)",0,0,"center"); c.restore();
  label(c,"Road position ("+unit+")",(left+right)/2,H-5,"center");
}
function historyPlot() {
  const {ctx:c,W,H}=surface("history"), {p,frames}=run, view=plotWindow(W,H);
  const {left,right,top,bottom,t,tMin,tMax,X,Y}=view;
  $("historyWindow").textContent = tMin + "–" + tMax + " s";
  if (historyCache && historyCache.run===run && historyCache.tMin===tMin && historyCache.tMax===tMax &&
      historyCache.unit===unit && historyCache.W===$("history").width && historyCache.H===$("history").height) {
    c.drawImage(historyCache.image,0,0,W,H); stroke(c,left,Y(t),right,Y(t),"#8b432c",1.3); return;
  }
  spaceTimeAxes(c,W,H,view,true);
  const first = Math.round(tMin / p.sampleEvery);
  const last = Math.min(frames.length-1, Math.round(tMax / p.sampleEvery));
  const every = Math.max(1, Math.round(p.N / 65));
  const shown = [];
  for (let j = 0; j < p.N; j += every) if (!selectedCars.has(j)) shown.push(j);
  for (const j of selectedCars) shown.push(j);
  c.save(); c.beginPath(); c.rect(left, top, right - left, bottom - top); c.clip();
  for (let i = first + 1; i <= last; i++) {
    const before = frames[i - 1], after = frames[i], y1 = Y(before.t), y2 = Y(after.t);
    for (const j of shown) {
      const x1 = ((before.x[j] % p.L) + p.L) % p.L;
      const x2 = x1 + after.x[j] - before.x[j];
      const ink = selectedCars.has(j) ? "#193c35" : color(after.u[j]), w = selectedCars.has(j) ? 1.7 : 1.05;
      const turns = Math.floor(x2 / p.L);
      for (let turn = Math.min(0, turns); turn <= Math.max(0, turns); turn++) {
        stroke(c, X(x1 - turn * p.L), y1, X(x2 - turn * p.L), y2, ink, w);
      }
    }
  }
  c.restore();
  if (tMin===0 && frames.length>1) {
    const canvas=$("history"), image=document.createElement("canvas");
    image.width=canvas.width; image.height=canvas.height; image.getContext("2d").drawImage(canvas,0,0);
    historyCache={run,tMin,tMax,unit,W:canvas.width,H:canvas.height,image};
  }
  stroke(c,left,Y(t),right,Y(t),"#8b432c",1.3);
}
const densityColors = [[247,249,226],[144,210,177],[54,157,151],[31,97,131],[34,39,85]];
const colorTable = Array.from({length:256},(_,i) => {
  const x=i*(densityColors.length-1)/255, k=Math.min(Math.floor(x),densityColors.length-2);
  return densityColors[k].map((v,j)=>Math.round(v+(x-k)*(densityColors[k+1][j]-v)));
});
function densityImage(data,fields) {
  const canvas=document.createElement("canvas");
  canvas.width=fields.cells; canvas.height=run.frames.length;
  const ctx=canvas.getContext("2d"), image=ctx.createImageData(canvas.width,canvas.height);
  for (let t=0; t<canvas.height; t++) {
    for (let i=0; i<fields.cells; i++) {
      const rho=data[t*fields.cells+i];
      const idx=fields.high===fields.low ? 128 : Math.max(0,Math.min(255,Math.round(255*(rho-fields.low)/(fields.high-fields.low))));
      const color=colorTable[idx], pixel=4*((canvas.height-1-t)*fields.cells+i);
      image.data[pixel]=color[0]; image.data[pixel+1]=color[1]; image.data[pixel+2]=color[2]; image.data[pixel+3]=255;
    }
  }
  ctx.putImageData(image,0,0);
  return canvas;
}
const densityText = rho => number(rho / unitsPerMetre());
function drawDensities() {
  const fields=run.densities;
  for (const [id,key] of [["microDensity","micro"],["macroDensity","macro"]]) {
    const {ctx:c,W,H}=surface(id), view=plotWindow(W,H);
    const {left,right,top,bottom,t,tMin,tMax,X,Y}=view;
    if (densityImages) {
      const img=densityImages[key], step=run.p.sampleEvery;
      c.imageSmoothingEnabled=false;
      c.drawImage(img,0,img.height-.5-tMax/step,img.width,(tMax-tMin)/step,left,top,right-left,bottom-top);
      // A two-tone cursor stays legible against the full density scale.
      stroke(c,left,Y(t),right,Y(t),"#fff",2.5); stroke(c,left,Y(t),right,Y(t),"#843d28",1);
      if (probeCell!==null) dot(c,X((probeCell+.5)*fields.dx),Y(t),3,"#fff","#843d28");
    }
    spaceTimeAxes(c,W,H,view,false);
  }
  $("densityUnits").textContent=fields ? "Density (veh/"+unit+")" : "";
  $("densityLow").textContent=fields ? densityText(fields.low) : "";
  $("densityHigh").textContent=fields && fields.low!==fields.high ? densityText(fields.high) : "";
  $("densityRamp").style.background=!fields ? "none" : fields.low===fields.high ? "rgb("+colorTable[128]+")" :
    "linear-gradient(90deg,"+densityColors.map(rgb=>"rgb("+rgb+")").join(",")+")";
  if (!fields) $("densityProbe").textContent=run.densityError || "Computing density fields…";
  else if (probeCell===null) $("densityProbe").textContent="Tap either map to compare both densities at the same position and time.";
  else {
    const sample=frameIndex*fields.cells+probeCell;
    $("densityProbe").textContent="x = "+distance((probeCell+.5)*fields.dx)+" "+unit+" · t = "+run.frames[frameIndex].t+
      " s · Microscopic "+densityText(fields.micro[sample])+" veh/"+unit+" · ARZ "+densityText(fields.macro[sample])+" veh/"+unit;
  }
}
function selectDensityPoint(e) {
  if (!run?.densities) return;
  const box=e.currentTarget.getBoundingClientRect(), view=plotWindow(box.width,box.height);
  const x=e.clientX-box.left, y=e.clientY-box.top;
  if (x<view.left || x>view.right || y<view.top || y>view.bottom) return;
  const cells=run.densities.cells;
  probeCell=Math.min(cells-1,Math.floor(cells*(x-view.left)/(view.right-view.left)));
  const t=view.tMin+(view.bottom-y)*(view.tMax-view.tMin)/(view.bottom-view.top);
  stop(); frameIndex=Math.round(t/run.p.sampleEvery); renderTime();
}
function graph() {
  if (!run) return;
  const {ctx: c, W, H} = surface("dispersion"), left = 58, right = W - 20, top = 22, bottom = H - 37;
  const visible = r => $("allModes").checked ? r.modes : r.modes.slice(0, Math.max(10, r.fastest.m * 3));
  const current = visible(run), prior = comparison ? visible(comparison) : [];
  const physical = $("modeAxis").value === "k";
  const axis = q => physical ? q.k / unitsPerMetre() : q.m;
  const xmax = Math.max(axis(current.at(-1)), prior.length ? axis(prior.at(-1)) : 0);
  const vals = [0, ...current.map(q => q.sigma), ...prior.map(q => q.sigma), ...fits.slice(0, current.length).filter(Boolean).map(f => f.slope)];
  const low = Math.min(...vals), high = Math.max(...vals), pad = Math.max(.001, (high - low) * .09);
  const ymin = low - pad, ymax = high + pad;
  const X = x => left + (right - left) * x / xmax;
  const Y = val => bottom - (bottom - top) * (val - ymin) / (ymax - ymin);
  label(c, "Growth rate (1/s)", left, 12);
  const raw = (ymax - ymin) / 4, pow = 10 ** Math.floor(Math.log10(raw));
  const interval = (raw / pow < 1.5 ? 1 : raw / pow < 3 ? 2 : raw / pow < 7 ? 5 : 10) * pow;
  for (let y = Math.ceil(ymin / interval) * interval; y <= ymax; y += interval) {
    stroke(c, left, Y(y), right, Y(y), Math.abs(y) < 1e-10 ? "#919f92" : "#dce2d7");
    label(c, y.toFixed(3), left - 6, Y(y) + 4, "right");
  }
  const ticks = W > 630 ? 8 : 4, step = physical ? xmax / ticks : Math.max(1, Math.ceil(xmax / ticks));
  for (let i = 0; i * step <= xmax * (1 + 1e-12); i++) {
    label(c, String(Number((i * step).toPrecision(3))), X(i * step), bottom + 16, "center");
  }
  function curve(modes, ink, dashed) {
    if (!modes.length) return;
    c.beginPath(); c.strokeStyle = ink; c.lineWidth = dashed ? 1.6 : 2;
    c.setLineDash(dashed ? [5, 4] : []);
    modes.forEach((q,i) => {
      if (i === 0) c.moveTo(X(axis(q)), Y(q.sigma));
      else c.lineTo(X(axis(q)), Y(q.sigma));
    });
    c.stroke(); c.setLineDash([]);
    if (!dashed || modes.length === 1) for (const q of modes) dot(c, X(axis(q)), Y(q.sigma), 2.3, ink);
  }
  curve(prior, "#7d8378", true);
  curve(current, "#177d72", false);
  for (const q of current) if (fits[q.m-1]) dot(c, X(axis(q)), Y(fits[q.m-1].slope), 3.2, "#fdfcf6", "#ad5134");
  label(c, physical ? "Wavenumber (rad/" + unit + ")" : "Mode number, m", (left + right) / 2, H - 4, "center");
}
function renderTime() {
  $("time").value = run.frames[frameIndex].t;
  $("clock").textContent = run.frames[frameIndex].t + " s";
  if (run.frames.length > 1) selectedTime = run.frames[frameIndex].t;
  ring(); historyPlot(); drawDensities();
}
function updateFits() {
  if (!run || run.frames.length < 2) return;
  const [start, end] = $("fit").value.split(",").map(Number);
  fits = WaveModel.fitRates(run, start, end);
  const {m, sigma} = run.fastest, fit = fits[m - 1];
  const info = fit ? "fitted " + fit.slope.toFixed(5) + " 1/s (R² " + (fit.r2?.toFixed(4) ?? "undefined") + ")." : "amplitude too small to fit.";
  const overlap = run.onset !== null && end >= run.frames[run.onset].t;
  $("rateNote").textContent = "Mode " + m + " · predicted " + sigma.toFixed(5) + " 1/s, " + info +
    (overlap ? " This window includes samples at or after onset." : "");
  const initial = run.frames[0].amplitudes;
  const seeded = run.modes.filter(q => q.sigma > 0 && initial[q.m - 1] > 1e-10)
    .reduce((best, q) => !best || q.sigma > best.sigma ? q : best, null);
  if (sigma > 0 && seeded?.m !== m) {
    $("rateNote").textContent += seeded ? " The fastest growing mode seeded by this brake pattern is m = " +
      seeded.m + "." : " This initial condition has no growing speed mode above the amplitude floor.";
  }
  graph();
}
function stop() {
  cancelAnimationFrame(animation); playing = false;
  $("play").textContent = "Play"; $("play").setAttribute("aria-label", "Play from selected time");
}
function start() {
  if (frameIndex === run.frames.length - 1) frameIndex = 0;
  previousTime = performance.now(); playing = true; $("play").textContent = "Pause"; $("play").setAttribute("aria-label", "Pause playback");
  function tick(now) {
    const steps = Math.floor((now - previousTime) / 80);
    if (steps > 0) {
      frameIndex = Math.min(run.frames.length - 1, frameIndex + steps);
      previousTime += steps * 80; renderTime();
    }
    if (frameIndex === run.frames.length - 1) stop();
    else animation = requestAnimationFrame(tick);
  }
  renderTime(); animation = requestAnimationFrame(tick);
}
function renderUnits() {
  if (!run) return;
  const {p,u0} = run, gap = p.L / p.N, fast = run.fastest;
  $("gap").textContent = number(gap) + " m" + (unit === "km" ? " · " + distance(gap) + " km" : "");
  const speed = u => number(u) + " m/s" + (unit === "km" ? " · " + distance(u) + " km/s" : "");
  $("free").textContent = speed(u0);
  $("slowed").textContent = selectedCars.size ? speed((1 - p.brakeFraction) * u0) : "No cars selected";
  $("mass").textContent = number(p.mass) + " veh/particle";
  $("ringScale").textContent = p.N + (p.massMode === "physical" ? " cars · " : " particles · ") + distance(p.L) + " " + unit;
  $("predictionNote").textContent = fast.sigma > 0 ? "Wavelength " + distance(p.L / fast.m) + " " + unit : "All nonzero modes decay";
  $("brakeHint").textContent = "Tap cars on the ring or enter IDs 0–" + (p.N-1) + ". " + selectedCars.size + " selected.";
  const prev = comparison?.p;
  $("comparison").textContent = prev ? "Dashed line · Previous prediction for N = " + prev.N + ", L = " +
    distance(prev.L) + " " + unit + ", ρ̄ = " + number(prev.rho / unitsPerMetre()) + " veh/" + unit : "";
  graph(); renderTime();
}
function setStatus(message, error = false) {
  $("status").textContent = message;
  $("status").className = error ? "error" : "";
}
function setPlaybackAvailable(available) {
  for (const id of ["brake","play","time","fit","export"]) $(id).disabled = !available;
  $("jump").disabled = !available || run.onset === null;
}
function cancelCalculation() {
  ++revision;
  clearTimeout(recalcTimer);
  if (worker) {worker.onmessage = null; worker.onerror = null; worker.terminate(); worker = null;}
  $("cancel").hidden = true;
}
function clearRun(message) {
  run = null; activeKey = ""; selectedCars.clear();
  historyCache=null; densityImages=null; probeCell=null;
  setPlaybackAvailable(false);
  for (const id of ["prediction","observed","bands","gap","free","slowed","mass","clock"]) $(id).textContent = "—";
  for (const id of ["predictionNote","observedNote","bandsNote","rateNote","ringScale","historyWindow","comparison"]) $(id).textContent = "";
  $("brakeHint").textContent = "Enter valid settings to select cars on the ring.";
  $("time").value = 0;
  for (const id of ["ring","history","dispersion","microDensity","macroDensity"]) surface(id);
  for (const id of ["densityUnits","densityLow","densityHigh","densityProbe"]) $(id).textContent="";
  $("densityRamp").style.background="none";
  setStatus(message, true);
}
const fieldNumber = value => Number(value.toPrecision(15)).toString();
function linkFields(changed, committed = false) {
  const physical = $("massMode").value === "physical", n = Number($("particles").value);
  $("countLabel").textContent = physical ? "Number of cars" : "Number of particles";
  $("lengthLabel").textContent = "Ring length (" + unit + ")";
  $("densityLabel").textContent = "Mean density (veh/" + unit + ")";
  $("holdControl").hidden = !physical;
  $("relation").textContent = physical ? "Mean density = car count ÷ ring length. Each car represents one vehicle." :
    "Choose the mean density. At fixed ring length, changing particle count changes the mass each particle represents.";
  $("densityFeedback").textContent = "";
  if (!physical) return;
  const length = $("length"), density = $("density");
  if (changed === density) {
    const requested = Number(density.value);
    if ($("densityHold").value === "count") {
      length.value = Number.isSafeInteger(n) && n >= 2 && requested > 0 ? fieldNumber(n / requested) : "";
    } else if (requested > 0 && Number(length.value) > 0) {
      const count = Math.max(2, Math.round(requested * Number(length.value)));
      if (!Number.isSafeInteger(count)) throw new Error("The requested car count is too large.");
      $("particles").value = String(count);
      const realized = count / Number(length.value);
      if (Math.abs(realized - requested) > 1e-12 * realized) {
        $("densityFeedback").textContent = count + " whole cars give " + fieldNumber(realized) + " veh/" + unit +
          " on this ring (requested " + fieldNumber(requested) + ").";
      }
      if (committed) density.value = fieldNumber(realized);
    } else {
      throw new Error("Enter a positive ring length and mean density.");
    }
  } else {
    density.value = Number.isInteger(n) && n >= 2 && Number(length.value) > 0 ? fieldNumber(n / Number(length.value)) : "";
  }
}
function switchUnit() {
  const newUnit = $("unit").value;
  if (unit === newUnit) return;
  const factor = newUnit === "km" ? .001 : 1;
  const length = $("length"), density = $("density");
  if (length.value) length.value = fieldNumber(Number(length.value) * factor / unitsPerMetre());
  if (density.value) density.value = fieldNumber(Number(density.value) * unitsPerMetre() / factor);
  unit = newUnit;
  linkFields(); renderUnits();
}
function previewExperiment(settings) {
  const {p, u0, state} = WaveModel.initialState(settings), modes = WaveModel.spectrum(p);
  const fastest = modes.reduce((a,b) => a.sigma >= b.sigma ? a : b);
  if (lastSpectrum) {
    const prev = lastSpectrum.p;
    if (p.N !== prev.N || p.L !== prev.L || p.rho !== prev.rho) comparison = lastSpectrum;
    else if (p.brakeFraction !== prev.brakeFraction || String(p.brakedCars) !== String(prev.brakedCars)) comparison = null;
  }
  run = {p,u0,modes,fastest,onset:null,frames:[{t:0,x:state.subarray(0,p.N),u:state.subarray(p.N)}]};
  historyCache=null; densityImages=null; probeCell=null;
  selectedCars = new Set(p.brakedCars); frameIndex = 0; fits = modes.map(() => null);
  $("prediction").textContent = fastest.sigma > 0 ? "m = " + fastest.m : "None";
  for (const id of ["observed","bands"]) $(id).textContent = "…";
  for (const id of ["observedNote","bandsNote","rateNote"]) $(id).textContent = "";
  $("brake").textContent = "Run from 0 s";
  setPlaybackAvailable(false); renderUnits();
  setStatus("Updating trajectories and measured growth rates…");
}
function finishExperiment(result) {
  run = result;
  if (run.densities) densityImages={micro:densityImage(run.densities.micro,run.densities),macro:densityImage(run.densities.macro,run.densities)};
  lastSpectrum = {p:run.p, modes:run.modes, fastest:run.fastest};
  frameIndex = Math.min(run.frames.length - 1, Math.round(selectedTime / run.p.sampleEvery));
  const f = run.onset !== null ? run.frames[run.onset] : null;
  $("observed").textContent = f ? "m = " + f.dominant : "—";
  $("observedNote").textContent = f ? "Speed spectrum at " + f.t + " s" : "Onset threshold unreached";
  $("bands").textContent = f ? f.bands : "—";
  $("bandsNote").textContent = f ? "At the same " + f.t + " s sample" : "No onset in " + run.p.endTime + " s";
  $("time").max = run.p.endTime; $("time").step = run.p.sampleEvery;
  setPlaybackAvailable(true); updateFits(); renderUnits(); setStatus("");
}
function computeExperiment(model,settings) {
  const result=model.simulate(settings);
  try {result.densities=buildDensityFields(result,model.equilibrium);}
  catch (err) {result.densityError=err.message;}
  return result;
}
function simulateSettings(settings, version) {
  if (version !== revision) return;
  const success = result => {
    if (version !== revision) return;
    cancelCalculation(); finishExperiment(result);
  };
  const fail = message => {
    if (version !== revision) return;
    cancelCalculation(); clearRun(message);
  };
  function fallback(message) {
    if (version!==revision) return;
    if (settings.N>192 || settings.L/settings.N<5) {fail(message);return;}
    try {success(computeExperiment(WaveModel,settings));} catch (err) {fail(err.message);}
  }
  if (typeof Worker === "undefined") {fallback("This run needs a browser with background worker support."); return;}
  let url;
  try {
    const source = [createWaveModel,buildDensityFields,computeExperiment].map(f=>f.toString()).join("\n")+
      "\nself.onmessage = e => {try {const r = computeExperiment(createWaveModel(),e.data);" +
      "const buffers = r.frames.flatMap(f => [f.x.buffer, f.u.buffer, ...(f.amplitudes.buffer ? [f.amplitudes.buffer] : [])]);" +
      "if(r.densities) buffers.push(r.densities.micro.buffer,r.densities.macro.buffer);" +
      "self.postMessage({run:r}, buffers);} catch (err) {self.postMessage({error:err.message});}}";
    url = URL.createObjectURL(new Blob([source], {type:"text/javascript"}));
    worker = new Worker(url);
    worker.onmessage = e => e.data.error ? fail(e.data.error) : success(e.data.run);
    worker.onerror = e => fallback(e.message || "The simulation could not finish.");
    worker.postMessage(settings); $("cancel").hidden = false;
  } catch (err) {fallback(err.message);}
  finally {if (url) URL.revokeObjectURL(url);}
}
function refreshSettings(changed, immediate = false, committed = false) {
  try {
    linkFields(changed, committed);
    const N = Number($("particles").value), L = Number($("length").value) / unitsPerMetre();
    const massMode = $("massMode").value;
    const rho = massMode === "physical" ? N/L : Number($("density").value) * unitsPerMetre();
    const ids = $("brakedCars").value.trim();
    if (ids && !/^\d+(?:\s*,\s*\d+)*\s*,?$/.test(ids)) throw new Error("Separate whole car IDs with commas.");
    let brakedCars = ids.split(",").map(s => s.trim()).filter(Boolean).map(Number);
    const countEdited = changed === $("particles") || (changed === $("density") && massMode === "physical" && $("densityHold").value === "length");
    if (countEdited && N >= 2 && Number.isSafeInteger(N) && brakedCars.some(id => id >= N)) {
      const removed = brakedCars.filter(id => id >= N);
      brakedCars = brakedCars.filter(id => id < N);
      if (committed) {
        $("brakedCars").value = brakedCars.join(", ");
        $("densityFeedback").textContent += " Removed brake IDs outside the new car count: " + removed.join(", ") + ".";
      }
    }
    if ($("reduction").value === "") throw new Error("Enter a speed reduction between 0% and 100%.");
    const settings = {N,L,rho,massMode,brakedCars,brakeFraction:Number($("reduction").value)/100};
    const key = JSON.stringify(settings);
    if (activeKey === key) return;
    stop(); cancelCalculation(); previewExperiment(settings); activeKey = key;
    const version = revision;
    if (immediate) simulateSettings(settings,version);
    else recalcTimer = setTimeout(() => simulateSettings(settings,version),160);
  } catch (err) {
    stop(); cancelCalculation(); clearRun(err.message);
  }
}
function csv() {
  const [fitStart, fitEnd] = $("fit").value.split(",");
  const params = Object.keys(run.p);
  const columns = ["time_s","mode","k_rad_per_m","predicted_per_s","amplitude_m_per_s","fit_start_s","fit_end_s",
    "fitted_per_s","r_squared","speed_std_m_per_s","dominant_mode","slow_regions","onset_sample",...params];
  const config = params.map(key => key === "brakedCars" ? run.p.brakedCars.join(" ") : run.p[key]).join(",");
  const chunks = [columns.join(",") + "\n"];
  run.frames.forEach((f, i) => {
    const rows = run.modes.map(({m,k,sigma}, j) => [f.t,m,k,sigma,f.amplitudes[j],fitStart,fitEnd,
      fits[j]?.slope,fits[j]?.r2,f.rms,f.dominant,f.bands,i === run.onset ? 1 : 0,config].join(","));
    chunks.push(new Blob([rows.join("\n") + "\n"]));
  });
  const url = URL.createObjectURL(new Blob(chunks, {type:"text/csv;charset=utf-8"}));
  const a = document.createElement("a"); a.href = url; a.download = "ring-N" + run.p.N + "-rho" + run.p.rho + ".csv";
  a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000);
}
$("brake").onclick = () => {stop(); frameIndex = 0; start();};
$("play").onclick = () => playing ? stop() : start();
$("time").oninput = () => {stop(); frameIndex = Math.round(Number($("time").value) / run.p.sampleEvery); renderTime();};
$("jump").onclick = () => {if (run.onset !== null) {stop(); frameIndex = run.onset; renderTime();}};
$("setup").onsubmit = e => {e.preventDefault(); refreshSettings(document.activeElement, false, true);};
function editSettings(e) {
  if (e.target === $("unit")) switchUnit();
  else refreshSettings(e.target, false, e.type === "change");
}
$("setup").oninput = editSettings;
$("setup").onchange = editSettings;
$("cancel").onclick = () => {
  cancelCalculation(); clearRun("Calculation cancelled. Edit a value or press Enter in a field to recalculate.");
};
$("modeAxis").onchange = graph; $("ring").onclick = pickCar;
$("timeWindow").onchange=()=>{if(run) renderTime();};
$("microDensity").onclick=selectDensityPoint; $("macroDensity").onclick=selectDensityPoint;
$("fit").onchange = updateFits; $("allModes").onchange = graph; $("export").onclick = csv;
window.addEventListener("resize", () => {if (run) {renderTime(); graph();}});
refreshSettings(null, true);
