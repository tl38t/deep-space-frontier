// In-page AI demo. It is activated only by ?bot=1 and operates on a fresh,
// in-memory state supplied by app.js; the normal save system is bypassed there.
(function () {
  "use strict";
  if (new URLSearchParams(location.search || "").get("bot") !== "1") return;

  function wait(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }
  function skillLevel(Engine, member, key) {
    return Engine.State.skillLevel(member.skills && member.skills[key] || 0);
  }
  function chooseMember(Engine, members, scoreOf, excluded) {
    excluded = excluded || new Set();
    return members.filter((m) => !m.destroyed && !m.pendingHull && !excluded.has(m.id))
      .sort((a, b) => scoreOf(b) - scoreOf(a))[0] || null;
  }
  function hpRatio(Data, state, member) {
    const max = Data.Ships.maxHpOf(member, state);
    const hp = member.hp || {};
    const maxTotal = max.shield + max.armor + max.structure;
    const curTotal = (hp.shield || 0) + (hp.armor || 0) + (hp.structure || 0);
    return maxTotal > 0 ? Math.max(0, Math.min(1, curTotal / maxTotal)) : 0;
  }
  function cheapestRoute(Data, Engine, state, matches) {
    const map = state.starMap;
    const adjacency = Data.StarMap.adjacency(map);
    const start = state.base.nodeId;
    const cost = new Map([[start, 0]]);
    const previous = new Map();
    const seen = new Set();
    while (true) {
      let here = null;
      for (const [id, value] of cost) if (!seen.has(id) && (here === null || value < cost.get(here))) here = id;
      if (here === null) break;
      seen.add(here);
      for (const edge of adjacency[here] || []) {
        const next = Data.StarMap.nodeById(map, edge.to);
        if (!next || next.trialOpen === false || seen.has(edge.to)) continue;
        const nextCost = cost.get(here) + edge.fuelCost * Engine.Settle.WARP_FUEL_MULT;
        if (!cost.has(edge.to) || nextCost < cost.get(edge.to)) {
          cost.set(edge.to, nextCost);
          previous.set(edge.to, here);
        }
      }
    }
    const targets = map.nodes.filter((node) => node.trialOpen !== false && cost.has(node.id)
      && cost.get(node.id) <= state.base.fuel && matches(node))
      .sort((a, b) => cost.get(a.id) - cost.get(b.id));
    const target = targets[0];
    if (!target) return null;
    const route = [];
    for (let at = target.id; at !== start; at = previous.get(at)) {
      if (!previous.has(at)) return null;
      route.push(at);
    }
    route.reverse();
    return { target, route, fuelCost: cost.get(target.id) };
  }
  function cheapestOreRoute(Data, Engine, state, oreId) {
    return cheapestRoute(Data, Engine, state, (node) =>
      (node.bodies || []).some((body) => body.kind === "belt" && Number(body.abundance && body.abundance[oreId]) > 0));
  }
  function cheapestPlanetRoute(Data, Engine, state) {
    return cheapestRoute(Data, Engine, state, (node) =>
      (node.bodies || []).some((body) => body.kind === "planet" && (body.planetType === "lava" || body.planetType === "gas")))
      || cheapestRoute(Data, Engine, state, (node) =>
        (node.bodies || []).some((body) => body.kind === "planet"));
  }

  window.addEventListener("nsk:bot-ready", function (event) {
    const { state, refresh, toast, goto } = event.detail || {};
    if (!state) return;
    const Data = window.NSK.Data;
    const Engine = window.NSK.Engine;
    const panel = document.createElement("aside");
    panel.setAttribute("aria-live", "polite");
    panel.style.cssText = "position:fixed;right:18px;bottom:18px;z-index:10000;width:min(390px,calc(100vw - 36px));max-height:48vh;overflow:auto;padding:14px 16px;border:1px solid #3b83a8;border-radius:12px;background:rgba(7,18,32,.96);color:#d8efff;box-shadow:0 12px 36px #0008;font:13px/1.55 system-ui,'Microsoft YaHei',sans-serif";
    const title = document.createElement("strong");
    title.textContent = "AI Bot · 新档自主试玩";
    title.style.cssText = "display:block;margin-bottom:8px;color:#7be0ff;font-size:15px";
    const status = document.createElement("div");
    status.textContent = "正在制定开局计划…";
    status.style.cssText = "margin-bottom:8px;color:#ffe08a";
    const list = document.createElement("ol");
    list.style.cssText = "margin:0;padding-left:20px";
    panel.append(title, status, list);
    document.body.appendChild(panel);

    const log = (message) => {
      const item = document.createElement("li");
      item.textContent = message;
      list.appendChild(item);
      panel.scrollTop = panel.scrollHeight;
      if (toast) toast("AI Bot：" + message);
    };
    const originalRandom = Math.random;
    const originalNow = Date.now;
    let virtualNow = originalNow();
    let elapsed = 0;
    const durationSeconds = 21600;

    async function run() {
      Math.random = originalRandom;
      Date.now = () => virtualNow;
      state.lastSeen = virtualNow;
      const route = cheapestOreRoute(Data, Engine, state, "mx_ore");
      if (route) {
        for (const hop of route.route) {
          const moved = Engine.Settle.moveBase(state, hop);
          if (!moved.ok) { log("跃迁中止：" + moved.err); break; }
        }
      }

      let nodeId = state.base.nodeId;
      let node = Data.StarMap.nodeById(state.starMap, nodeId);
      let belt = (node.bodies || []).find((body) => body.kind === "belt") || null;
      let gasCloud = (node.bodies || []).find((body) => body.kind === "gas") || null;
      let ships = state.members.filter((m) => !m.destroyed && !m.pendingHull);
      const oreMiner = chooseMember(Engine, ships, (m) => skillLevel(Engine, m, "mining") * 10 + (m.mods && m.mods.mining || 0));
      const gasMiner = chooseMember(Engine, ships, (m) => skillLevel(Engine, m, "gas") * 10 + (m.mods && m.mods.gas || 0), new Set(oreMiner ? [oreMiner.id] : []));
      const stationer = state.members.find((m) => !m.destroyed && m.pendingHull) || null;
      const smeltEntry = (state.base.modules.installed || []).find((entry) => {
        const module = Engine.Base.moduleAt(state, entry.slotId);
        return module && module.type === "smelt";
      });

      function advance(seconds) {
        const dt = Math.max(0, Math.min(seconds, durationSeconds - elapsed));
        if (!dt) return 0;
        elapsed += dt;
        virtualNow = originalNow() + elapsed * 1000;
        Engine.Settle.settle(state, virtualNow);
        if (elapsed % 120 === 0) {
          refresh();
          status.textContent = "AI 正在试玩 · " + Math.floor(elapsed / 60) + " 分钟游戏时间";
          return 120;
        }
        return dt;
      }
      async function until(predicate, deadline) {
        let sinceYield = 0;
        while (!predicate() && elapsed < deadline) {
          const dt = advance(Math.min(30, deadline - elapsed));
          sinceYield += dt;
          if (sinceYield >= 120) { sinceYield = 0; await wait(30); }
          if (!dt) break;
        }
        refresh();
        return predicate();
      }

      if (stationer && smeltEntry) {
        const result = Engine.Dispatch.assign(state, stationer.id, "station", { slotId: smeltEntry.slotId });
        if (result.ok) log(stationer.name + " 驻守精炼环，帮助缩短冶炼时间。");
      }
      if (route && route.route.length) log("跃迁至 " + node.name + "，燃料消耗约 " + Math.ceil(route.fuelCost) + "。");
      else if (route) log("当前所在的 " + node.name + " 已有可采集类晶矿，不需要跃迁。");

      if (oreMiner && belt) {
        const result = Engine.Dispatch.assign(state, oreMiner.id, "mine", { nodeId, bodyId: belt.id, oreId: "fe_ore" });
        if (result.ok) log(oreMiner.name + " 先采集 10 单位标准铁矿，完成 F.I.O.N.A 的入门训练。");
        else log("采矿派遣失败：" + result.err);
      }
      if (gasMiner && gasCloud) {
        const result = Engine.Dispatch.assign(state, gasMiner.id, "mine", { nodeId, bodyId: gasCloud.id, oreId: "crude_fullerene" });
        if (result.ok) log(gasMiner.name + " 开始采集粗制富勒烯，为战斗补充燃料。");
        else log("采气派遣失败：" + result.err);
      }

      const prepDeadline = durationSeconds - 900;
      const tutorial = Engine.Tutorial;
      const feSmelt = Engine.Production.enqueue(state, "smelt", "smelt_fe_alloy", 10);
      log(feSmelt.ok ? "利用开局铁矿排入 10 批冶炼，推进入门训练。" : "铁矿冶炼未排入：" + feSmelt.err);
      if (oreMiner && belt) {
        await until(() => !tutorial || tutorial.valueOf(state, "ore") >= 10, Math.min(600, prepDeadline));
        Engine.Dispatch.recall(state, oreMiner.id);
        const mining = Engine.Dispatch.assign(state, oreMiner.id, "mine", {
          nodeId, bodyId: belt.id, oreId: route ? "mx_ore" : Engine.Dispatch.primaryOre(state.starMap, nodeId),
        });
        if (mining.ok) log(oreMiner.name + (route ? " 转去采集类晶矿。" : " 转去采集本地矿石。"));
        else log("切换采矿目标失败：" + mining.err);
      }
      await until(() => !tutorial || tutorial.valueOf(state, "smelt") >= 10, Math.min(900, prepDeadline));
      if (tutorial && tutorial.valueOf(state, "smelt") >= 10) log("F.I.O.N.A 的采矿与冶炼训练已完成。");

      // 跟随引导部署一座行星采集装置，收取资源后完成启程级组件与船只总装。
      const planetRoute = cheapestPlanetRoute(Data, Engine, state);
      let planet = null;
      if (planetRoute) {
        for (const hop of planetRoute.route) {
          const moved = Engine.Settle.moveBase(state, hop);
          if (!moved.ok) { log("前往行星途中跃迁中止：" + moved.err); break; }
        }
        nodeId = state.base.nodeId;
        node = Data.StarMap.nodeById(state.starMap, nodeId);
        planet = (node.bodies || []).filter((body) => body.kind === "planet")
          .sort((a, b) => (a.planetType === "lava" ? 0 : a.planetType === "gas" ? 1 : 2)
            - (b.planetType === "lava" ? 0 : b.planetType === "gas" ? 1 : 2))[0] || null;
        if (planetRoute.route.length) log("转场至 " + node.name + "，优先寻找能支撑舰船组件生产的行星。");
      }
      if (planet && Engine.Sites) {
        const deploy = Engine.Sites.deploy(state, nodeId, planet.id);
        if (deploy.ok) {
          log("在" + (planet.planetType === "lava" ? "熔岩" : planet.planetType === "gas" ? "气态" : "可用") + "行星部署采集装置。");
          await until(() => (Engine.Sites.byBody(state, planet.id).buffer || 0) >= 10, Math.min(prepDeadline, elapsed + 120));
          const collected = Engine.Sites.collect(state, planet.id);
          if (collected.ok) log("回收行星海关资源：" + Math.floor(collected.amount) + " 单位。");
          if (tutorial && tutorial.valueOf(state, "base") && tutorial.valueOf(state, "collect")) log("F.I.O.N.A 的行星开发训练已完成。");
        } else log("行星装置未能部署：" + deploy.reason);
      } else log("当前开放航线内没有合适行星，继续进行舰船与战斗准备。");

      const componentRecipe = planet && planet.planetType === "gas" ? "mk_power_core"
        : planet && planet.planetType === "lava" ? "mk_functional_system" : null;
      if (componentRecipe && tutorial && !tutorial.valueOf(state, "component")) {
        const component = Engine.Production.enqueue(state, "manufacture", componentRecipe, 1);
        if (component.ok) {
          const recipe = Data.Recipes.COMPONENT.find((item) => item.id === componentRecipe);
          await until(() => (state.res[recipe.out] || 0) >= (componentRecipe === "mk_power_core" ? 7 : 5), Math.min(prepDeadline, elapsed + 900));
          log("完成一件" + recipe.name + "，继续 F.I.O.N.A 的总装训练。");
        } else log("部件生产尚未满足配方：" + component.err);
      }
      const shipsBeforeBuild = state.ships.length;
      const hullBuild = Engine.Production.buildShip(state, "rookie_corvette", 1);
      if (hullBuild.ok) {
        await until(() => state.ships.length > shipsBeforeBuild, Math.min(prepDeadline, elapsed + 900));
        const spare = state.members.find((m) => !m.destroyed && m.pendingHull) || null;
        const newShip = state.ships.find((ship) => !ship.memberId && ship.status !== "lost") || null;
        if (spare && newShip) {
          if (spare.assignment) Engine.Dispatch.recall(state, spare.id);
          const delivered = Engine.Fleet.assign(state, newShip.id, spare.id);
          if (delivered.ok) log("启程级总装完成，已交付给 " + spare.name + "；基础拓殖训练全部完成。");
          else log("舰船已入库，但交付失败：" + delivered.err);
        }
      } else log("暂时无法总装额外启程级：" + hullBuild.err);
      ships = state.members.filter((m) => !m.destroyed && !m.pendingHull);

      if (gasMiner && gasCloud) {
        await until(() => (state.res.crude_fullerene || 0) >= 3, prepDeadline);
        if ((state.res.crude_fullerene || 0) >= 3) {
          Engine.Dispatch.recall(state, gasMiner.id);
          const result = Engine.Production.enqueueFuel(state, "fuel_t1", 1);
          log(result.ok ? gasMiner.name + " 返航；排入一批燃料制造。" : "燃料排队失败：" + result.err);
        }
      }
      if (route && oreMiner && belt) {
        await until(() => (state.res.mx_ore || 0) >= 24, prepDeadline);
        if ((state.res.mx_ore || 0) >= 24) {
          const result = Engine.Production.enqueue(state, "smelt", "smelt_mx_alloy", 24);
          log(result.ok ? "类晶矿够两门武器使用，排入 24 批精炼。" : "类晶矿精炼排队失败：" + result.err);
        } else log("类晶矿暂时不够两门武器，保留已有资源继续推进。");
      }
      if ((state.res.fe_alloy || 0) < 90 && (state.res.fe_ore || 0) >= 60) {
        const result = Engine.Production.enqueue(state, "smelt", "smelt_fe_alloy", 60);
        log(result.ok ? "补充标准钛材，为两艘护卫舰准备武器组件。" : "标准钛材补炼未排入：" + result.err);
      }
      if ((state.base.industry.smeltQueue || []).length) {
        await until(() => (state.res.mx_alloy || 0) >= 24 && (state.res.fe_alloy || 0) >= 90, prepDeadline);
      }
      if ((state.base.industry.equipQueue || []).some((item) => item.recipeId === "fuel_t1")) {
        await until(() => (state.base.fuel || 0) >= 180, prepDeadline);
      }

      if (gasMiner && gasMiner.assignment && gasMiner.assignment.type === "mine") Engine.Dispatch.recall(state, gasMiner.id);
      let weaponCount = 0;
      if ((state.res.mx_alloy || 0) >= 24 && (state.res.fe_alloy || 0) >= 90) {
        const build = Engine.Production.buildEquipment(state, "t1_small_laser", 2);
        if (build.ok) {
          await until(() => (state.equipment.t1_small_laser || 0) >= 2, prepDeadline);
          const candidates = ships.filter((m) => !oreMiner || m.id !== oreMiner.id)
            .sort((a, b) => skillLevel(Engine, b, "combatLaser") * 3 + skillLevel(Engine, b, "defense") * 2 + hpRatio(Data, state, b)
              - skillLevel(Engine, a, "combatLaser") * 3 - skillLevel(Engine, a, "defense") * 2 - hpRatio(Data, state, a));
          for (const member of candidates) {
            if (weaponCount >= 2 || !(state.equipment.t1_small_laser > 0)) break;
            if (member.assignment) Engine.Dispatch.recall(state, member.id);
            const fit = Engine.Production.fitEquipment(state, member.id, "high", "t1_small_laser");
            if (fit.ok) { weaponCount++; log(member.name + " 装上小型激光炮 I。"); }
            else log(member.name + " 装配激光炮失败：" + fit.err);
          }
        } else log("武器制造失败：" + build.err);
      }

      const maxFighters = Math.max(1, Engine.Tech && Engine.Tech.squadCapacity ? Engine.Tech.squadCapacity(state) : 1);
      const combatants = ships.filter((m) => m.fitted && Array.isArray(m.fitted.high) && m.fitted.high.length > 0
        && (!oreMiner || m.id !== oreMiner.id))
        .sort((a, b) => skillLevel(Engine, b, "combatLaser") * 3 + skillLevel(Engine, b, "defense") * 2 + hpRatio(Data, state, b)
          - skillLevel(Engine, a, "combatLaser") * 3 - skillLevel(Engine, a, "defense") * 2 - hpRatio(Data, state, a))
        .slice(0, Math.min(maxFighters, weaponCount));
      const fighter = combatants[0] || null;
      let fightRecord = null;
      if (combatants.length && elapsed < durationSeconds) {
        state.combatFocus = nodeId;
        if (Engine.Combat && Engine.Combat.setFormationMode && Engine.Tech && Engine.Tech.levelOf
            && Engine.Tech.levelOf(state, "formation_bastion") > 0) {
          Engine.Combat.setFormationMode(state, nodeId, "bastion");
        }
        for (const member of combatants) {
          const deploy = Engine.Dispatch.assign(state, member.id, "combat", { nodeId });
          if (!deploy.ok) log(member.name + " 出击失败：" + deploy.err);
        }
        log(combatants.map((m) => m.name).join("、") + " 出击海盗据点；Bot 会轮换舰船，受损后等维修再返场。");
      } else log("武器或战斗编制不足，Bot 保留舰队并继续积累资源。");

      let sorties = 0;
      let stagnantSorties = 0;
      let lastWave = Number(state.combatWave && state.combatWave[nodeId]) || 1;
      let lastEnemyCount = Array.isArray(state.combatEnemies && state.combatEnemies[nodeId]) ? state.combatEnemies[nodeId].length : 0;
      const maxSorties = 8;
      while (elapsed < durationSeconds && combatants.length && sorties < maxSorties) {
        for (const member of combatants) {
          if (member.destroyed) continue;
          if (!member.assignment || member.assignment.type !== "combat") Engine.Dispatch.assign(state, member.id, "combat", { nodeId });
        }
        const sortieStartWave = Number(state.combatWave && state.combatWave[nodeId]) || 1;
        let retreat = false;
        while (elapsed < durationSeconds && combatants.some((m) => m.assignment && m.assignment.type === "combat")) {
          advance(Math.min(3, durationSeconds - elapsed));
          if (elapsed % 120 === 0) await wait(30);
          const battle = state.battles && state.battles[nodeId];
          const enemies = Array.isArray(state.combatEnemies && state.combatEnemies[nodeId]) ? state.combatEnemies[nodeId] : [];
          if (battle) fightRecord = {
            wave: Number(state.combatWave && state.combatWave[nodeId]) || 1,
            enemies: enemies.length,
            weaponDps: Math.round(Number(battle.weaponDps) || 0),
            incomingDps: Math.round(Number(battle.incomingDps) || 0),
            hullPct: Math.round(hpRatio(Data, state, fighter) * 100),
            ammoRemaining: Math.floor(state.res.ammo_laser || 0),
          };
          const minHull = Math.min(...combatants.filter((m) => !m.destroyed).map((m) => hpRatio(Data, state, m)), 1);
          if (minHull < 0.58 || (state.base.fuel || 0) < 12) {
            Engine.Dispatch.recallGroup(state, nodeId);
            log("第 " + (sorties + 1) + " 次出击：船体 " + Math.round(minHull * 100) + "%，先撤回修理并保住舰队。");
            retreat = true;
            break;
          }
        }
        sorties++;
        const waveNow = Number(state.combatWave && state.combatWave[nodeId]) || 1;
        const enemiesNow = Array.isArray(state.combatEnemies && state.combatEnemies[nodeId]) ? state.combatEnemies[nodeId].length : 0;
        if (waveNow !== lastWave || enemiesNow < lastEnemyCount) {
          stagnantSorties = 0;
          log("战场推进：波次 " + sortieStartWave + " → " + waveNow + "，当前敌舰 " + enemiesNow + " 艘。");
        } else stagnantSorties++;
        lastWave = waveNow;
        lastEnemyCount = enemiesNow;
        if (combatants.some((m) => m.destroyed)) {
          log("舰队有成员阵亡，Bot 停止继续冒险。");
          break;
        }
        if (retreat) {
          await until(() => combatants.every((m) => m.destroyed || hpRatio(Data, state, m) >= 0.97), Math.min(durationSeconds, elapsed + 600));
        }
        if (stagnantSorties >= 2 || sorties >= maxSorties) {
          log("连续出击没有新的战场进展，Bot 暂停交战，保留舰队整备。");
          break;
        }
        if ((state.base.fuel || 0) < 12) {
          log("燃料不足以支持下一次出击，停止交战。");
          break;
        }
      }

      refresh();
      const report = {
        simulatedMinutes: Math.round(elapsed / 60 * 10) / 10,
        system: node.name,
        oreMined: Math.floor(state.res.mx_ore || 0),
        tutorialDone: tutorial ? tutorial.ensure(state).done.slice() : [],
        ships: state.ships.filter((ship) => ship.status !== "lost").length,
        lasersEquipped: combatants.length,
        sorties,
        combatWave: Number(state.combatWave && state.combatWave[nodeId]) || 1,
        clears: Number(state.combatClears && state.combatClears[nodeId]) || 0,
        firstCombatExchange: fightRecord,
        enemiesRemaining: Array.isArray(state.combatEnemies && state.combatEnemies[nodeId]) ? state.combatEnemies[nodeId].length : 0,
        fighterHpPct: fighter ? Math.round(hpRatio(Data, state, fighter) * 100) : null,
        fuel: Math.floor(state.base.fuel || 0),
      };
      window.NSK.AIBotReport = report;
      status.textContent = "本轮完成 · " + report.simulatedMinutes + " 分钟游戏时间；新档仅保存在当前页面内存。";
      log("本轮结果：完成 " + report.tutorialDone.length + "/4 项基础训练；舰船 " + report.ships + " 艘；推进到第 " + report.combatWave + " 波；剩余敌舰 " + report.enemiesRemaining + " 艘。");
      if (goto) goto("system");
      refresh();
      return report;
    }

    status.textContent = "AI 已接管新档，正在采集启动资源…";
    run().catch(function (error) {
      status.textContent = "试玩中断";
      log("错误：" + (error && error.message || String(error)));
    }).finally(function () {
      state.lastSeen = originalNow();
      Date.now = originalNow;
      Math.random = originalRandom;
      refresh();
    });
  });
})();
