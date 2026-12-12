const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../model");
const fields = require("../density");

function experiment(extra) {
  return M.simulate({N:32,L:800,massMode:"physical",endTime:16,...extra});
}
test("uniform density in both maps, including a uniform speed reduction",() => {
  for (const brakedCars of [[],Array.from({length:32},(_,j)=>j)]) {
    const r=experiment({brakedCars,brakeFraction:.5}), d=fields(r,M.equilibrium,96);
    for (const field of [d.micro,d.macro]) for (const val of field) assert.ok(Math.abs(val-r.p.rho)<1e-8);
    assert.equal(d.low,d.high);
  }
});
test("micro reconstruction and ARZ conserve total mass through wraparound in both regimes",() => {
  for (const massMode of ["physical","fixedDensity"]) {
    const r=experiment({massMode,rho:.055,brakedCars:[31,0],brakeFraction:.13,endTime:80});
    const d=fields(r,M.equilibrium,120);
    for (const a of [d.micro,d.macro]) {
      for (let i=0;i<r.frames.length;i++) {
        const row=a.subarray(i*120,(i+1)*120);
        const mean=row.reduce((s,x)=>s+x,0)/120;
        assert.ok(Math.min(...row)>0 && Math.abs(mean-r.p.rho)<1e-8);
      }
      assert.ok(Math.max(...a.subarray(120))>1.02*r.p.rho);
    }
    assert.notDeepEqual(d.micro,d.macro);
  }
});
test("braking a different car translates both maps by the same road distance",() => {
  const a=fields(experiment({brakedCars:[0],brakeFraction:.3}),M.equilibrium,128);
  const b=fields(experiment({brakedCars:[31],brakeFraction:.3}),M.equilibrium,128);
  for (const key of ["micro","macro"]) for (let t=0;t<a[key].length/128;t++) for(let j=0;j<128;j++) {
    assert.ok(Math.abs(a[key][t*128+j]-b[key][t*128+(j+124)%128])<1e-7);
  }
  // Initially a localized brake builds density just upstream of the slowed headway.
  const first=fields(experiment({brakeFraction:.3,endTime:.02,sampleEvery:.02,dt:.01}),M.equilibrium,128);
  assert.ok(first.macro[128]>.04 && first.macro[128+4]<.04);
});
