(function(NSK){
'use strict';
const names=['原厂','极夜','赤焰','暗星君临'];
const shop=NSK.Engine.FactionShop;
const designs=shop.liveries;
for(const x of designs)names[x.id]=x.name;
function special(s,shipId){return designs.find(x=>x.ships.includes(shipId)&&s.towerRewards?.liveries?.[x.id]===true)?.id||0}
function preview(x,which=0){
  const shipId=x.ships[which];
  if(shipId)NSK.UI.FleetFx.open({shipId,name:NSK.Data.Ships.shipById(shipId).name,paint:x.id,preview:true});
}
function offer(s,x,pending){
  const reason=shop.liveryQuote(s,x.id,x.store),price=x.price+(x.store?' 功勋':' 勋章');
  const prefix=x.store?'shopRwPaint:':'tower:design:';
  const button=(key,label)=>'<button type="button" data-act="'+prefix+key+':'+x.id+'">'+label+'</button>';
  return '<section class="paint-offer" style="--accent:'+x.color+'"><img loading="lazy" src="assets/ships/paint-preview/series-'+x.id+'.jpg" alt="">'+
    '<div><b>'+x.name+'</b><small>'+x.desc+'</small><div class="paint-fit">'+x.ships.map((k,i)=>button('try'+i,'试穿 · '+NSK.Data.Ships.shipById(k).name)).join('')+'</div>'+
    '<footer><strong>'+price+'</strong>'+(reason?'<span>'+reason+'</span>':pending?button('ok','确认兑换')+button('cancel','取消'):button('buy','兑换'))+'</footer></div></section>';
}
function unlocked(s,shipId){
  const D=NSK.Data.Ships,z=D.shipClassOf(shipId);
  if(z===4)return special(s,shipId);
  if(![2,3].includes(z)||!['shield_laser','armor_missile','structure_cannon'].includes(D.shipLineOf(shipId)))return 0;
  const n=s.towerRewards?.skins?.[z];
  return [1,2,3].includes(n)?n:(collection(s,z)[0]||special(s,shipId));
}
function collection(s,z){
  const first=s.towerRewards?.skins?.[z];

  return [1,2,3].filter(n=>n===first||s.towerRewards?.paints?.[z]?.[n]===true);
}
function available(s,shipId){
  if(!unlocked(s,shipId))return [];
  const z=NSK.Data.Ships.shipClassOf(shipId),extra=special(s,shipId);
  return [...(z===4?[]:collection(s,z)),...(extra?[extra]:[])];
}
function current(s,ship){
  if(!ship||ship.factoryPaint)return 0;
  if(ship.paintId&&available(s,ship.shipId).includes(ship.paintId))return ship.paintId;
  const base=unlocked(s,ship.shipId);
  return base<=3?base:0;
}
// Hull-local masks stay registered while the model rolls and recoils.
function seriesMaterial({id,color}){
  const base=['132e65','fff1d2','ba5323','195675','10142a','241a23','efecff','271c16','31191b'][id-4];
  const rgb=hex=>'vec3('+hex.match(/../g).map(v=>(parseInt(v,16)/255).toFixed(3)).join(',')+')';
  const mask={
    4:'smoothstep(.77,.81,cos(a*51.))',
    5:'max(step(.95,cos(a*43.)),step(.97,cos(b*29.)))',
    6:'step(.5,fract(a*17.))*step(.25,cos(b*38.))',
    7:'pow(.5+.5*cos(uv.y*240.-uTime*5.),6.)',
    8:'step(.78,fract(sin(floor(a*64.)*41.)*827.+b*3.-uTime*.52))',
    9:'1.-smoothstep(.012,.017,abs(abs(b)-.065))',
    10:'pow(.5+.5*cos(a*30.+b*12.),3.)',
    11:'max(step(.76,cos(a*35.)),step(.985,cos(b*54.)))',
    12:'1.-smoothstep(.025,.14,abs(sin(a*41.+sin(b*69.))+.56*sin(b*36.+sin(a*92.))))'
  }[id];
  return `
vec3 plume=${rgb(color.slice(1))};
{
  vec2 pos=uv-vec2(.5);
  float a=dot(pos,vec2(.79,-.61)), b=dot(pos,vec2(.61,.79));
  float y=dot(col,vec3(.299,.587,.114));
  float pulse=.72+.28*cos(a*21.-uTime*3.);
  vec3 plate=${rgb(base)};
  vec3 accent=plume;
  ${id===10?'accent=.62+.38*cos(a*13.+uTime+vec3(0.,2.1,4.2));plate=mix(plate,accent,.52);':''}
  ${id===4?'if(abs(b)<.024)plate=vec3(.91,.96,1.);':''}
  ${id===6?'if(cos(b*38.)>.25)plate=vec3(.09);':''}
  float mark=${mask};
  float light=max(smoothstep(.18,.49,max(col.b-col.r,col.r-col.b)),mark);
  col=plate*(.08+1.32*y)+vec3(.35*y*y)+accent*light*(.16+y)*pulse;
}`;
}
function fragment(src,id,laser){
  const design=designs.find(x=>x.id===id);
  if(!design&&![1,2,3].includes(id))return src;
  const paint=design?seriesMaterial(design):`
vec3 plume=vec3(.20,.68,1.);
if(uPaint>.5){
  float y=dot(col,vec3(.299,.587,.114));
  float lit=smoothstep(.22,.62,y);
  float cyan=smoothstep(.055,.20,col.b-col.r)*smoothstep(.035,.18,col.g-col.r);
  float brass=smoothstep(.035,.14,col.r-col.b);
  vec3 armor=vec3(.19,.28,.40),rim=vec3(.66,.83,.97);
  plume=vec3(.24,.87,1.);
  if(uPaint>1.5){
    armor=vec3(.92,.094,.084);rim=vec3(1.,.61,.21);plume=vec3(1.,.31,.04);
  }
  if(uPaint>2.5){
    armor=vec3(.17,.18,.23);rim=vec3(1.,.73,.26);plume=vec3(1.,.63,.15);
  }
  vec2 panel=vec2(uv.x*960.,uv.y*540.);
  float axis=panel.x*.618+panel.y*.786;
  float stripe=1.-smoothstep(2.,3.,abs(axis-456.));
  float trim=max(brass,lit*stripe);
  vec3 paint=armor*y+vec3(.48)*smoothstep(.82,1.,y);
  col=mix(col,paint,lit);
  col=mix(col,rim*(.25+1.15*y),trim);
  if(uPaint>2.5){
    float wave=.5+.5*cos(uTime*2.7-uv.x*19.+uv.y*12.);
    col+=rim*trim*wave*.54;
  }
  col=mix(col,plume*(y*1.35+.14),cyan);
}`.replaceAll('uPaint',id+'.0');
  if(laser)return src.replace('vec3 col = baseColor.rgb;', 'vec3 col = baseColor.rgb;'+paint)
    .replace('vec3(0.20, 0.68, 1.0) * thrustFx','plume * thrustFx')
    .replace('vec3(0.32, 0.78, 1.0) * bowGlow','plume * bowGlow');
  return src.replace('vec3 base = col.rgb',paint.replace(/\bcol\b/g,'col.rgb')+'\n  vec3 base = col.rgb');
}
function signature(c,id,t,anchor,h,roll){
  if(!id||t<0||t>=3.8)return;
  const {sin,cos,PI}=Math,tau=PI*2, power=Math.min(1,t*3,(3.8-t)*1.6);
  c.save();c.translate(anchor.x,anchor.y);c.rotate(-.676-roll);c.scale(h/550,h/550);
  c.globalCompositeOperation='lighter';c.lineCap='round';
  function stroke(col,alpha,width,path){
    c.globalAlpha=power*alpha;c.lineWidth=width;c.strokeStyle=col;c.beginPath();path();c.stroke();
  }
  function star(x,y,r,col,a){
    const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'white');g.addColorStop(.16,col);g.addColorStop(1,'transparent');
    c.globalAlpha=a*power;c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
  }
  function arc(x,y,rx,ry,start,len,col,a,w){
    stroke(col,a,w,()=>c.ellipse(x,y,rx,ry,0,start,start+len));
  }
  if(id===1){
    // 沿舰身向舰艏推进的离子波，背面的半环在舰体外缘消失。
    for(let n=0;n<3;n++){
      const p=(t*.51+n/3)%1,x=200-p*486,r=95+55*sin(p*PI),a=sin(p*PI);
      for(const sign of [-1,1]){
        const end=sign*1.35;
        arc(x,0,r*.36,r,end-.67,1.34,'#26bcff',a*.24,9);
        arc(x,0,r*.36,r,end-.67,1.34,'#93efff',a,1.8);
        star(x+cos(end)*r*.36,sin(end)*r,17,'#2fbaff',a);
      }
    }
    for(const s of [-1,1]){
      const draw=()=>{for(let k=0;k<=64;k++){
        const p=k/64,x=198-460*p,y=s*(41+83*sin(PI*p)+sin(18*p-t*5)*11+sin(54*p+t*4)*4+sin(k*12.23+Math.floor(t*14))*6);
        if(k)c.lineTo(x,y);else c.moveTo(x,y)
      }};
      stroke('#008bff',.24,10,draw);stroke('#87faff',.86,1.8,draw)
    }
  }else if(id===2){
    for(const s of [-1,1]){
      const x=184,y=s*37;
      for(let j=0;j<20;j++){
        const p=j/20;
        stroke(j<12?'#ff3a06':'#ffaf29',.16,4,()=>{
          c.moveTo(x,y);c.bezierCurveTo(235,y+s*65*p,284,y+s*(50+24*sin(9*t+p*4)),309+18*sin(t*12+p*5)-p*85,y+s*(10+51*p))
        })
      }
      star(x+24,y,51,'#ff6308',.8);
      for(let i=1;i<=53;i++){
        const p=(i*.618+t*(.4+.22*cos(i)))%1,xx=-205+540*p,yy=s*(52+sin(p*PI)*(65+31*sin(i*7))+p*85*sin(i*18)+12*sin(i+t*2));
        stroke(i%3?'#ff6c21':'#ffc060',sin(p*PI),1+i%3,()=>{c.moveTo(xx,yy);c.lineTo(xx+5+i%17,yy+sin(i)*3)})
      }
    }
    for(let n=0;n<3;n++){
      const p=(t*1.1+n/3)%1;
      arc(208+133*p,0,17+p*24,42+48*p,-1.23,2.46,'#ff9b36',1-p,3)
    }
  }else{
    c.translate(88,0);
    for(let k=0;k<2;k++){
      c.save();c.rotate(k?.32:-.24);
      const rx=k?106:73,ry=k?165:151;
      arc(0,0,rx,ry,0,tau,'#ffb326',.19,7);
      arc(0,0,rx,ry,0,tau,'#ffc44d',.79,1.3);
      for(let i=0;i<12;i++){
        const a=i*tau/12+t*(k?.64:-.78);
        arc(0,0,rx+6,ry+6,a,.31,'#ffcc5e',.85,3);
        if(i%3===0){
          const x=rx*cos(a),y=ry*sin(a);
          star(x,y,23,'#ffaf26',.8);
          stroke('#fff4ab',.96,2,()=>{c.moveTo(x-6,y);c.lineTo(x,y-11);c.lineTo(x+6,y);c.lineTo(x,y+11);c.closePath()});
        }
      }c.restore()
    }
    for(let i=0;i<42;i++){
      const a=i*2.4+t*.38,r=165+34*sin(i*7+t);
      star(cos(a)*r*.8,sin(a)*r,3+i%5,'#ffbe41',.6+.35*sin(t*4+i))
    }
    star(-37,0,44,'#ffa917',.5+.32*sin(t*5));
  }
  c.restore();
}

function barrier(c,id,t,anchor,h,roll){
  if(t<0||t>1.8)return;
  const {sin,cos,PI,exp,min,max}=Math,tau=2*PI;
  const color=['','#54ddff','#ff4918','#ffcb52'][id],light=['','#ccfcff','#ffbd5b','#fff5bd'][id];
  const fade=min(1,t*18,(1.8-t)*2),u=max(0,t-.16);
  c.save();c.translate(anchor.x,anchor.y);c.rotate(-.676-roll);c.scale(h/550,h/550);
  c.globalCompositeOperation='lighter';c.lineJoin='round';c.lineCap='round';
  function line(points,col,a,w,fill=0){
    c.beginPath();for(const p of points)c.lineTo(...p);
    if(fill){c.closePath();c.globalAlpha=fade*fill;c.fillStyle=col;c.fill()}
    c.strokeStyle=col;c.globalAlpha=fade*a;c.lineWidth=w;c.stroke()
  }
  function glow(x,y,r,a){
    const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'white');g.addColorStop(.13,light);g.addColorStop(.35,color);g.addColorStop(1,'transparent');
    c.globalAlpha=fade*a;c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
  }
  function pt(a,r=1){return [cos(a)*r*298,sin(a)*r*156]}
  const arc=(a,b,r)=>Array.from({length:45},(_,i)=>pt(a+(b-a)*i/44,r));
  const impact=PI+.29;
  const [x,y]=pt(impact);
  const flash=exp(-u*3);
  if(t<.16){const d=1-t/.16;line([[x-500*d-96,y-18],[x-500*d,y]],light,1,5)}
  if(id===1){
    for(let i=0;i<16;i++){
      const a=i*tau/16,b=a+tau/16,m=(a+b)/2;
      const r=1+.07*sin(13*u+i)*flash;
      const A=pt(a,r),B=pt(b,r),C=pt(m,.76),D=pt(m,1.07);
      line([A,C,B],color,.46,1.6,.06);
      line([A,D,B],color,.95,3,.14);
      line([D,C],light,.32,1);
      const q=1-Math.abs(sin((m-impact)*.5)-min(1,u*1.35));
      if(q>.76){line([A,D,B,C],light,(q-.76)*3,2,(q-.76)*.9);glow(...D,23,(q-.76)*3)}
    }
    for(let j=0;j<7;j++){
      const a=impact+(j-3)*.14,r=1+u*(.12+.05*(j%3));
      line([pt(a-.028,r),pt(a,r+.08),pt(a+.035,r-.04)],light,.65*flash,1,.6*flash)
    }
  }else if(id===2){
    for(let i=0;i<12;i++){
      const a=i*tau/12+.05+u*.16,b=a+.41;
      const r=1+.09*flash*sin(i+u*19);
      const plate=[pt(a,r),pt(a+.075,r+.05),pt(b,r+.05),pt(b+.078,r-.02),pt(b-.04,r-.12),pt(a+.08,r-.12)];
      line(plate,color,.42,9,.09);line(plate,color,1,2.4,.15);
      line([pt(a+.09,r+.035),pt(b,r+.035)],light,.94,2.6);
      for(let j=0;j<3;j++)line([pt(a+.12+j*.043,r-.04),pt(a+.15+j*.043,r-.095)],light,.72,1.6)
    }
    for(let j=0;j<35;j++){
      const a=sin(j*27)*1.46,d=u*(34+j%9*17),dx=-cos(a),dy=sin(a);
      line([[x+dx*d,y+dy*d],[x+dx*(d+15),y+dy*(d+15)]],j%3?color:light,exp(-u*1.9),2.6)
    }
  }else{
    for(const r of [.88,1,1.045])line(arc(0,tau,r),color,.84,r===1?3:1.3);
    for(let i=0;i<72;i++){
      const a=i*tau/72+u*.32;
      line([pt(a,.92),pt(a,i%3?.955:.99)],light,.82,1.6);
      if(i%6===0){
        line([pt(a-.055,1),pt(a,1.14),pt(a+.055,1),pt(a,.85)],light,.9,1.7,.17);
        glow(...pt(a),19,.86)
      }
    }
    for(let j=0;j<2;j++){
      c.save();c.rotate((j?1:-1)*(.37+.11*sin(u*4)));
      line(arc(0,tau,.86),color,.72,1.7);
      glow(...pt(u*4+j*PI,.86),25,1);c.restore()
    }
  }
  if(t>=.16){
    glow(x,y,36+80*flash,.34+.64*flash);
    for(let j=0;j<2;j++){
      const r=12+u*128-j*27;if(r<1)continue;
      c.beginPath();c.ellipse(x,y,r*.54,r,.24,0,tau);c.globalAlpha=fade*exp(-u*2);c.strokeStyle=light;c.lineWidth=3;c.stroke()
    }
  }
  c.restore()
}

