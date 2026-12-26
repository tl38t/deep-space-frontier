(function (N) {
  const items = {
    credits:["星币","top-resources/credits"], fuel:["燃料","top-resources/fuel"],
    hours:["科研工时",""], chip:["未知的潜能芯片","chips/chip_unknown"],
    large:["大型提取剂","boosters/反应加速介质·传奇-reaction-acceleration-medium-legendary"],
    rare:["随机稀有团员","../portraits/npc/pilot/pilot_v1"],
    epic:["随机史诗团员","../portraits/npc/actress/actress_v1"],
    ship:["混血驱逐舰三选一","ship-blueprints/疾风级蓝图-gale-blueprint"],
    points:["精通点",""], relic:["随机宇宙奇珍","cosmic/cosmic_primordium"]
  };
  for (const tier of ["i","ii","iii","iv"]) {
    items["art_"+tier+"_calib"] = ["校准基体 "+tier.toUpperCase()+" 型","archaeology-artifacts/art_"+tier+"_calib"];
  }
  N.Data.CheckIn = [
    ["credits",30000],["fuel",1000],["hours",2],["chip",3],["art_i_calib",5],
    ["credits",50000],["rare",1],["fuel",2000],["hours",3],["points",1],
    ["chip",5],["art_ii_calib",5],["large",3],["ship",1],["fuel",3000],
    ["credits",100000],["hours",4],["art_iii_calib",6],["chip",8],["points",1],
    ["epic",1],["fuel",5000],["large",5],["hours",6],["art_iv_calib",6],
    ["chip",10],["credits",200000],["points",2],["relic",1],["hours",12]
  ].map(([kind,qty],i) => ({
    day:i+1,kind,qty,name:items[kind][0],icon:items[kind][1],
    special:["rare","epic","ship","points","relic"].includes(kind)
  }));
})(window.NSK);
