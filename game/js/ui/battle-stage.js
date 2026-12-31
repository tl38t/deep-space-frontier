(function (UI, Data) {
  "use strict";
  const hp = s => ["shield", "armor", "structure"].reduce((n,k) => n + (+s.hp?.[k] || 0), 0);
  const sound = kind => { try { window.NSK?.Core?.Audio?.playSfx?.(kind); } catch (_) {} };
  // Hull canvases stay local. Each emitter draws its original effects in ship
  // coordinates on a transparent battlefield layer, including the flight path.
  function layer(field, unit) {
    const canvas = document.createElement("canvas");
    canvas.className = "bs-shot";
    field.append(canvas);
    const ctx = canvas.getContext("2d");
    return {
      ctx, canvas, goal: {x:0,y:0},
      prepare(w,h) {
        const d = Math.min(devicePixelRatio || 1, 1.25);
        const W = Math.round(field.clientWidth*d), H = Math.round(field.clientHeight*d);
        if (!W || !H || !w || !h) return;
        if (canvas.width !== W || canvas.height !== H) { canvas.width=W; canvas.height=H; }
        ctx.setTransform(1,0,0,1,0,0);
        ctx.clearRect(0,0,W,H);
        ctx.translate(W*unit.x,H*unit.y);
        if (!unit.enemy) ctx.scale(-1,1);
        ctx.rotate(unit.angle);
        ctx.scale(unit.width*d/w, unit.height*d/h);
        ctx.translate(-w/2,-h/2);
        const t=unit.target;
        const x=t ? W*t.x + t.width*d*(t.enemy ? -.16 : .12) : W*(unit.enemy ? .2 : .8);
        const y=t ? H*t.y : H*.5;
        this.goal=ctx.getTransform().inverse().transformPoint(new DOMPoint(x,y));
        this.range=Math.hypot(this.goal.x-w/2,this.goal.y-h/2);
      },
      missileSpeed(m,dt) {
        return Math.min(this.range*1.65, Math.hypot(m.vx,m.vy)+this.range*4*dt);
      },
      arrive(p,dt,missile) {
        const x=this.goal.x-p.x, y=this.goal.y-p.y;
        let speed=Math.hypot(p.vx,p.vy);
        if (!missile) {
          speed=Math.max(speed,this.range*2.35);
          p.ang=Math.atan2(y,x);
          p.vx=Math.cos(p.ang)*speed; p.vy=Math.sin(p.ang)*speed;
        }
        if (Math.hypot(x,y)>speed*dt+5) return false;
        this.contact();
        return true;
      },
      contact() {
        if (!unit.pending) return;
        unit.pending=false;
        sound(unit.target?.values?.shield > 0 ? "shield" : "hit");
        if (unit.target?.alive) unit.target.fx?.hit?.();
      }
    };
  }

  // Band 7 uses the same hulls as the Angel T6 renderer.
  function enemyModel(d) {
    const tier=Math.min(6,Math.max(1,Number(d.band)||1));
    const faction=Number(d.band)===7?"angel":d.faction;
    const renderer={angel:UI.AngelFx,blood:UI.BloodFx,sansha:UI.SanshaFx}[faction];
    return {tier,faction,renderer,name:renderer?.nameOf?.(tier)||""};
  }

  function mount(field, initial) {
    const sky=document.createElement("canvas");
    sky.className="bs-sky";
    field.append(sky);
    let list=[], active=true, ended=false, waveKey="", disposed=false;
    function layout() {
      const w=field.clientWidth,h=field.clientHeight;
      if (!w || !h || disposed) return;
      sky.width=w*2; sky.height=h*2;
      const ctx=sky.getContext("2d");
      let seed=127;
      const rand=()=> (seed=seed*16807%2147483647)/2147483647;
      for(let i=0;i<w*1.7;i++) {
        const r=.7+Math.pow(rand(),6)*3;
        ctx.fillStyle="rgba(197,224,255,"+rand()*.7+")";
        ctx.fillRect(rand()*2*w,rand()*2*h,r,r);
      }
      ctx.strokeStyle="#89d9ff19";
      for(let r=140;r<w*1.6;r+=175) {
        ctx.beginPath(); ctx.ellipse(w,h,r,r*.44,-.16,0,Math.PI*2); ctx.stroke();
      }
      for(const u of list) {
        const n=u.count, i=u.slot, small=w<680;
        let x=.24,y=.46,size=.40,cap=1.3;
        if(n===2){ y=.22+i*.49; size=.32; cap=.88; }
        if(n===3){ x=i?.155:.287; y=[.455,.151,.769][i]; size=i?.247:.298; cap=i?.65:.79; }
        if(n>3){ const rows=Math.ceil(n/2); x=i%2?.127:.358; y=(Math.floor(i/2)+.43)/rows; size=.204; cap=1.47/rows; }
        u.x=u.enemy?1-x:x; u.y=y;
        u.width=Math.min(w*Math.min(.47,size*(small&&n<=3?1.38:1)),h*cap)*(u.enemy ? .82 : 1);
        u.height=u.width*9/16;
        Object.assign(u.el.style,{left:u.x*100+"%",top:y*100+"%",width:u.width+"px",height:u.height+"px"});
        u.tag.style.left=u.x*100+"%";
        u.tag.style.top=Math.min(h-13,h*y+u.width*(u.enemy ? .26 : .245)+7)+"px";
      }
    }
    let layoutKey="";
    function layoutIfChanged() {
      const key=list.map(u=>u.key).join("|");
      if(key!==layoutKey) { layoutKey=key; layout(); }
    }
    function release(u) {
      u.fx?.destroy?.();
      u.el.remove(); u.tag.remove(); u.beam.canvas.remove();
    }
    function create(row) {
      const el=document.createElement("div"),tag=document.createElement("span");
      el.className="bs-hull "+(row.enemy?"bs-hostile":"bs-ally");
      tag.className="bs-label";
      field.append(el,tag);
      const u={...row,el,tag,angle:0,alive:true};
      u.beam=layer(field,u);
      return u;
    }
    function attach(u) {
      const a=u.enemy?(u.modelId?UI.ShipFx.assetsFor(u.modelId):null):UI.ShipFx.assetsFor(u.shipId);
      const dir=a?.fxOptions?.fireDir;
      u.weaponStyle=a?.style || "laser";
      u.angle=u.enemy ? .469 : (a?.style==="missile" || a?.style==="cannon") ? .518 : dir ? Math.atan2(dir.y,-dir.x) : .785;
      u.el.style.setProperty("--rotation",u.angle+"rad");
      try {
        if(u.enemy) {
          const combatRenderer={missile:UI.ShipFxMissile,cannon:UI.ShipFxCannon}[a?.style];
          if(combatRenderer) {
            u.fx=combatRenderer.mount(u.el,{...a.fxOptions,mode:"attack",pointerTilt:false,tapShieldHit:false,maxDpr:1.25,mobileMaxDpr:1},u.beam);
          } else {
            const renderer=u.renderer;
            u.fx=renderer?.mount(u.el,u.tier,u.beam);
          }
        } else if(a) {
          const renderer={missile:UI.ShipFxMissile,cannon:UI.ShipFxCannon}[a.style] || UI.ShipFx;
          u.fx=renderer.mount(u.el,{...a.fxOptions,paint:u.paint,mode:"attack",pointerTilt:false,tapShieldHit:false,maxDpr:1.25,mobileMaxDpr:1},u.beam);
        }
      } catch(err) { console.warn("战场舰船载入失败",u.key,err); }
      if(!u.fx) { u.el.textContent=u.enemy?"◇":"◆"; u.el.classList.add("bs-marker"); }
    }
    function update(d) {
      if(disposed) return;
      const ships=d.snap?.ships || [];
      const {tier,faction,renderer,name}=enemyModel(d);
      const nextWave=[d.wave,d.curComp,d.bt.waves].join("/");
      const same=waveKey===nextWave;
      waveKey=nextWave; ended=d.ended;
      if(ended)field.querySelectorAll(".bs-trace").forEach(el=>el.remove());
      field.classList.toggle("tw-moving",!!d.replay&&!ended);
      const rows=d.fighters.map((m,i)=>({key:"p/"+m.id+"/"+m.shipId+"/"+(d.paints?.[m.id]||0),paint:d.paints?.[m.id]||0,shipId:m.shipId,slot:i,count:d.fighters.length,
        name:Data.Ships.shipById(m.shipId)?.name||m.name,hp:hp(m),enemy:false}));
      ships.forEach((s,i)=>rows.push({key:["e",faction,tier,i,s.id].join("/"),slot:i,count:ships.length,enemy:true,
        faction,tier,renderer,modelId:s.modelId,name:d.replay?s.role:s.modelId?s.name:(name||s.name),role:s.name,hp:hp(s),max:s.maxHp,values:s.hp,down:s.cleared}));
      const old=new Map(list.map(u=>[u.key,u]));
      list=rows.map(row=>{
        const previous=old.get(row.key);
        const wasAlive=!!(previous && previous.alive);
        const u=previous||create(row);
        old.delete(row.key);
        u.damaged=same && u.hp>row.hp;
        if(same && row.enemy && wasAlive && (row.down || row.hp<=0)) sound("destroy");
        Object.assign(u,row);
        return u;
      });
      old.forEach(release);
      layoutIfChanged();
      for(const u of list) {
        if(!u.ready) { attach(u);u.ready=true; }
        if(!same) { u.pending=false;u.target=null;u.fx?.reset?.(); }
        const alive=!u.down && u.hp>0;
        u.el.hidden=u.beam.canvas.hidden=!alive;
        u.tag.hidden=!alive;
        u.alive=alive;
        u.tag.classList.toggle("bs-locked",u.enemy && d.snap.targetIdx===u.slot);
        const number=String(u.slot+1).padStart(2,"0");
        u.tag.title=u.role ? u.name+" · "+u.role : u.name;
        u.tag.textContent=u.enemy ? number+"  "+u.name : u.name;
        u.tag.classList.toggle("bs-many",u.count>3);
        if(u.enemy) for(const k of ["shield","armor","structure"]) u.fx?.[k]?.(u.values[k]/Math.max(1,u.max[k]));
        const moving=alive&&active&&!ended;
        if(u.moving!==moving) { u.fx?.setActive?.(moving);u.moving=moving; }
      }
      // Snapshots only report damage per recipient. Never roll hits or alter targeting here.
      if(!active||ended||!same||d.replay) return;
      for(const enemy of [false,true]) {
        const victims=list.filter(v=>v.enemy!==enemy&&v.damaged&&v.alive);
        if(!victims.length) continue;
        for(const u of list.filter(v=>v.enemy===enemy&&v.alive)) {
          u.target=victims[u.slot%victims.length];u.pending=true;u.fx?.fire?.();
          sound(u.weaponStyle==="missile"?"missile":u.weaponStyle==="cannon"?"cannon":"laser");
        }
      }
    }
    const observer=new ResizeObserver(layout);
    observer.observe(field);
    update(initial);
    // 回放先开火、再扣血，最后一击也能看到弹道。
    // WebGL may reject file:// textures. Keep combat readable on poster-only hulls.
    function trace(u,v,ms) {
      const dx=(v.x-u.x)*field.clientWidth,dy=(v.y-u.y)*field.clientHeight;
      const line=document.createElement("i");
      line.className="bs-trace";
      const color=u.enemy?"#ff926e":"#85edff";
      Object.assign(line.style,{position:"absolute",pointerEvents:"none",zIndex:2,
        left:u.x*100+"%",top:u.y*100+"%",height:"2px",width:Math.hypot(dx,dy)+"px",
        transformOrigin:"left center",transform:"rotate("+Math.atan2(dy,dx)+"rad)",
        background:"white",boxShadow:"0 0 5px 2px "+color});
      field.append(line);
      const flight=line.animate([{clipPath:"inset(0 100% 0 0)"},{clipPath:"inset(0)",offset:.58},
        {clipPath:"inset(0 0 0 100%)"}],ms);
      flight.onfinish=()=>{
        line.remove();
        if(disposed||ended||!v.alive)return;
        u.beam.contact();
        v.el.animate([{filter:"brightness(2.4)"},{filter:"brightness(1)"}],ms*.55);
      };
    }
    function volley(frame,speed=1) {
      if(disposed||!active||ended)return;
      const hit=list.filter(u=>u.alive&&!u.enemy&&u.hp>hp(frame.fighters[u.slot]));
      const enemy=list.find(u=>u.enemy&&u.slot===frame.snap.targetIdx&&u.alive);
      const ally=list.find(u=>!u.enemy&&u.alive);
      for(const u of list){
        if(!u.alive)continue;
        const victim=u.enemy?(hit[u.slot%Math.max(1,hit.length)]||ally):enemy;
        if(!victim)continue;
        u.target=victim;u.pending=true;
        const fired=u.fx?.fire?.();
        if(!u.fx?.fire||fired===false||u.el.querySelector("img:not([hidden])")||(location.protocol==="file:"&&u.weaponStyle!=="carrier")){
          trace(u,victim,520/speed);
        }
        if(!u.slot)sound(u.weaponStyle==="missile"?"missile":u.weaponStyle==="cannon"?"cannon":"laser");
      }
    }
    return {update,volley,setActive(on){
      active=on;
      for(const u of list){u.moving=on&&u.alive&&!ended;u.fx?.setActive?.(u.moving)}
    },destroy(){disposed=true;observer.disconnect();list.forEach(release);list=[];sky.remove()}};
  }
  UI.BattleStage={mount,enemyModel};
})(window.NSK.UI,window.NSK.Data);
