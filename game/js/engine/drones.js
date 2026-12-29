(function (root) {
  "use strict";
  const {Data, Engine} = root.NSK;
  // 编队随实体舰船保存。未装配的无人机沿用制造车间的库存。
  function capacity(ship) {
    return Data.Ships.shipById(ship?.shipId)?.linkMbps || 0;
  }
  function limit(ship,eq) {
    if (!eq?.drone || Data.Ships.shipClassOf(ship?.shipId) < eq.drone.minClass) return 0;
    return Math.floor(capacity(ship)/eq.drone.mbps);
  }
  function wing(ship) {
    const w = ship?.droneWing;
    if (!w || !Number.isSafeInteger(w.count) || w.count < 1) return null;
    const eq = Data.Equipment.byId(w.id);
    if (!eq?.drone || w.count > limit(ship,eq)) return null;
    return { ...eq.drone, id:eq.id, name:eq.name, count:w.count, used:w.count*eq.drone.mbps };
  }
  function active(state, member) {
    if (!member?.shipUid) return null;
    const ship = state?.ships?.find(s => s.id === member.shipUid);
    return ship && ship.shipId === member.shipId && ship.memberId === member.id ? wing(ship) : null;
  }
  function deploy(state, uid, id, count) {
    const ship = state?.ships?.find(s => s.id === uid);
    const eq = Data.Equipment.byId(id);
    if (!ship || !eq?.drone || !Number.isSafeInteger(count) || count < 0)
      return {ok:false,err:"无效编队"};
    if (count && !limit(ship,eq)) return {ok:false,err:"该舰级不能部署此规格无人机"};
    if (count*eq.drone.mbps > capacity(ship)) return {ok:false,err:"通信链路带宽不足"};
    const old = wing(ship);
    const stock = state.equipment ||= {};
    const available = (stock[id] || 0) + (old?.id === id ? old.count : 0);
    if (available < count) return {ok:false,err:"库存不足，请到制造车间制造无人机"};
    if (old) stock[old.id] = (stock[old.id] || 0) + old.count;
    if (count) {
      stock[id] -= count;
      if (!stock[id]) delete stock[id];
      ship.droneWing = {id,count};
    } else delete ship.droneWing;
    return {ok:true};
  }
  Engine.Drones = {capacity,limit,wing,active,deploy};
})(window);
