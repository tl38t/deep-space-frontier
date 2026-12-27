import {sandbox as w,Engine as E,Data as D,Core} from './economy_runtime.mjs';
import vm from 'node:vm';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const read=n=>fs.readFileSync(new URL('../js/'+n+'.js',import.meta.url),'utf8');
const load=src=>vm.runInContext(src,w);
const config=read('platform/leaderboard-platform-config');
const apiSrc=read('platform/tower-boards');
const sent=[],reads=[];
let fail=false;
let now=Date.parse('2026-12-31T23:59:59+08:00');
w.Date=class extends Date {static now(){return now}};
const manager={
 loadCurrentPlayerLeaderboardScore({periodToken,callback}){
   callback.onSuccess({currentUserScore:{rank:periodToken?88:127},leaderboard:{periodToken}});
 },
 submitScores({scores,callback}){
   assert.equal(scores.length,1);sent.push(scores[0]);
   if(fail)callback.onFailure(500199,'test');else callback.onSuccess({});
 },
 loadLeaderboardScores({leaderboardId,collection,maxSize,callback}){
   reads.push(leaderboardId);
   assert.equal(collection,'public');assert.equal(maxSize,50);
   callback.onSuccess({scores:[{rank:7,user:{name:'<test>'},score:sent.at(-1)?.score||0}]});
 }
};
w.tap={getLeaderboardManager:()=>manager};
load(config);load(read('platform/providers/taptap-leaderboard-provider'));load(apiSrc);
const fakeConfig=config.replace(/'(tower:[23]:[123])': '[^']*'/g,(_,id)=>"'"+id+"': 'mock_"+id+"'");
const entry={f:30,sec:18,life:.1234};
const refresh=()=>{};
load(fakeConfig);load(apiSrc);
const api=w.NSK.TowerBoards;
assert.ok(api.encode({f:2,sec:300,life:0})>api.encode({f:1,sec:1,life:1}));
assert.ok(api.encode({...entry,life:0})>api.encode({...entry,sec:19,life:1}));
assert.equal(api.decode(0),null);
for(const c of [2,3])for(const n of [1,2,3]){
 const id=api.key(c,n);
 await api.submit(id,entry,refresh);
 assert.equal(sent.at(-1).leaderboardId,'mock_'+id);
 assert.equal(reads.at(-1),'mock_'+id);
 const row=api.view(id).rows[0];
 assert.deepEqual([row.rank,row.name,row.f,row.sec,row.life],[7,'<test>',30,18,.1234]);
}
assert.equal(new Set(reads).size,6);
assert.equal(w.localStorage.getItem('nsk_leaderboard_local_v1'),null);
const uiSrc=read('ui/tower');
w.NSK.UI={};load(uiSrc);
const ui=w.NSK.UI.Tower,s=E.State.defaultState(1760000000000,D);
const m=s.members[0],ship=s.ships.find(x=>x.id===m.shipUid);
ship.shipId=m.shipId='gale';m.mods={};m.skills.combatLaser=E.State.xpAtLevel(100);
for(const [k,items] of Object.entries(E.Tower.loadout(2,0,'dc')))m.fitted[k]=items.map(item=>Core.EquipInstances.create(s,item,[],10));
ship.fitted=m.fitted;
ui.init({getState:()=>s,renderView:refresh,save:()=>true});
const click=k=>ui.handleAction('tower:'+k);
ui.html(s);await new Promise(r=>setTimeout(r,10));
const challenge=ui.html(s);
assert.match(challenge,/第 127 名/);
assert.match(challenge,/2027-01-01 00:00/);
assert.doesNotMatch(challenge,/演练|tower:demo/);
click('page:demo');click('demo:10');
assert.equal(ui.html(s),challenge);
click('peek:30');assert.doesNotMatch(ui.html(s),/演练|tower:demo/);
click('page:rank');assert.equal(sent.length,6);
assert.ok(ui.html(s).includes('&lt;test&gt;'));
click('page:fight');fail=true;click('fight');await new Promise(r=>setTimeout(r,10));
assert.equal(sent.length,7);assert.ok(ui.html(s).includes('提交未确认'));
click('page:rank');fail=false;click('sync');assert.equal(sent.length,7);click('confirm');
await new Promise(r=>setTimeout(r,10));
assert.equal(sent.length,8);assert.equal(sent[6].score,sent[7].score);
assert.equal(api.decode(sent[7].score).f,1);
now+=1000;
const next=ui.html(s);
assert.match(next,/2027-02-01 00:00/);
assert.doesNotMatch(next,/补交本机最佳/);
await new Promise(r=>setTimeout(r,10));
assert.match(ui.html(s),/上月全服排名 第 88 名/);
click('sync');click('confirm');assert.equal(sent.length,8);
click('page:fight');assert.match(ui.html(s),/挑战第 2 层/);
click('page:rank');
assert.match(ui.html(s),/月度结算/);
assert.match(ui.html(s),/第 501 名及以后/);
assert.match(ui.html(s),/查询并领取/);
await new Promise(r=>setTimeout(r,10));assert.match(ui.html(s),/本榜预计 600 勋章/);
const claim='claim:'+api.period().previousToken;
click(claim);click(claim);
await new Promise(r=>setTimeout(r,10));
assert.equal(s.towerRewards.balance,1000);
click(claim);assert.equal(s.towerRewards.balance,1000);
assert.match(ui.html(s),/已领取 1000 勋章/);click('3');click(claim);await new Promise(r=>setTimeout(r,10));
assert.equal(s.towerRewards.balance,2000);
click('page:shop');assert.doesNotMatch(ui.html(s),/月度结算|查询并领取/);click('select:cosmic_stellar');click('buy:cosmic_stellar');
assert.equal(s.towerRewards.balance,0);assert.equal(s.res.cosmic_stellar,1);
click('page:rank');
delete w.tap;click('fight');assert.equal(sent.length,8);
assert.ok(ui.html(s).includes('本机小队榜'));
console.log('PASS six TapTap boards, ranking, SDK callbacks, player-only challenges, retry and offline');
