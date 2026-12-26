import {Engine as E,Data as D,Core,sandbox} from './economy_runtime.mjs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
sandbox.Math=Object.assign(Object.create(Math),{random:Core.makeRng(7)});
const s=E.State.defaultState(1760000000000,D);
for(const cls of [2,3])for(let i=0;i<3;i++){
 const run=(gear,hull,f=20,seed=206100+f)=>E.Tower.run(s,cls,f,null,'formation',gear,hull,i,seed);
 const r=run(10,10);
 assert.ok(Math.abs(r.maxHp/run(10,0).maxHp-1.10)<1e-6);
 const firstLoss=Array.from({length:20},(_,j)=>j+1).find(f=>!run(10,10,f).win);
 const samples=[[10,0],[9,10],[10,10]].map(([gear,hull])=>{
   const fixed=run(gear,hull);
   let wins=0;
   for(let j=0;j<30;j++)if(run(gear,hull,20,206120+j).win)wins++;
   return [fixed.win,fixed.sec,Math.round(fixed.life*100),wins];
 });
 console.log(r.ship,firstLoss||'clear',JSON.stringify(samples));
}
