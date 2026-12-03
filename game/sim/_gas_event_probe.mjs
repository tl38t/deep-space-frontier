// 采气事件接入探针（12-02）：验证 gas 活动分池、三选项结算与词条门槛。
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const RES_ALL = {
  he_gas: { name: '氦同位素' },
  cargo_S: { name: '货柜 S' },
  destroyer_integrated_hull: { name: '驱逐舰综合舰体组件' },
};
const TRAIT_DEFS = [{ id: 'iron_wall', trait: { id: 'iron_wall', name: '铁壁', desc: '', effects: {} } }];
const SETTLE = {
  skillLvOf: () => 80,
  grantMiningYield: (s, m, min) => { s.res.he_gas = (s.res.he_gas || 0) + min * 60; return min * 60; },
  addDebuff: (s, m, k, mult, dur) => { s.debuffs.push({ kind: k, mult, durationSec: dur }); },
};
global.window = {
  NSK: {
    Data: { Resources: { ALL: RES_ALL, GAS: { he_gas: {} }, meta: k => RES_ALL[k] || { name: k } } },
    Engine: { Settle: SETTLE, State: { TRAIT_DEFS } },
  },
};

const N = require('../js/narrative/events.js');
const M = require('../js/narrative/mining-events.js');
N.registerEvents(M.EVENTS);

const ev = N.findById('gas_dense_cluster');
console.log('EV_FOUND', !!ev, 'activity', ev && ev.activity, 'tier', ev && ev.tier);

const st = { res: {}, debuffs: [], members: [], reports: [] };
const m1 = { id: 'm1', name: '测试矿工', trait: { id: 'iron_wall' }, skills: { gas: 1000000 } };
const m2 = { id: 'm2', name: '无词条', skills: { gas: 1000000 } };
st.members.push(m1, m2);
const inst = { factionId: 'angel', factionName: '苍穹劫团' };

let r = N.resolveOption(st, ev, 2, 'm2', () => 0.5, inst);
console.log('GATE', r.ok, r.err);
r = N.resolveOption(st, ev, 2, 'm1', () => 0.5, inst);
console.log('IRON', r.ok, r.success, JSON.stringify(st.res));
r = N.resolveOption(st, ev, 0, 'm1', () => 0.5, inst);
console.log('SAFE', JSON.stringify(st.res));
r = N.resolveOption(st, ev, 1, 'm1', () => 0.6, inst);
console.log('ROLL0.6 success=', r.success, 'res=', JSON.stringify(st.res), 'debuffs=', JSON.stringify(st.debuffs));
console.log('REPORTS', st.reports.length, 'first=', JSON.stringify(st.reports[0]));

// 分池：pick("gas") 应抽到本事件；pick("mine") 不该抽到它
const xs = [0.05, 0.01];
const rng = () => xs.shift() ?? 0.99;
console.log('PICK_GAS', N.pick('gas', () => 0.01, st, m1)?.id);
console.log('PICK_MINE_NOT_GAS', N.pick('mine', () => 0.01, st, m1)?.id);
