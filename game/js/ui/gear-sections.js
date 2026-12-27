(function (N) {
  "use strict";
  const titles = {0:"常规装备",2:"2/10 · 试制型",3:"3/10 · 强化型",4:"4/10 · 精锐型",6:"6/10 · A 型",8:"8/10 · X 型",10:"10/10 · Ω 型"};
  const tier = eq => eq?.signature ? 10 : eq?.deathspaceTier || 0;
  const storageKey = "nsk_gear_sections_v1";
  let prefs;
  function preferences() {
    if (!prefs) {
      try { prefs = JSON.parse(N.Core.Storage.getItem(storageKey)) || {}; } catch { prefs = {}; }
    }
    return prefs;
  }
  function sections(rows, get, render, scope, grid = "") {
    const buckets = new Map();
    for (const row of rows) {
      const t = tier(get(row));
      if (!buckets.has(t)) buckets.set(t, []);
      buckets.get(t).push(row);
    }
    return [...buckets.keys()].sort((a,b)=>a-b).map(t => {
      const items = buckets.get(t);
      const family = e => e.id.replace(/_supervisor$/, "");
      if (!t && scope==="make") {
        const rank = e => ({laser:1, missile:2, cannon:3, shield:4, armor:5, structure:6})[e.combat?.weaponType || e.combat?.target] || 7;
        items.sort((a,b)=>rank(get(a))-rank(get(b)) || get(a).level-get(b).level);
      }
      if (t) items.sort((a,b)=>{
        const x=get(a), y=get(b);
        return family(x).localeCompare(family(y)) || x.id.length-y.id.length;
      });
      const cards = items.map(render).join("");
      const inner = '<div class="gs-items '+grid+'">'+cards+'</div>';
      if (!t && buckets.size===1 && scope!=="make") return grid ? inner : cards;
      const key = scope+"-"+t;
      const open = preferences()[key] ?? (scope!=="make" || t<=2 || buckets.size===1);
      return '<details class="gs gs-'+t+'" data-section="'+key+'"'+(open?' open':'')+'>'+
        '<summary><span>'+titles[t]+'</span><small>'+items.length+' 件</small></summary>'+inner+'</details>';
    }).join("");
  }
  if (typeof document !== "undefined") document.addEventListener("click", ev=>{
    const summary = ev.target.closest?.("details.gs > summary");
    if (!summary) return;
    ev.preventDefault();
    const group=summary.parentElement;
    group.open=!group.open;
    preferences()[group.dataset.section]=group.open;
    try { N.Core.Storage.setItem(storageKey,JSON.stringify(prefs)); } catch {}
  },true);
  N.UI=N.UI||{};
  N.UI.GearSections={sections,tier,titles};
})(window.NSK);
