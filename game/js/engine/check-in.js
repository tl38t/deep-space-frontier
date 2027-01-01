(function (N) {
  "use strict";
  const E=N.Engine, D=N.Data, ensure=N.Core.ensureCheckIn;
  const ships=["gale","bloodthorn","umbra"];
  const dayKey = (now=Date.now()) => Math.floor((now+28800000)/86400000);
  function status(s, now) {
    const c=ensure(s), day=dayKey(now), diff=day-c.lastClaimDay;
    const complete=c.progress===30;
    const progress=complete && diff>0 ? 0 : c.progress;
    return {day,progress,claimed:diff===0,blocked:diff<0,
      broken:diff>1 && c.lastClaimDay>=0 && progress>0,
      next:diff===0 || diff<0 ? Math.max(1,progress) : progress+1};
  }
  function receive(s,index,shipId) {
    const c=ensure(s), entry=c.pending[index];
    if (!entry) throw Error("该补给已领取");
    let msg;
    if (entry.kind==="ship") {
      if (!ships.includes(shipId)) throw Error("请选择一艘驱逐舰");
      const ship=E.Fleet.newShip(s,shipId,null);
      s.ships.push(ship);
      msg=ship.name+"已进入舰队库存";
    } else {
      if (E.Recruit.rosterOccupancy(s)>=E.Recruit.ROSTER_CAP) throw Error("名册已满，空出位置后可继续领取");
      const list=s.members.concat(s.recruit?.candidates || []);
      const m=E.State.makeMember(D,Math.random,s.base.nodeId,list.map(x=>x.name),s,null,
        list.map(x=>x.lineId).filter(Boolean),{rank:entry.kind==="rare"?2:3});
      s.members.push(m);
      msg=m.name+"已加入军团";
    }
    c.pending.splice(index,1);
    return msg;
  }
  function grant(s,r) {
    const c=ensure(s), q=r.qty;
    if (r.special) {
      if (c.special.includes(r.day)) return "已签到，本轮该奖励已领取";
      c.special.push(r.day);
    }
    switch(r.kind) {
      case "credits": s.res.credits+=q; break;
      case "fuel": E.Base.grantFuel(s,q); break;
      case "hours": E.Tech.addResearchHours(s,q*3600); break;
      case "chip": s.res.chip_unknown=(s.res.chip_unknown||0)+q; break;
      case "large": E.AdBuff.addExtractor(s,"large",q); break;
      case "points":
        E.Mastery.ensure(s);
        s.mastery.sources.checkInPts+=q;
        E.Mastery.refresh(s);
        break;
      case "relic": {
        const pool=E.Implants.allIds();
        const id=pool[Math.floor(Math.random()*pool.length)];
        const result=E.Implants.grant(s,id);
        if (result.dup) return "重复奇珍已折算为小型提取剂 ×1（5 分钟）";
        if (!result.ok) throw Error("奇珍发放失败");
        return "获得宇宙奇珍 · "+D.Implants.byId(id).name;
      }
      case "rare": case "epic": case "ship":
        c.pending.push({kind:r.kind,day:r.day,cycle:c.cycle});
        if (r.kind==="ship") return "签到成功，请选择驱逐舰";
        if (E.Recruit.rosterOccupancy(s)>=E.Recruit.ROSTER_CAP) return "名册已满，团员已暂存";
        return receive(s,c.pending.length-1);
      default: {
        if (!r.kind.startsWith("art_")) throw Error("未知奖励");
        s.archaeology ||= {};
        const a=s.archaeology.artifacts ||= {};
        a[r.kind]=(a[r.kind]||0)+q;
      }
    }
    return "获得"+r.name+" ×"+q+(r.kind==="hours"?" 小时":"");
  }
  function claim(s,mode,expectedDay,now=Date.now()) {
    const c=ensure(s), v=status(s,now);
    if (expectedDay!==v.day) throw Error("日期已变化，请重新签到");
    if (v.blocked || v.claimed) throw Error(v.blocked?"请检查设备时间":"今天已签到");
    if (v.broken && mode!=="restart" && mode!=="resume") throw Error("请选择复连或重新开始");
    if (!v.broken && mode!=="normal") throw Error("签到进度已变化，请重新确认");
    if (c.progress===30) { c.progress=0; c.cycle++; c.special=[]; }
    if (mode==="restart") c.progress=0;
    const msg=grant(s,D.CheckIn[c.progress]);
    c.progress++;
    c.total++;
    c.lastClaimDay=v.day;
    return msg;
  }
  E.CheckIn={status,claim,receive,ships,dayKey};
})(window.NSK);
