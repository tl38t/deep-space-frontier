import assert from "node:assert/strict";
import {Engine, Data, Core} from "./economy_runtime.mjs";

const B = Engine.Booster;
const now = Date.now();
const id = "precision_rationing_n", key = "booster:" + id;
const s = Engine.State.defaultState(now, Data);
s.res[key] = 6;
assert.ok(B.equip(s, "equipmentYield", id).ok);
assert.ok(B.equip(s, "shipSpeed", id).ok);
assert.equal(B.canEquip(s, "shipYield", id).holder, "shipSpeed");
assert.equal(B.equip(s, "equipmentSpeed", id).ok, false);
assert.equal(s.res[key], 4);
s.boosters.active.shipYield = {itemId:key, remainingMs:1};
const restored = Core.normalize(Core.decodeLocalSave(Core.encodeLocalSave(s)));
B.ensure(restored);
assert.deepEqual(Object.keys(restored.boosters.active).sort(), ["equipmentYield","shipSpeed"]);
for (const group of ["ship","equip"])
  assert.equal(B.discountedCost(restored, {fe_alloy:100}, group).fe_alloy, 90);
restored.boosters.lastTick = now;
B.tick(restored, now + 180001);
assert.equal(restored.res[key], 2);
B.unequip(restored, "equipmentYield");
assert.equal(B.getEffectState(restored).equipMaterialDiscount, 0);
assert.equal(B.getEffectState(restored).shipMaterialDiscount, 0.1);
B.tick(restored, now + 360001);
assert.equal(restored.res[key], 1);
restored.res["booster:neural_booster_n"] = 3;
for (const slot of ["shipYield","equipmentSpeed","gasSpeed"])
  assert.ok(B.equip(restored, slot, "neural_booster_n").ok);
const xp = B.getEffectState(restored).skillXpMultBySkill;
assert.equal(xp.manufacture, 1.05);
assert.equal(xp.gas, 1.05);
console.log("PASS booster groups, reload, independent refill, shared skill");