function flight(c,id,t,age,center,h,roll,ports,combat,goal){
  if(!id)return;
  const {sin,cos,PI}=Math,tau=PI*2,k=h/550;
  const hue=['','#4ddaff','#ff591b','#ffca51'][id];
  function path(points,color,width,a){
    c.globalAlpha=Math.min(1,Math.max(0,a));c.strokeStyle=color;c.lineWidth=width;c.beginPath();
    for(const [x,y] of points)c.lineTo(x,y);
    c.stroke();
  }
  function orb(x,y,r,a){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'#fff');g.addColorStop(.21,hue);g.addColorStop(1,'transparent');
    c.globalAlpha=a;c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
  }
  function ring(x,rx,ry,angle,len,a,w){
    c.globalAlpha=a;c.strokeStyle=hue;c.lineWidth=w;c.beginPath();c.ellipse(x,0,rx,ry,0,angle,angle+len);c.stroke()
  }
  c.save();c.globalCompositeOperation='lighter';c.lineCap='round';c.lineJoin='round';
  c.save();c.translate(center.x,center.y);c.scale(k,k);c.rotate(-.676-roll);
  const entry=age>=0&&age<2.1,fade=entry?sin(PI*age/2.1):0;
  if(id===1){
    for(let i=0;i<22;i++){
      const p=(t*.15+i*.618)%1, x=201-440*p, y=(i%2?1:-1)*(65+33*sin(i*48+t)+20*sin(p*PI));
      orb(x,y,3+i%5,sin(p*PI)*.74);
      path([[x,y],[x+10+fade*112,y]],hue,1.3,sin(p*PI)*(.27+.5*fade));
    }
    if(entry)for(let j=0;j<4;j++){
      const x=260-age*288+j*21;
      ring(x,28,133,-1.85,3.7,fade*(1-j/5),2);
      orb(x,129,24,fade);orb(x,-129,24,fade);
    }
  }else if(id===2){
    for(let i=0;i<36;i++){
      const p=(t*(.39+.12*sin(i))+i*.618)%1,x=173+p*211,y=(i%2?1:-1)*(32+p*73*sin(i*7))+p*15*cos(t*4+i);
      path([[x,y],[x+5+p*18,y+p*6*sin(i)]],i%4?hue:'#ffbd58',1.8,sin(PI*p)*.78)
    }
    for(const sign of [-1,1]){
      orb(195,sign*34,29+6*sin(6*t),.66);
      if(entry)for(let j=0;j<16;j++){
        const d=j/16,points=[];
        for(let i=0;i<=26;i++){
          const p=i/26;
          points.push([128+p*291,sign*(29+sin(p*PI)*(60+96*d)+p*16*sin(t*13+p*5))])
        }
        path(points,j<5?'#ffbf43':hue,4,fade*.23)
      }
    }
  }else{
    const r=122+fade*34;
    for(let j=0;j<3;j++){
      const a=t*.49+j*tau/3;
      ring(88,r*.55,r,a,1.23,.56,1.55);
      orb(88+r*.55*cos(a),r*sin(a),12,.86)
    }
    if(entry)for(let j=0;j<16;j++){
      const a=t*.72+j*tau/16;
      const x=87+cos(a)*(r*.77+74*(1-fade)),y=sin(a)*r*1.14;
      path([[x-4,y],[x,y-8],[x+4,y],[x,y+8],[x-4,y]],hue,2,fade);
      orb(x,y,17,fade*.7)
    }
  }
  c.restore();
  if(combat.charge>0){
    ports.forEach((p,j)=>{
      const power=[combat.fireLeft,combat.fireRight,combat.fireCore][j];
      c.save();c.translate(p.x,p.y);c.scale(k,k);c.rotate(goal?Math.atan2(goal.y-p.y,goal.x-p.x):2.47-roll);
      const length=goal?Math.hypot(goal.x-p.x,goal.y-p.y)/k:680;
      orb(0,0,(j===2?47:26)*combat.charge+2,.88);
      if(j===2)ring(0,16+18*(1-combat.charge),46,0,tau,combat.charge,2.4);
      const q=combat.charge;
      if(j===2){
        for(let i=0;i<16;i++){
          const a=i*2.4+t*4,r=16+92*((i*.618-t*1.6)%1+1)%92;
          const x=cos(a)*r*.65,y=sin(a)*r;
          path([[x,y],[x*.76,y*.76]],hue,2,q*.75);
          orb(x,y,6,q*.68)
        }
        orb(0,0,70*q,.65*q)
      }
      if(power>.01){
        const core=j===2;
        if(goal){c.beginPath();c.rect(-2,-200,length+2,400);c.clip();c.scale(length/680,1)}
        if(id===1){
          const bolt=[[0,0]];
          for(let i=1;i<=74;i++){
            const phase=Math.floor(t*23);
            const seed=sin(i*127.1+phase*19.73+j*51.31)*43758.545;
            const y=(seed-Math.floor(seed)-.5)*24+cos(i*.56+phase+j)*9;
            bolt.push([i*9,y]);
            if((i+j)%5===0){
              const d=i%2?1:-1;
              path([[i*9,y],[i*9+17,y+d*20],[i*9+31,y+d*16],[i*9+62,y+d*48]],hue,1.8,power*.85);
              orb(i*9,y,16,power*.7)
            }
          }
          path(bolt,hue,core?28:12,power*.19);
          path(bolt,hue,core?9:4,power);
          path(bolt,'#e1ffff',core?3:1.6,power)
        }else if(id===2){
          const pulse=(t*4+j*.32)%1;
          orb(0,0,48+26*(1-pulse),power);
          for(let n=0;n<5;n++){
            const x=(pulse+n)*146;
            const y=core?0:sin(t*16+j)*3;
            const jet=[[Math.max(0,x-125),y],[x,y]];
            path(jet,hue,core?35:18,power*.26);
            path(jet,'#ff912a',core?13:7,power);
            path([[Math.max(0,x-53),y],[x,y]],'#fff9cd',core?6:3,power);
            orb(x,y,core?32:17,power)
          }
          for(let a=0;a<23;a++){
            const f=(t*2.7+a*.618)%1,y=sin(a*39)*f*105;
            path([[f*280,y],[f*320,y*1.14]],a%2?hue:'#ffca54',3,power*(1-f))
          }
        }else{
          const ray=[[0,0],[680,0]];
          path(ray,hue,core?56:10,power*.22);
          path(ray,hue,core?19:3,power);
          path(ray,'#fffbea',core?8:1.2,power);
          if(core){
            for(let a=0;a<5;a++){
              const f=(t*1.35+a/5)%1,x=43+303*f,r=41+f*46;
              ring(x,r*.38,r,0,tau,power,3);
              ring(x,r*.38+4,r+6,t*6,4.7,power*.7,1.5);
              for(const d of [-1,1])orb(x,d*r,17,power)
            }
            for(const d of [-1,1]){
              const coil=Array.from({length:85},(_,i)=>[i*5,d*sin(i*.27-t*13)*24]);
              path(coil,'#ffdd79',2.4,power)
            }
          }
        }
      }
      c.restore()
    })
  }
  c.restore()
}


