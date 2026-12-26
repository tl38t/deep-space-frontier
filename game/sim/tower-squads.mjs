import {Engine as E,Data as D,Core,sandbox} from './economy_runtime.mjs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
sandbox.Math=Object.assign(Object.create(Math),{random:Core.makeRng(7)});
const s=E.State.defaultState(1760000000000,D);
for(const cls of [2,3])for(const team of [[0],[1],[2],[0,1],[0,0,0],[1,1,1],[2,2,2],[0,1,2]]){
 const run=(f,l=10)=>E.Tower.run(s,cls,f,null,'formation',l,l,team,undefined,'standard','precursor');
 let f=1;while(f<=30&&run(f).win)f++;
 console.log(cls,team.join(''),f-1,[0,9,10].map(l=>{let r=run(20,l);return r.win?Math.round(r.life*100):'x'}))
}
Object.assign(s.tech.levels,{combat_targeting:3,formation_assault:5,formation_bastion:5,formation_volley:5});
for(const cls of [2,3])for(let i=0;i<3;i++){
 let f=1;
 for(;f<=30;f++){
   const possible=E.Combat.formationUnlockedModes(s).some(form=>E.Combat.TARGET_MODES.some(mode=>E.Tower.run(s,cls,f,null,mode.id,10,10,i,undefined,form.id).win));
   if(!possible)break;
 }
 console.log('best',cls,i,f-1);
}
