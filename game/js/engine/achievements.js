// 成就以科技工时发放记录为唯一解锁凭据。累计行为只在实际结算成功时记账。
(function (NSK) {
  "use strict";
  const { Data:D, Engine:E } = NSK;
  const rows = D.Achievements;
  const ores = "fe ni bo mx no zr px".split(" ");
  const alloys = "fe ni mx bo no zr px".split(" ");
  const factions = ["angel","blood","sansha"];
  const planets = ["lava","gas","ice","plasma","temperate","storm"];
  const ships = "firmament heavy_bastion riftbreaker orca illuminator starcrown eternal_fortress arbiter".split(" ");
  const boosters = "mining_lubricant ore_resonance relic_solver artifact_tracer laser_coolant missile_catalyst cannon_booster shield_recharge armor_nano structure_gel".split(" ");
  const skillIds = [1,3,4,5,9,10,11,12,13,18,19,21];
  const skills = "mining refine gas manufacture research combatLaser combatTurret missile defense piloting capacitor archaeology".split(" ");
  const key = (prefix,n) => prefix + String(n).padStart(2,"0");
  const count = o => Object.keys(o || {}).length;
  function book(s) { return s.achievements ||= {}; }
  function add(s,id,n=1) {
    if (!(n > 0) || !Number.isFinite(n)) return;
    const a = book(s);
    a[id] = (a[id] || 0) + n;
  }
  function mark(s,id) { book(s)[id] = 1; }
  function mine(s,out,n,gas) {
    if (!(n > 0)) return;
    add(s,gas ? "gas" : "ore",n);
    const i = ores.findIndex(x => x+"_ore" === out);
    if (i >= 0) mark(s,key("B",i+1));
  }
  function make(s,type,out,n,kind) {
    if (!(n > 0)) return;
    if (type === "smelt") {
      const i = alloys.findIndex(x => x+"_alloy" === out);
      if (i >= 0) mark(s,key("B",i+8));
    }
    if (type === "manufacture" && D.Resources.COMPONENT[out]) mark(s,"C01");
    if (type === "booster") {
      add(s,"boosters",n);
      const i = boosters.findIndex(x => x+"_l" === out.replace(/^booster:/,""));
      if (i >= 0) mark(s,key("D",i+1));
    }
    if (kind === "equipment") {
      mark(s,"D13");
      if (D.Equipment.byId(out)?.slot === "rig") (book(s).rigs ||= {})[out] = true;
    }
    if (kind === "fuel") mark(s,"D14");
    if (kind === "ammoStack" || /^ammo_/.test(out)) mark(s,"D15");
  }
  function build(s,id) {
    mark(s,"C02");
    const i = ships.indexOf(id);
    if (i >= 0) mark(s,key("C",i+3));
    const cls = D.Ships.shipClassOf(id);
    if (cls === 5 || cls === 6) add(s,cls === 5 ? "C12" : "C13");
  }
  function scan(s,body,result,mult) {
    mark(s,"F01");
    add(s,"F20",result.drops.rep * mult);
    if (!result.success) return;
    const i = D.Archaeology.SITE_NAMES[body.band]?.indexOf(body.name) ?? -1;
    if (i >= 0 && body.band <= 4) mark(s,key("F",2+3*(body.band-1)+i));
    (book(s).bands ||= {})[body.band] = true;
  }
  function raid(s,node,P,before,dealt,taken,ammo,folded) {
    const rounds = book(s).rounds ||= {};
    const wave = s.combatWave[node] || 1;
    const r = rounds[node] ||= { full:wave === 1 && !before, damage:0, hit:false, types:{} };
    r.hit ||= taken > 0;
    r.damage += Math.max(0,dealt);
    for (const t of ["laser","cannon","missile"]) {
      if (ammo?.["ammo_"+t] > 0 || ammo?.[t] > 0) r.types[t] = true;
    }
    if (r.damage >= 1e6) mark(s,"E30");
    if (folded || wave === 20) mark(s,"E20");
    if (folded) finish(s,node,P);
  }
  function finish(s,node,P) {
    const a = book(s), r = a.rounds?.[node], i = factions.indexOf(P.faction);
    if (i >= 0) mark(s,key("E",1+3*(P.band-1)+i));
    if (r?.full) {
      if (!r.hit) mark(s,"E29");
      if (count(r.types) === 1) mark(s,({laser:"E21",cannon:"E22",missile:"E23"})[Object.keys(r.types)[0]]);
    }
    if (r) delete a.rounds[node];
  }
  function sync(s) {
    const a = book(s), t = s.tech || {}, c = s.counters || {}, res = s.res, p = {};
    const set = (id,n,target=1) => { p[id] = { value:Math.min(target,Math.floor(+n || 0)), target }; };
    for (const row of rows) set(row.id,a[row.id]);
    const members = s.members.filter(m => !m.destroyed);
    const levels = members.map(m => skills.map(k => E.Settle.levelOf(m.skills[k] || 0)));
    const best = skills.map((_,i) => Math.max(0,...levels.map(l => l[i])));
    skillIds.forEach((v,i) => { set(key("A",v),best[i],50); set(key("A",v+21),best[i],99); });
    const above = (l,v) => l.filter(x => x >= v).length;
    set("A43",above(best.slice(5,11),99),6);
    set("A44",Math.max(0,...levels.map(l => above(l,80))),5);
    set("A45",above(best,90),10); set("A46",above(best,50),12);
    set("A47",above(best.slice(5,11),80),6); set("A48",above(best,99),12);
    set("B15",a.ore,1e6); set("B16",a.ore,1e8); set("B17",a.gas>0); set("B18",a.gas,1e6);
    set("C02",a.C02 || c.builtShips > 2);
    set("C11",s.ownedBlueprints?.some(x => !D.Equipment.FREE_BLUEPRINT_KEYS.includes(x)));
    set("C12",a.C12,50); set("C13",a.C13,25);
    set("D11",a.boosters); set("D12",a.boosters,1000); set("D17",count(a.rigs)); set("D18",count(a.rigs),45);
    for (const node in s.combatClears) if (s.combatClears[node]>0) {
      const site = D.Raids.raidAt(s.starMap,node), i = factions.indexOf(site?.faction);
      if (i >= 0) set(key("E",1+3*(site.band-1)+i),1);
    }
    const raids = rows.filter(r => /^E(0[1-9]|1[0-5])$/.test(r.id) && p[r.id].value).length;
    set("E19",raids,15); set("E20",a.E20 || raids || Object.values(s.combatWave || {}).includes(20));
    const ds = D.DeathSpace.SITES.filter(x => s.dsClears?.[x.id]>0);
    set("E26",a.E26 || ds.length || count(s.dsRuns)); set("E27",ds.length);
    factions.forEach((f,i) => set("E"+(31+i),ds.some(x => x.faction===f && x.dedTier===8)));
    const cosmic = Object.entries(D.Implants.ARCH_COSMIC).filter(([id,k]) => s.implants?.[id] || res[k]>0).length;
    set("F17",[1,2,3,4].filter(i => a.bands?.[i]).length,4);
    set("F18",a.sold); set("F19",a.sold,100); set("F20",a.F20,10000); set("F21",cosmic);
    const sites = Object.values(s.sites || {}), active = Object.keys(s.sites || {}).filter(id => E.Sites.isActive(s,id)).length;
    for (const id in s.sites) {
      const i = planets.indexOf(E.Sites.planetTypeOf(s,id));
      if (i>=0) set(key("G",i+1),1);
    }
    set("G07",active,5); set("G09",a.G09,1e6); set("G10",active,8);
    set("H04",Math.max(0,...sites.map(x=>x.level || 1)),3);
    set("H05",s.base?.bodyLevel,3);
    set("H06",s.base?.ownedHullBlueprints?.length,3);
    set("H07",s.base?.modules?.installed?.length,8);
    [1e6,1e8,1e9].forEach((n,i) => set(key("I",i+1),res.credits,n));
    alloys.forEach((x,i) => set(key("I",i+4),res[x+"_alloy"],1000));
    set("I11",["ga","pt","hf","os","pm","rb"].filter(x => res[x+"_moon"]>=1).length,6);
    set("I12",["ORE","GAS","MINERAL","MOON_ORE"].reduce((sum,k) =>
      sum+Object.keys(D.Resources[k]).reduce((n,id) => n+(res[id]||0),0),0),1e6);
    set("J05",a.J05 ? 5 : t.queue?.length,5);
    set("K01",c.recruited>3); set("K07",c.delivered); set("K18",c.delivered,50);
    const reps = s.factions.map(f=>f.rep||0), revered = above(reps,12600);
    set("K08",Math.max(0,...reps),600); set("K24",Math.max(0,...reps),12600); set("K35",revered,3);
    const nodes = new Set(s.starMap.discovered).size;
    set("K11",nodes,20); set("K17",nodes,104); set("K28",nodes,207);
    const techs = above(Object.values(t.levels || {}),1);
    set("K12",techs); set("K19",techs,20); set("K14",members.length,10); set("K25",members.length,20);
    set("K15",Math.max(0,...levels.map(l => Math.min(l[0],l[2],l[3],l[11]))),40);
    set("K16",s.frontierPermit?.unlocked); set("K23",s.deepSpacePermit?.unlocked);
    set("K21",s.archBand3Success,100); set("K26",t.researchSec/3600,500);
    set("K27",[2,3,4,6].filter(n => ds.some(x => x.dedTier===n)).length,4);
    set("K31",cosmic,4); set("K32",ds.some(x => x.dedTier===10)); set("K33",ds.length,16);
    set("K34",above(Object.values(t.cycle || {}),1));
    function award(row) {
      const item = p[row.id];
      if (item.value >= item.target && !s.tech?.hourAwards?.[row.id]) {
        if (E.Tech.grantAchievementHours(s,row.id,row.hours*3600)) { s._dirty = true; s._achSrcDirty = true; }
      }
      item.done = !!s.tech?.hourAwards?.[row.id];
      if (item.done) item.value = item.target;
      return +item.done;
    }
    let done = 0;
    for (const r of rows) if (!/^J1[012]$/.test(r.id)) done += award(r);
    set("J10",done,50); set("J11",done,100);
    done += award(rows.find(r=>r.id==="J10")) + award(rows.find(r=>r.id==="J11"));
    set("J12",done,rows.length-1); award(rows.find(r=>r.id==="J12"));
    return p;
  }
  const offline = new WeakSet();
  function resume(s) { offline.add(s); }
  function wasAway(s) { return offline.delete(s); }
  const last = new WeakMap();
  function tick(s,now) {
    const elapsed = now - last.get(s);
    if (elapsed >= 0 && elapsed < 1000) return;
    last.set(s,now); sync(s);
    // 新成就授予科研工时后刷新军团精通来源（不每帧扫描 180 项）
    if (s._achSrcDirty) {
      s._achSrcDirty = false;
      const MgA = E && E.Mastery;
      if (MgA && MgA.refresh) { try { MgA.refresh(s); } catch (e) { /* ignore */ } }
    }
  }
  E.Achievements = { resume, wasAway, tick, add, mark, mine, make, build, scan, raid, finish, sync };
})(window.NSK);
