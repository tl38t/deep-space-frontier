import {Engine as E,Data as D,Core,sandbox} from './economy_runtime.mjs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
sandbox.Math=Object.assign(Object.create(Math),{random:Core.makeRng(7)});
const s=E.State.defaultState(1760000000000,D);
const T=E.Tower;
const run=(c,team,l=10,kit='dc',f=30,h=l,seed=206100+f)=>T.run(s,c,f,null,'formation',l,h,team,seed,'standard',kit);
for(const c of [2,3]){
  const team=[0,0,0];
  const snapshot=JSON.stringify(s);
  for(let f=1;f<=30;f++){
    assert.ok(run(c,team,10,'dc',f).win,'failed '+c+' / '+f);
  }
  assert.throws(()=>T.stage(c,31));
  for(const kit of ['bare','precursor',['bare','dc','dc'],['dc','bare','dc'],['dc','dc','bare']]){
    assert.equal(run(c,team,10,kit).win,false);
  }
  assert.equal(run(c,team,9,'dc',30,10).win,false);
  assert.equal(run(c,team,10,'dc',30,9).win,false);
  assert.equal(run(c,[0,0]).win,false);
  assert.equal(run(c,[0]).win,false);
  assert.equal(JSON.stringify(s),snapshot);
  console.log(c,run(c,team));
}
