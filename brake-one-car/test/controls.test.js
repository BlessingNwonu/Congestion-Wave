const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

test("edits update the displayed physical state and drive the next simulation", () => {
  const root = path.join(__dirname, "..");
  const html = fs.readFileSync(path.join(root,"index.html"), "utf8");
  const draw = new Proxy({}, {get: (_,key) => key==="createImageData" ?
    (w,h)=>({data:new Uint8ClampedArray(4*w*h)}) : () => {}});
  const elements = {};
  for (const [, id] of html.matchAll(/\bid="([^"]+)"/g)) {
    elements[id] = {clientWidth:500, clientHeight:250, style:{}, getContext:() => draw, setAttribute() {}};
  }
  for (const [tag] of html.matchAll(/<input\b[^>]+>/g)) {
    const id = tag.match(/id="([^"]+)"/)[1];
    elements[id].value = tag.match(/value="([^"]*)"/)?.[1] ?? "";
  }
  for (const [, id, options] of html.matchAll(/<select id="([^"]+)">([\s\S]*?)<\/select>/g)) {
    const tags = [...options.matchAll(/<option\b([^>]*)>/g)].map(m => m[1]);
    elements[id].value = (tags.find(t => t.includes("selected")) ?? tags[0]).match(/value="([^"]+)"/)[1];
  }
  const timers = new Map();
  let next = 0;
  const context = vm.createContext({
    document:{getElementById:id => elements[id],createElement:()=>({getContext:()=>draw})}, window:{addEventListener() {}, devicePixelRatio:1},
    WaveModel:require("../model"), buildDensityFields:require("../density"),
    cancelAnimationFrame() {}, setTimeout(fn) {timers.set(++next,fn);return next;}, clearTimeout(i) {timers.delete(i);}
  });
  vm.runInContext(fs.readFileSync(path.join(root,"app.js"),"utf8"), context);
  function input(id,value) {
    const target = elements[id];
    target.value = value;
    elements.setup.oninput({target});
  }
  function flush() {
    for (const fn of [...timers.values()]) fn();
  }
  const read = expression => vm.runInContext(expression, context);
  function commit(id) {elements.setup.onchange({target:elements[id],type:"change"});}
  assert.equal(elements.density.value,"54");
  assert.equal(elements.historyWindow.textContent,"0–720 s");
  assert.equal(elements.densityUnits.textContent,"Density (veh/km)");
  elements.microDensity.getBoundingClientRect=()=>({left:0,top:0,width:500,height:250});
  elements.microDensity.onclick({currentTarget:elements.microDensity,clientX:270,clientY:111});
  assert.equal(elements.clock.textContent,"360 s"); assert.match(elements.densityProbe.textContent,/Microscopic .*ARZ/);
  elements.timeWindow.value="120"; elements.timeWindow.onchange(); assert.equal(elements.historyWindow.textContent,"240–360 s");
  elements.time.value = "60"; elements.time.oninput();
  const originalX = read("run.frames[frameIndex].x[0]"), originalSlope = read("fits[2].slope");
  assert.ok(originalSlope > 0);
  input("particles","60");
  assert.equal(elements.density.value,"30");
  assert.match(elements.gap.textContent,/33.333 m/);
  assert.equal(elements.export.disabled,true);
  flush();
  assert.equal(elements.prediction.textContent,"None");
  assert.equal(elements.export.disabled,false);
  assert.equal(elements.clock.textContent,"60 s");
  assert.ok(read("run.frames[frameIndex].x[0]") > originalX);
  assert.ok(read("fits[2].slope") < 0);
  assert.match(elements.comparison.textContent,/N = 108/);
  input("density","54.2");
  assert.equal(elements.particles.value,"108"); assert.equal(elements.length.value,"2");
  commit("density"); flush();
  assert.equal(elements.density.value,"54"); assert.match(elements.densityFeedback.textContent,/108 whole cars give 54/);
  assert.equal(read("run.frames[frameIndex].x[0]"),originalX);
  assert.equal(read("fits[2].slope"),originalSlope);
  input("particles","60"); flush(); input("densityHold","count");
  input("density","40");
  assert.equal(elements.length.value,"1.5");
  flush();
  assert.equal(read("run.modes[0].k"),2*Math.PI/1500);
  const beforeUnit = read("run");
  input("unit","m"); assert.equal(elements.length.value,"1500"); assert.equal(elements.density.value,"0.04");
  assert.equal(read("run"),beforeUnit); assert.equal(elements.clock.textContent,"60 s");
  input("massMode","fixedDensity"); input("particles","120");
  assert.equal(elements.density.value,"0.04"); assert.equal(elements.mass.textContent,"0.5 veh/particle");
  input("brakedCars","0,60"); input("reduction","10");
  assert.match(elements.brakeHint.textContent,/2 selected/);
  flush(); assert.ok(Math.abs(vm.runInContext("run.frames[0].u[60] / run.u0",context)-0.9)<1e-12);
  assert.ok(read("run.frames[0].amplitudes[0]") < 1e-12);
  const oldSigma = read("run.fastest.sigma");
  input("brakedCars","0"); flush();
  assert.equal(read("run.fastest.sigma"),oldSigma);
  assert.ok(read("run.frames[0].amplitudes[0]") > 1e-5);
  input("brakedCars","0,60"); input("particles","50");
  assert.equal(elements.brakedCars.value,"0,60"); commit("particles"); flush();
  assert.equal(elements.brakedCars.value,"0");
  input("massMode","physical");
  input("brakedCars",""); flush(); assert.equal(elements.slowed.textContent,"No cars selected");
  assert.equal(read("fits.every(f => f === null)"),true);
  input("length",""); assert.equal(elements.prediction.textContent,"—"); assert.equal(elements.export.disabled,true);
  input("length","2000"); flush(); assert.equal(elements.export.disabled,false);
});
