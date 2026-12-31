/* 小队试炼只在副本上结算。沿用据点的逐敌齐射和分层维修。 */
(function () {
  const {Data:D, Engine:E, Core} = window.NSK;
  const C=E.Combat, node='tower-trial';
  const tiers={2:['gale','bloodthorn','umbra'],3:['thunder','crimson','nether']};
  const builds=[
    {weapon:'laser',repair:'armor',capacity:'shield',label:'激光 · 盾修'},
    {weapon:'missile',repair:'armor',capacity:'armor',label:'导弹 · 甲修'},
    {weapon:'cannon',repair:'structure',capacity:'structure',label:'火炮 · 结构修'}
  ];
  const endgame={2:[.22,.321],3:[.22,.99]};
  const profile={2:[1,1.70],3:[1,5.40]};
  // 环境持续五层。首领规则按轮首存活情况计算，击沉后下一轮解除。
  const rules={
    2:[
      ['高速巡弋','敌方全体闪避 +12，优先提高命中。',{dodgeBonus:12}],
      ['火控中继','领舰存活时，僚舰伤害 +35%。先击沉标记的领舰。',{auraDamage:1.35}],
      ['相位重构','每 3 轮存活敌舰各恢复 8% 总耐久。优先击沉残血目标。',{bossHealEvery:3,bossHealPct:.08}],
      ['交叉火网','轮首每有一艘精英存活，敌方全队伤害 +16%。优先索敌精英。',{}],
      ['脉冲星带','偶数轮我方齐射伤害降低 20%。首轮优先击沉高威胁目标。',{}],
      ['深域静默','我方维修量降低 55%。每逢第 3 轮，敌方全队伤害 +25%。',{repairSuppr:.55}]
    ],
    3:[
      ['负伤反击','单舰耐久低于 40% 时，自身伤害 +25%。',{enrageAt:.4,enrageMul:1.25}],
      ['维修干扰','我方维修量降低 15%。',{repairSuppr:.15}],
      ['战地抢修','每 2 轮存活敌舰各恢复 6% 总耐久，集中火力尽快减员。',{bossHealEvery:2,bossHealPct:.06}],
      ['破甲战线','轮首主目标护盾耗尽后，我方本轮齐射伤害 +15%。敌方精英伤害 +25%。',{}],
      ['殉战誓约','敌方每损失一艘舰，余舰从下一轮起伤害 +6%，最多 +36%。先处理重火力。',{}],
      ['深域封锁','我方维修量降低 60%。敌舰耐久低于 50% 时自身伤害 +20%。',{repairSuppr:.6,enrageAt:.5,enrageMul:1.2}]
    ]
  };
  const bosses={
    2:[
      ['紧急跃迁','首轮锁定指挥官时，我方齐射伤害降低 30%。可先清侦察兵。'],
      ['同步锁定','第 2 轮起，指挥官每轮伤害再增 20%，最多 +80%。'],
      ['偏转屏障','精英在场时，锁定首领的齐射伤害降低 35%。先拆精英。'],
      ['轨道炮','每 3 轮首领伤害翻倍。可抢先击沉首领，阻止蓄力。'],
      ['信标引导','首领在场时普通舰伤害 +45%，精英不受益。'],
      ['跃迁掩护','首领在场时，奇数轮锁定首领、偶数轮锁定僚舰，齐射伤害降低 25%。']
    ],
    3:[
      ['传火','主教在场时，侍僧伤害 +30%。'],
      ['献祭','每损失一艘护航舰，首领从下一轮起伤害 +20%。'],
      ['圣礼护卫','首领在场时，锁定精英的齐射伤害降低 40%。优先突破首领。'],
      ['血债','轮首首领耐久不足一半时，全部僚舰伤害 +50%。尽快完成击杀。'],
      ['铁幕','普通舰在场时首领受到的定向齐射伤害降低 25%。可先清普通舰。'],
      ['终末审判','首领在场时，每有一艘精英存活，首领伤害 +15%。优先精英可削弱审判。']
    ]
  };
  function roundEffects(cls,f,fleet,events){
    let base;
    return (round,list,target,ledger)=>{
      const alive=list.map(C.enemyAlive);
      const count=kind=>fleet.ships.filter((x,i)=>alive[i]&&x.kind===kind).length;
      const elite=count('elite'),lost=alive.filter(x=>!x).length;
      const band=Math.ceil(f/5),boss=fleet.bossRule&&alive[0];
      const energy=list[0].hp.reduce((a,b)=>a+b,0)/fleet.ships[0].total;
      const hitsBoss=target===0,kind=fleet.ships[target].kind;
      let outgoing=1,all=1,chief=1,escort=1,normal=1,priority=1;
      let environmentDamage=1;
      if(cls===2){
        if(band===4)all+=elite*.16;
        if(band===5&&round%2===0)outgoing*=.8;
        if(band===6&&round%3===0)all*=1.25;
        environmentDamage=outgoing;
        if(boss)switch(f){
          case 5: if(round===1&&hitsBoss)outgoing*=.7;break;
          case 10: chief+=Math.min(4,round-1)*.2;break;
          case 15: if(elite&&hitsBoss)outgoing*=.65;break;
          case 20: if(round%3===0)chief=2;break;
          case 25: normal=1.45;break;
          case 30: if(hitsBoss===(round%2===1))outgoing*=.75;break;
        }
      }else{
        if(band===4){priority=1.25;if(list[target].hp[0]<=0)outgoing*=1.15}
        if(band===5)all+=Math.min(lost,6)*.06;
        environmentDamage=outgoing;
        if(boss)switch(f){
          case 5: normal=1.3;break;
          case 10: chief+=lost*.2;break;
          case 15: if(kind==='elite')outgoing*=.6;break;
          case 20: if(energy<.5)escort=1.5;break;
          case 25: if(count('normal')&&hitsBoss)outgoing*=.75;break;
          case 30: chief+=elite*.15;break;
        }
      }
      if(boss&&(chief!==1||escort!==1||normal!==1||outgoing!==environmentDamage)&&!events.length)events.push(round);
      if(!base)base=ledger.units.map(u=>u.dpsOf.slice());
      ledger.units.forEach((u,i)=>fleet.ships.forEach((ship,j)=>{
        const mult=ship.kind==='boss'?chief:escort*(ship.kind==='normal'?normal:priority);
        u.dpsOf[j]=base[i][j]*all*mult;
      }));
      return outgoing;
    };
  }
  function stage(cls,f){
    if(!tiers[cls] || !Number.isInteger(f) || f<1 || f>30) throw Error('无效战区');
    const band=Math.ceil(f/5);
    const faction=cls===2?'angel':'blood';
    // 每行依次为普通、精英、首领数量，固定敌军，不读取玩家人数。
    const counts=[
      [3,0,0],[4,0,0],[3,1,0],[4,1,0],[2,0,1],
      [4,0,0],[4,1,0],[5,1,0],[4,2,0],[2,2,1],
      [4,1,0],[5,1,0],[4,2,0],[5,2,0],[3,3,1],
      [5,1,0],[5,2,0],[6,2,0],[6,3,0],[5,3,1],
      [5,2,0],[6,2,0],[6,3,0],[7,3,0],[5,3,1],
      [5,3,0],[6,3,0],[7,3,0],[7,4,0],[5,4,1]
    ][f-1];
    // 巡洋战域偏重精英，驱逐战域偏重普通舰。
    if(cls===3&&f!==30&&counts[0]>=3){
      counts[0]-=2;counts[1]++;
    }
    const raw=D.Pirates.fleetFor(band,faction,'2_normal_1_elite');
    const boss=D.Pirates.fleetFor(band,faction,'boss').ships[0];
    const roster=[boss,...raw.ships];
    raw.ships=['boss','normal','elite'].flatMap((kind,k)=>
      Array.from({length:counts[[2,0,1][k]]},(_,i)=>{
        const x=roster.find(ship=>ship.kind===kind);
        return {...x,id:x.id+'_'+i};
      }));
    const [name,description,baseEffect]=rules[cls][band-1];
    const effect=f===30?{...baseEffect,repairSuppr:.85}:baseEffect;
    const desc=f===30?description.replace(/(55|60)%/,'85%')+' 终战减伤效果 ×2.8，上限 50%。建议每舰装损管。':description;
    const bossRule=f%5===0?bosses[cls][band-1]:null;
    const leader=raw.ships.findIndex(x=>x.kind!=='normal');
    const lead=Math.max(0,leader);
    const ships=raw.ships.map((x,i)=>{
      if(f>20)x={...x,auraDamage:0};
      if(effect.dodgeBonus)return {...x,dodge:x.dodge+effect.dodgeBonus};
      if(effect.auraDamage && i!==lead)return x;
      return {...x,...effect};
    });
    const [hp,dmg]=profile[cls];
    const progress=(f-1)/19;
    const trial={...raw,ships,faction,bossRule,side:cls===2?'苍穹劫团':'赤誓教团',
      buff:{name,desc,from:band*5-4,to:band*5,leader:effect.auraDamage?lead:-1}};
    if(f>20){
      const [health,fire]=endgame[cls];
      if(f<30){
        // 以整队总量过渡，避免跨档时因舰数变化导致难度骤降。
        const base=D.Pirates.scaleFleet(trial,{hp:1,dmg:1,dodge:1});
        const targetHp=(cls===2?149310:145593)+(f-20)*4500;
        const targetFire=(cls===2?13500:(f>=26?30500:37200))*(1+(f-21)*.016);
        return D.Pirates.scaleFleet(trial,{hp:targetHp/base.totalHp,dmg:targetFire/base.dps,dodge:1});
      }
      return D.Pirates.scaleFleet(trial,{hp:health,dmg:fire,dodge:1});
    }
    return D.Pirates.scaleFleet(trial,{hp:hp**progress,dmg:f===20?(cls===2?1.52:4.7):dmg**progress,dodge:1});
  }
  function fitItems(route){
    const b=builds[route];
    return {high:'ded_precursor_10_weapon_'+b.weapon+'_supervisor',mid:'ded_precursor_10_repair_shield_supervisor',low:'ded_precursor_10_repair_'+b.repair+'_supervisor',rig:'rig_'+b.capacity+'_capacity_v'};
  }
  function loadout(cls,route,kit){
    const slots=D.Ships.slotLayout(tiers[cls][route]);
    const items=fitItems(route);
    if(kit!=='precursor'){
      items.high='ded_'+['angel','blood','sansha'][route]+'_8_weapon_'+builds[route].weapon+'_supervisor';
      items.mid='ded_angel_8_repair_shield_supervisor';
      items.low=route===2?'ded_sansha_8_repair_structure_supervisor':'ded_blood_8_repair_armor_supervisor';
    }
    const fit={};
    for(const k in items)fit[k]=Array(slots[k]).fill(items[k]);
    if(kit==='dc')fit.mid[0]='angel_damage_control';
    return fit;
  }
  function reference(s,cls,level,hull,route,i,kit){
    const m={...s.members[0],id:"trial_"+i}, id=tiers[cls][route];
    const ship={id:'trial_'+i,memberId:m.id};
    s.ships.push(ship);
    Object.assign(m,{shipUid:ship.id,pendingHull:false,destroyed:false,mods:{},skills:{}});

    ship.shipId=m.shipId=id;
    ship.enhancementLevel=hull;
    const b=builds[route];
    for(const k of [C.SKILL_OF_WEAPON[b.weapon],'defense','capacitor','piloting'])m.skills[k]=E.State.xpAtLevel(100);
    const items=loadout(cls,route,kit);
    m.fitted=ship.fitted={};
    for(const k in items)m.fitted[k]=items[k].map(item=>Core.EquipInstances.create(s,item,[],level));
    return m;
  }
  function run(source,cls,f,memberId,mode='formation',level=10,hull=10,route=0,seed=206100+f,formation='standard',kit=f>20?'dc':'precursor',replay=null){
    const s=JSON.parse(JSON.stringify(source));
    const demo=memberId==null;
    const ids=[].concat(demo?route:memberId);
    if(!ids.length||ids.length>3||(!demo&&ids.length>E.Tech.squadCapacity(s)))throw Error('超出小队科技容量');
    if(!demo&&new Set(ids).size!==ids.length)throw Error('不能重复选择同一成员');
    if(demo)s.ships=[];
    // 正式舰船装配保存在船实例上，JSON 副本不会保留驾驶员的 fitted 访问器。
    else for(const m of s.members){
      const ship=s.ships.find(x=>x.id===m.shipUid);
      if(ship?.fitted)m.fitted=ship.fitted;
    }
    const team=ids.map((id,i)=>demo?reference(s,cls,level,hull,id,i,Array.isArray(kit)?kit[i]:kit):s.members.find(x=>x.id===id));
    if(team.some(m=>!m||m.destroyed||m.pendingHull||!m.shipUid||D.Ships.shipClassOf(m.shipId)!==cls)||new Set(team.map(m=>m.shipUid)).size!==ids.length)throw Error('请选择不同的同舰级在役舰船');
    if(demo)s.members=team;
    for(const x of s.members)x.assignment=null;
    s.combatFormations={...s.combatFormations,[node]:formation};
    for(const m of team){
      m.assignment={type:'combat',nodeId:node};
      m.hp=D.Ships.maxHpOf(m,s);
    }
    const fleet=stage(cls,f);
    const P=C.prepareNode(s,node,null,{fleet,band:Math.ceil(f/5),faction:fleet.faction,noLoot:true});
    // 终战深域力场放大现有减伤，仍受战斗内核 50% 上限约束。
    if(f===30)for(const u of P.units)u.red=Math.min(C.DMG_RED_CAP,u.red*2.8);
    // 与据点派遣、战斗内核一致：全队合计至少一件输出武装（装配武器或攻击无人机），
    // 不逐船要求输出 —— 辅助无人机船可以在 2/3 艘编队里提供维修、干扰与增益。
    if(!P?.weapons.length)throw Error('编队没有输出武装，无法开火');
    if(!C.targetModeUnlockedFor(s,node,mode))mode='formation';
    const stock=Object.fromEntries(C.AMMO_TYPES.map(t=>[C.AMMO_OF[t],1e7]));
    const events=[];
    const effects=roundEffects(cls,f,fleet,events);
    // 只为画面复制回合快照，回放不进入成绩、存档或战斗随机序列。
    function capture(enemies,ledger,targetIdx,sec){
      const fighters=ledger.units.map(u=>({id:u.id,shipId:u.shipId,name:u.name,hp:{...u.hp},maxHp:{...u.caps}}));
      const ships=enemies.map((e,i)=>{
        const def=P.fleet.ships[i];
        const [shield,armor,structure]=e.hp;
        return {id:def.id,name:def.name,role:({boss:"首领",elite:"精英",normal:"护卫"})[def.kind]||def.name,hp:{shield,armor,structure},maxHp:def.maxHp,cleared:!C.enemyAlive(e)};
      });
      replay.push({fighters,snap:{ships,targetIdx},sec});
    }
    const onRound=replay?(round,list,target,ledger)=>{
      capture(list,ledger,target,(round-1)*C.ROUND_SEC);
      return effects(round,list,target,ledger);
    }:effects;
    const r=C.volleyEnemies(P,C.enemiesFromFleet(P.fleet),stock,300,mode,{trial:true,onRound,random:Core.makeRng(seed)});
    if(replay)capture(r.next,r.ledger,-1,r.fireSec);
    const left=C.enemiesAliveCount(r.next);
    const sum=h=>C.LAYER_ORDER.reduce((v,k)=>v+h[k],0);
    const maxHp=team.reduce((v,m)=>v+sum(m.hp),0);
    const alive=r.ledger.units.filter(u=>u.alive);
    const life=alive.reduce((v,u)=>v+sum(u.hp),0)/maxHp;
    return {bossRound:events[0]||0,maxHp,alive:alive.length,win:!left&&!r.wiped,left,life,sec:r.fireSec,ship:team.map(m=>D.Ships.shipById(m.shipId).name).join(' / '),mode};
  }
  function firstReward(z,f){
    const cruiser=z===3,amount=(a,b)=>cruiser?b:a;
    const hull=cruiser?'巡洋舰':'驱逐舰';
    const title=cruiser?'巡洋统帅':'驱逐先锋';
    const [kind,q]=f<5?['credits',amount(50000,100000)]:
      f===5?['hours',amount(6,12)]:f<10?['chip',amount(3,5)]:
      f===10?['points',amount(1,2)]:f<15?['credits',amount(150000,300000)]:
      f===15?['ship',1]:f<20?['hours',amount(4,8)]:
      f===20?['gear',amount(1,2)]:f<25?['chip',amount(10,15)]:
      f===25?['relic',amount(1,2)]:f<30?['hours',amount(12,24)]:['paint',1];
    const label={credits:q/10000+' 万星币',hours:'科研工时 '+q+' 小时',chip:'潜能芯片 ×'+q,
      points:'精通点 ×'+q,ship:'混血'+hull+'三选一',gear:hull+'势力装备自选 ×'+q,
      relic:'随机宇宙奇珍 ×'+q,paint:'专属涂装三选一 ＋ 称号「'+title+'」'}[kind];
    return {kind,q,label,title};
  }
  E.Tower={firstReward,run,stage,profile,builds,tiers,fitItems,loadout,endgame};
})();
