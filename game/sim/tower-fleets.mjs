import {sandbox as w,Data} from './economy_runtime.mjs';
import vm from 'node:vm';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const load=n=>vm.runInContext(fs.readFileSync(new URL('../js/platform/'+n+'.js',import.meta.url),'utf8'),w);
const scores=new Map(),writes=[];
let reject=false,stale=false;
const mgr={
 submitScores({scores:[{leaderboardId:id,score}],callback}){
   writes.push(id);
   if(reject&&id!==main)return callback.onFailure(500002,'test');
   scores.set(id,Math.max(scores.get(id)||0,score));
   callback.onSuccess({results:[{leaderboardId:id,scoreResult:{rawScore:scores.get(id)}}]});
 },
 loadCurrentPlayerLeaderboardScore({callback}){callback.onSuccess({currentUserScore:{rank:2},leaderboard:{period:{periodToken:''}}})},
 loadLeaderboardScores({leaderboardId:id,callback}){
   const item={user:{name:'same',openid:'pilot'},rank:2,score:scores.get(id)};
   if(stale&&id!==main)item.score-=1000;
   callback.onSuccess({scores:id===main?[{...item,user:{name:'same',openid:'other'},rank:1},item]:[item]});
 }
};
w.tap={getLeaderboardManager:()=>mgr};
load('leaderboard-platform-config');load('providers/taptap-leaderboard-provider');load('tower-boards');
const api=w.NSK.TowerBoards,id=api.key(3,3),main=w.LeaderboardPlatformConfig.resolveTapTapLeaderboardId(id);
const best={f:30,sec:1,life:1}, refresh=()=>{},tick=()=>new Promise(r=>setTimeout(r,0));
let total=0;
for(const zone of [2,3])for(const n of [1,2,3]){
 const keys=Object.keys(Data.Ships.SHIPS).filter(k=>Data.Ships.shipClassOf(k)===zone);
 const codes=new Set();
 function visit(hulls,start){
   if(hulls.length<n){for(let i=start;i<keys.length;i++)visit([...hulls,keys[i]],i);return}
   const board=api.key(zone,n),code=api.fleetScore(board,{...best,hulls});
   assert.ok(Number.isSafeInteger(code)&&Math.floor(code/1000)===api.encode(best));
   assert.equal(api.fleetScore(board,{...best,hulls:hulls.slice().reverse()}),code);
   assert.ok(!codes.has(code));codes.add(code);total++;
 }
 visit([],0);
}
const entry={...best,ship:'曙光级 / 曙光级 / 雷霆级'};
assert.equal(api.fleetScore(id,{...best,ship:'未知'}),null);
await api.submit(id,entry,refresh);await tick();
const v=api.view(id);
assert.equal(writes.length,2);assert.equal(v.rows[1].ship,entry.ship);assert.equal(v.rows[0].ship,undefined);
assert.ok(!JSON.stringify(v).includes('pilot'));
await api.submit(id,{...entry,f:2},refresh);await tick();assert.equal(writes.length,3);
stale=true;await api.fetchBoard(id,refresh);await tick();assert.equal(v.rows[1].ship,undefined);
reject=true;await api.submit(id,entry,refresh);await tick();assert.match(v.message,/500002/);assert.equal(v.place,2);
console.log('PASS',total,'fleet combinations, legacy sync, ownership, mismatches, isolated failures. Max official score',api.encode(best));
