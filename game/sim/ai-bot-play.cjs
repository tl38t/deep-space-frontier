// Headless self-play on the real game engine. Uses a fresh in-memory save;
// it never reads or writes browser/local/cloud saves.
const fs = require("node:fs");
const path = require("node:path");

global.window = global;
global.self = global;

const gameRoot = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(gameRoot, "index.html"), "utf8");
const scripts = [...html.matchAll(/<script\s+src="([^"]+)"/g)].map((m) => m[1]);
for (const src of scripts) {
  if (!/^js\/(core|data|lib|engine|narrative)\//.test(src)) continue;
  const cleanSrc = src.split("?")[0];
  const loaded = require(path.join(gameRoot, cleanSrc));
  // pirates.js predates the other UMD modules and only registers itself on
  // window in browser mode; expose its CommonJS export to the game engine.
  if (cleanSrc === "js/data/pirates.js") {
    global.NSK = global.NSK || {};
    global.NSK.Data = global.NSK.Data || {};
    global.NSK.Data.Pirates = loaded;
  }
}

const { Data, Engine } = global.NSK;
const randomOriginal = Math.random;
const dateNowOriginal = Date.now;
let activeState = null;

function seedRandom(seed) {
  let x = seed >>> 0;
  Math.random = () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

function skillLevel(member, key) {
  return Engine.State.skillLevel(member.skills && member.skills[key] || 0);
}

function hpRatio(member) {
  const max = Data.Ships.maxHpOf(member, activeState);
  const cur = member.hp || {};
  const totalMax = max.shield + max.armor + max.structure;
  const totalCur = (cur.shield || 0) + (cur.armor || 0) + (cur.structure || 0);
  return totalMax > 0 ? Math.max(0, Math.min(1, totalCur / totalMax)) : 0;
}

function chooseMember(members, scoreOf, excluded = new Set()) {
  return members.filter((m) => !m.destroyed && !m.pendingHull && !excluded.has(m.id))
    .sort((a, b) => scoreOf(b) - scoreOf(a))[0] || null;
}

function cheapestOreRoute(state, oreId) {
  const map = state.starMap;
  const adjacency = Data.StarMap.adjacency(map);
  const start = state.base.nodeId;
  const cost = new Map([[start, 0]]);
  const prev = new Map();
  const seen = new Set();

  while (true) {
    let here = null;
    for (const [id, value] of cost) {
      if (seen.has(id)) continue;
      if (here === null || value < cost.get(here)) here = id;
    }
    if (here === null) break;
    seen.add(here);
    for (const edge of adjacency[here] || []) {
      const next = Data.StarMap.nodeById(map, edge.to);
      if (!next || next.trialOpen === false || seen.has(edge.to)) continue;
      const nextCost = cost.get(here) + edge.fuelCost * Engine.Settle.WARP_FUEL_MULT;
      if (!cost.has(edge.to) || nextCost < cost.get(edge.to)) {
        cost.set(edge.to, nextCost);
        prev.set(edge.to, here);
      }
    }
  }

  const candidates = map.nodes.filter((node) => {
    if (node.trialOpen === false || !cost.has(node.id) || cost.get(node.id) > state.base.fuel) return false;
    return (node.bodies || []).some((body) => body.kind === "belt" && Number(body.abundance && body.abundance[oreId]) > 0);
  }).sort((a, b) => cost.get(a.id) - cost.get(b.id)
    || (Number(b.abundance && b.abundance[oreId]) - Number(a.abundance && a.abundance[oreId])));

  const target = candidates[0];
  if (!target) return null;
  const route = [];
  for (let at = target.id; at !== start; at = prev.get(at)) {
    if (!prev.has(at)) return null;
    route.push(at);
  }
  route.reverse();
  return { target, route, fuelCost: cost.get(target.id) };
}

function play({ durationSeconds = 1800, seed = 20261213 } = {}) {
  seedRandom(seed);
  let now = dateNowOriginal();
  Date.now = () => now; // keep absolute-time queues aligned with simulated time
  const elapsedStart = now;
  const log = [];
  const checkpoints = [];

  try {
    const state = Engine.State.defaultState(now, Data);
    activeState = state;
    if (Engine.Base && Engine.Base.normalize) Engine.Base.normalize(state);
    if (Engine.Fleet && Engine.Fleet.ensure) Engine.Fleet.ensure(state);
    const initial = { mx: state.res.mx_ore || 0, credits: state.res.credits || 0 };
    let elapsed = 0;

    function advance(seconds) {
      const dt = Math.max(0, Math.min(seconds, durationSeconds - elapsed));
      if (!dt) return 0;
      elapsed += dt;
      now = elapsedStart + elapsed * 1000;
      Engine.Settle.settle(state, now);
      return dt;
    }

    function advanceUntil(predicate, stopAt) {
      while (!predicate() && elapsed < stopAt) {
        if (!advance(Math.min(30, stopAt - elapsed))) break;
      }
      return predicate();
    }

    const route = cheapestOreRoute(state, "mx_ore");
    if (route) {
      for (const hop of route.route) {
        const moved = Engine.Settle.moveBase(state, hop);
        if (!moved.ok) {
          log.push(`跃迁中止：${moved.err}`);
          break;
        }
      }
    }

    const nodeId = state.base.nodeId;
    const node = Data.StarMap.nodeById(state.starMap, nodeId);
    const belt = (node.bodies || []).find((body) => body.kind === "belt") || null;
    const gasCloud = (node.bodies || []).find((body) => body.kind === "gas") || null;
    const ships = state.members.filter((m) => !m.destroyed && !m.pendingHull);
    const oreMiner = chooseMember(ships, (m) => skillLevel(m, "mining") * 10 + (m.mods && m.mods.mining || 0));
    const gasMiner = chooseMember(ships, (m) => skillLevel(m, "gas") * 10 + (m.mods && m.mods.gas || 0), new Set(oreMiner ? [oreMiner.id] : []));
    const stationer = state.members.find((m) => !m.destroyed && m.pendingHull) || null;

    const smeltEntry = (state.base.modules.installed || []).find((entry) => {
      const module = Engine.Base.moduleAt(state, entry.slotId);
      return module && module.type === "smelt";
    });
    if (stationer && smeltEntry) {
      const staffed = Engine.Dispatch.assign(state, stationer.id, "station", { slotId: smeltEntry.slotId });
      if (staffed.ok) log.push(`${stationer.name} 驻守精炼环，减少冶炼耗时。`);
    }

    if (route && route.route.length) log.push(`跃迁至 ${node.name}，找到可采集类晶矿的开放星系（燃料消耗 ${Math.ceil(route.fuelCost)}）。`);
    else if (route) log.push(`当前所在的 ${node.name} 已有可采集类晶矿，不需要跃迁。`);
    else log.push("开放星系内未找到可采集类晶矿的航线，bot 会使用本地采矿继续积累资源。");

    if (oreMiner && belt) {
      const mining = Engine.Dispatch.assign(state, oreMiner.id, "mine", { nodeId, bodyId: belt.id, oreId: route ? "mx_ore" : Engine.Dispatch.primaryOre(state.starMap, nodeId) });
      log.push(mining.ok ? `${oreMiner.name} 开始${route ? "采集类晶矿" : "采矿"}。` : `采矿派遣失败：${mining.err}`);
    }
    if (gasMiner && gasCloud) {
      const mining = Engine.Dispatch.assign(state, gasMiner.id, "mine", { nodeId, bodyId: gasCloud.id, oreId: "crude_fullerene" });
      log.push(mining.ok ? `${gasMiner.name} 开始采集粗制富勒烯，为战斗补充燃料。` : `采气派遣失败：${mining.err}`);
    }

    const prepDeadline = Math.max(0, durationSeconds - 240);
    if (route && oreMiner && belt) {
      advanceUntil(() => (state.res.mx_ore || 0) >= 12, prepDeadline);
      if ((state.res.mx_ore || 0) >= 12) {
        const smelt = Engine.Production.enqueue(state, "smelt", "smelt_mx_alloy", 12);
        log.push(smelt.ok ? "排入 12 批精炼，准备制造第一门小型激光炮。" : `精炼排队失败：${smelt.err}`);
      } else log.push("试玩时长用完前没有采够 12 单位类晶矿，bot 暂不制造武器。");
    }

    if (gasMiner && gasCloud) {
      advanceUntil(() => (state.res.crude_fullerene || 0) >= 3, prepDeadline);
      if ((state.res.crude_fullerene || 0) >= 3) {
        Engine.Dispatch.recall(state, gasMiner.id);
        const fuel = Engine.Production.enqueueFuel(state, "fuel_t1", 1);
        log.push(fuel.ok ? `${gasMiner.name} 返航；排入一批燃料制造。` : `燃料排队失败：${fuel.err}`);
      }
    }

    if ((state.base.industry.smeltQueue || []).length) {
      advanceUntil(() => (state.res.mx_alloy || 0) >= 12, prepDeadline);
    }
    if ((state.base.industry.equipQueue || []).some((item) => item.recipeId === "fuel_t1")) {
      advanceUntil(() => (state.base.fuel || 0) >= 180, prepDeadline);
    }

    let fighter = chooseMember(ships, (m) =>
      skillLevel(m, "combatLaser") * 3 + skillLevel(m, "defense") * 2 + hpRatio(m), new Set(oreMiner ? [oreMiner.id] : []));
    if (fighter && fighter.assignment && fighter.assignment.type === "mine") Engine.Dispatch.recall(state, fighter.id);

    let weaponReady = false;
    if ((state.res.mx_alloy || 0) >= 12 && (state.res.fe_alloy || 0) >= 45) {
      const build = Engine.Production.buildEquipment(state, "t1_small_laser", 1);
      if (build.ok) {
        advanceUntil(() => (state.equipment.t1_small_laser || 0) >= 1, prepDeadline);
        if ((state.equipment.t1_small_laser || 0) > 0 && fighter) {
          const fit = Engine.Production.fitEquipment(state, fighter.id, "high", "t1_small_laser");
          weaponReady = fit.ok;
          if (fit.ok) log.push(`${fighter.name} 装上小型激光炮 I，战斗配置完成。`);
          else log.push(`激光炮装配失败：${fit.err}`);
        }
      } else log.push(`武器制造失败：${build.err}`);
    }

    let fightRecord = null;
    if (fighter && weaponReady && elapsed < durationSeconds) {
      state.combatFocus = nodeId; // use the same observed-battle path as the open system page
      const deploy = Engine.Dispatch.assign(state, fighter.id, "combat", { nodeId });
      if (deploy.ok) log.push(`${fighter.name} 出击 ${node.name} 海盗据点，bot 将在燃料不足或船体危险时撤回。`);
      else log.push(`剿匪派遣失败：${deploy.err}`);
    } else if (!weaponReady) {
      log.push("目前没有可用战斗武器，bot 保持采集与生产，不派无武装舰船送死。");
    }

    while (elapsed < durationSeconds) {
      const wasFighting = !!(fighter && fighter.assignment && fighter.assignment.type === "combat");
      advance(Math.min(wasFighting ? 3 : 30, durationSeconds - elapsed));
      const battle = state.battles && state.battles[nodeId];
      if (wasFighting && battle) {
        fightRecord = {
          wave: Number(state.combatWave && state.combatWave[nodeId]) || 1,
          enemyShips: Array.isArray(state.combatEnemies && state.combatEnemies[nodeId]) ? state.combatEnemies[nodeId].length : 0,
          weaponDps: Math.round(Number(battle.weaponDps) || 0),
          incomingDps: Math.round(Number(battle.incomingDps) || 0),
          hullPct: Math.round(hpRatio(fighter) * 100),
          ammoRemaining: Math.floor(state.res.ammo_laser || 0),
        };
      }
      if (fighter && fighter.assignment && fighter.assignment.type === "combat") {
        if (hpRatio(fighter) < 0.75) {
          Engine.Dispatch.recall(state, fighter.id);
          log.push(`${Math.round(elapsed / 60)} 分钟：观察到我方剩余船体 ${Math.round(hpRatio(fighter) * 100)}%，${fighter.name} 撤回整备。`);
          break;
        } else if ((state.base.fuel || 0) < 12) {
          Engine.Dispatch.recall(state, fighter.id);
          log.push(`${Math.round(elapsed / 60)} 分钟：燃料不足，${fighter.name} 撤回舰基。`);
          break;
        }
      } else if (wasFighting && fighter && !fighter.assignment) {
        log.push(`${Math.round(elapsed / 60)} 分钟：战斗引擎自动撤回 ${fighter.name}，进入维修流程。`);
        break;
      }
      if (elapsed % 120 === 0 || elapsed === durationSeconds) {
        const wave = Number(state.combatWave && state.combatWave[nodeId]) || 1;
        checkpoints.push({
          minute: Math.round(elapsed / 60),
          wave,
          clears: Number(state.combatClears && state.combatClears[nodeId]) || 0,
          enemies: Array.isArray(state.combatEnemies && state.combatEnemies[nodeId]) ? state.combatEnemies[nodeId].length : 0,
          fighterHpPct: fighter ? Math.round(hpRatio(fighter) * 100) : null,
          fuel: Math.floor(state.base.fuel || 0),
          credits: Math.floor(state.res.credits || 0),
        });
      }
    }

    const outcome = {
      oreMined: Math.floor((state.res.mx_ore || 0) - initial.mx),
      mxAlloy: Math.floor(state.res.mx_alloy || 0),
      laserEquipped: !!(fighter && fighter.fitted && fighter.fitted.high && fighter.fitted.high.length),
      combatWave: Number(state.combatWave && state.combatWave[nodeId]) || 1,
      combatClears: Number(state.combatClears && state.combatClears[nodeId]) || 0,
      enemiesRemaining: Array.isArray(state.combatEnemies && state.combatEnemies[nodeId]) ? state.combatEnemies[nodeId].length : 0,
      fighter: fighter ? { name: fighter.name, hull: Data.Ships.shipById(fighter.shipId).name, hpPct: Math.round(hpRatio(fighter) * 100), destroyed: !!fighter.destroyed } : null,
      laserAmmo: Math.floor(state.res.ammo_laser || 0),
      firstCombatExchange: fightRecord,
      fuel: Math.floor(state.base.fuel || 0),
      creditsEarned: Math.floor((state.res.credits || 0) - initial.credits),
      merit: Math.floor(state.res.lp || 0),
    };
    const finalMinute = Math.round(elapsed / 60 * 10) / 10;
    if (!checkpoints.length || checkpoints[checkpoints.length - 1].minute !== finalMinute) {
      checkpoints.push({
        minute: finalMinute,
        wave: outcome.combatWave,
        clears: outcome.combatClears,
        enemies: outcome.enemiesRemaining,
        fighterHpPct: outcome.fighter ? outcome.fighter.hpPct : null,
        fuel: outcome.fuel,
        credits: Math.floor(state.res.credits || 0),
      });
    }
    return { title: "深空星疆 AI Bot 自主试玩", seed, simulatedMinutes: Math.round(elapsed / 60 * 10) / 10, system: node.name, actions: log, checkpoints, outcome };
  } finally {
    Math.random = randomOriginal;
    Date.now = dateNowOriginal;
    activeState = null;
  }
}

try {
  console.log(JSON.stringify(play(), null, 2));
} catch (error) {
  console.error(error && error.stack || error);
  process.exitCode = 1;
}