function effects(c,id,t,anchor,h,roll,hitAge,ports,combat,preview,goal){
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if(id>=4){
    const d=designs.find(x=>x.id===id);
    if(!d||reduced)return;
    const age=preview&&hitAge>1.8?t%3.4:hitAge;
    const k=h/550;
    c.save();c.translate(anchor.x,anchor.y);c.rotate(-.676-roll);c.scale(k,k);
    c.strokeStyle=c.fillStyle=d.color;c.lineWidth=2;
    for(let i=0;i<10;i++){
      const u=(t*.82+i*.31)%1;c.globalAlpha=(1-u)*.72;
      c.fillRect(-146-u*149,(i-5)*6,5+u*14,1.8);
    }
    if(age>=0&&age<1.8){
      const n=[3,12,8,5,6,4,9,6,15][id-4];
      c.scale(1,.56);
      for(let i=0;i<n;i++){
        c.save();c.rotate(i*2*Math.PI/n+t*(id===9?.12:.36));
        c.globalAlpha=Math.min(1,(1.8-age)*1.5)*.86;
        if(id===10)c.strokeStyle=`hsl(${i*40+t*90},95%,75%)`;
        const r=276+12*Math.sin(t*3+i),q=Math.PI/n*.86;
        c.beginPath();
        if(id===12){c.moveTo(r,-14);c.lineTo(r+19,4);c.lineTo(r-8,18);c.lineTo(r-15,-3)}
        else if([6,7,8,10,11].includes(id)){
          for(const [radius,angle] of [[r,-q],[r+14,0],[r,q],[r-19,q*.83],[r-27,0],[r-19,-q*.83]])c.lineTo(radius*Math.cos(angle),radius*Math.sin(angle));
        }else{c.arc(0,0,r,-q,q);c.arc(0,0,r-9,q,-q,true)}
        c.closePath();c.stroke();c.globalAlpha*=.23;c.fill();c.globalAlpha*=3;
        if(id===5||id===9){c.beginPath();c.moveTo(243,0);c.lineTo(299,0);c.moveTo(269,-13);c.lineTo(269,13);c.stroke()}
        if(id===7){c.rotate(-t*.93);c.beginPath();c.moveTo(193,-140);c.lineTo(193,140);c.stroke()}
        c.restore();
      }
    }
    c.restore();
    ports.forEach((p,i)=>{
      if(!p||!([combat.fireLeft,combat.fireRight,combat.fireCore][i]>0))return;
      c.save();c.translate(p.x,p.y);c.rotate(goal?Math.atan2(goal.y-p.y,goal.x-p.x):2.47-roll);
      const len=goal?Math.hypot(goal.x-p.x,goal.y-p.y):680*k;
      for(let j=-1;j<=1;j++){
        c.strokeStyle=id===10?['#ff95ce','#fff','#84edff'][j+1]:d.color;c.lineWidth=1.6*k;
        c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(len*.5,j*k*(id===7?32:12),len,0);c.stroke();
      }c.restore();
    });return;
  }
  if(!reduced){
    flight(c,id,t,preview?t:10,anchor,h,roll,ports,combat,goal);
    if(preview)signature(c,id,t-1.6,anchor,h,roll);
  }
  barrier(c,id,hitAge,anchor,h,roll);
}
NSK.UI=NSK.UI||{};
let bundled;
function load(img,src){
  if(location.protocol!=='file:'||!src.startsWith('assets/ships/fx/')){img.src=src;return}
  if(!bundled)bundled=new Promise(resolve=>{
    const tag=document.createElement('script');
    tag.src='js/ui/paint-textures.js?v=1';
    tag.onload=tag.onerror=()=>resolve(NSK.UI.TowerPaint.textures||{});
    document.head.appendChild(tag);
  });
  bundled.then(textures=>{img.src=textures[src.split('?')[0]]||src});
}
NSK.UI.TowerPaint={designs,offer,preview,load,names,current,unlocked,available,collection,fragment,effects};
})(window.NSK);
