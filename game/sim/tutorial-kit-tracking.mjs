import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {Engine as E,Data as D,Core,sandbox} from './economy_runtime.mjs';
vm.runInContext(fs.readFileSync(new URL('../js/ui/tutorial.js',import.meta.url),'utf8'),sandbox);
const T=E.Tutorial,U=sandbox.NSK.UI.Tutorial;
for(const [id,type] of [['combatDestroyer','gale'],['archDestroyer','tracer'],['industryDestroyer','miner_destroyer']]){
 const s=E.State.defaultState(Date.now(),D),ch=T.byId(id),ship=E.Fleet.newShip(s,type);
 E.Fleet.ensure(s);
 s.ships.push(ship);
 ship.fitted={high:[],mid:[],low:[],rig:[]};
 const t=T.ensure(s);
 t.done.push('advancedLab');
 t.progress[id]=true;
 for(const p of ch.kit){
   t.manufactured.push(p.id);
   if(p.slot)ship.fitted[p.slot].push(Core.EquipInstances.create(s,p.id,[],0));
   else if(p.id==='core_probe_i')s.archaeology.probes[p.id]=1;
   else s.res[p.id]=3173.3542716956963;
 }
 const plan=T.kitPlan(s,ch);
 assert.equal(plan.ship,ship);
 assert.ok(plan.parts.every(p=>p.ready));
 assert.equal(T.stepOf(ch,s).target.assign,true);
 let dest;
 U.setCtx({goto:(tab,target)=>{dest={tab,target}},toast:()=>{},refresh:()=>{}});
 U.handle(s,'sel',id);
 U.handle(s,'goto',id);
 assert.equal(dest.tab,'fleet');
 assert.equal(dest.target.ship,ship.id);
 const html=U.html(s);
 assert.ok(html.includes('待配属'));
 assert.ok(!html.includes('3173.354'));
 if(type==='gale')assert.ok(html.includes('3,173'));
 assert.ok(!t.progress[id+'Kit']);
 assert.ok(E.Fleet.assign(s,ship.id,s.members[0].id).ok);
 T.ensure(s);
 assert.ok(t.progress[id+'Kit']);
 console.log('PASS',id);
}
