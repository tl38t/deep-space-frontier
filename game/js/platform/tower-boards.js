/* 战域：按舰级、人数分榜。平台按账号保留最高整数分。 */
(function(root){
  'use strict';
  const cfg=root.LeaderboardPlatformConfig;
  const states=new Map();
  const key=(zone,count)=>'tower:'+zone+':'+count;
  function encode({f,sec,life}){
    if(!Number.isInteger(f)||f<1||f>30||!Number.isInteger(sec)||sec<1||sec>300||
      !Number.isFinite(life)||life<0||life>1) return null;
    return (f*301+300-sec)*10001+Math.round(life*10000);
  }
  function decode(score){
    if(!Number.isSafeInteger(score)||score<=0)return null;
    const t=Math.floor(score/10001);
    const r={f:Math.floor(t/301),sec:300-t%301,life:(score%10001)/10000};
    return encode(r)===score?r:null;
  }
  // 北京时间自然月。首期包含上线至 2027-01-01 零点前的成绩。
  function period(now=Date.now()){
    const offset=8*3600000;
    const d=new Date(Math.max(now,Date.UTC(2026,11,1)-offset)+offset);
    const y=d.getUTCFullYear(),m=d.getUTCMonth();
    const start=Date.UTC(y,m,1)-offset,end=Date.UTC(y,m+1,1)-offset;
    const previous=Date.UTC(y,m-1,1)-offset;
    return {start,end,previous,label:new Date(end+offset).toISOString().slice(0,10)+' 00:00',
      previousToken:previous/1000+'-'+(start/1000-1),first:y===2026&&m===11};
  }
  async function personal(id,periodToken){
    try{
      const mgr=root.tap?.getLeaderboardManager?.();
      if(!mgr?.loadCurrentPlayerLeaderboardScore)return null;
      const result=await timed(new Promise((onSuccess,onFailure)=>
        mgr.loadCurrentPlayerLeaderboardScore({leaderboardId:cfg.resolveTapTapLeaderboardId(id),
          collection:'public',periodToken,callback:{onSuccess,onFailure}})));
      const token=result?.leaderboard?.periodToken;
      if(periodToken&&token!==periodToken)return null;
      const score=result?.currentUserScore;
      return {place:Number(score?.rank)||0,rank:score?.rankDisplay||(Number(score?.rank)>0?'第 '+score.rank+' 名':'未上榜'),token};
    }catch(e){return null}
  }
  function view(id){
    if(!states.has(id))states.set(id,{rows:[],seq:0,push:0});
    const v=states.get(id);
    const month=period().start;
    if(v.month!==month){
      v.seq++;v.push++;
      Object.assign(v,{month,rows:[],place:null,mine:null,last:null,loading:false,loaded:false,message:'',error:''});
    }
    v.blocked=!cfg?.resolveTapTapLeaderboardId(id)?'战域榜尚未绑定 TapTap 客户端 ID。':
      !cfg.detectTapTapAvailable()?'请在 TapTap 小游戏内查看全服榜。':'';
    return v;
  }
  function provider(){
    // 与现有经验榜的缓存分开，避免战域覆盖技能快照。
    return new root.TaptapLeaderboardProvider({localSnapshotKey:'nsk_tower_sdk_cache_v1'});
  }
  function timed(request){
    let timer;
    return Promise.race([request,new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error('timeout')),12000);
    })]).finally(()=>clearTimeout(timer));
  }
  async function fetchBoard(id,refresh){
    const v=view(id);
    if(v.blocked)return;
    const token=++v.seq;
    v.loading=true;v.error='';
    try{
      const cycle=period();
      const [data,mine,last]=await Promise.all([
        timed(provider().fetchLeaderboard(id,{limit:50,collection:'public'})),personal(id),
        cycle.first?null:personal(id,cycle.previousToken)
      ]);
      if(cycle.start!==period().start)return;
      if(token!==v.seq)return;
      if(!data.connected)throw Error('offline');
      v.rows=data.rows.flatMap(row=>{
        const entry=decode(Number(row.score));
        return entry?[{...entry,rank:row.rank,name:row.name}]:[];
      });
      const own=data.rows.find(row=>row.isCurrentPlayer);
      v.place=mine?.place??(own?Number(own.rank):null);
      v.mine=mine?.rank||(own?'第 '+own.rank+' 名':'暂不可查');
      v.last=last?.rank;
      v.loaded=true;
    }catch(e){if(token===v.seq)v.error='读取失败，请检查登录后刷新。'}
    finally{if(token===v.seq){v.loading=false;refresh()}}
  }
  async function submit(id,entry,refresh){
    const v=view(id),score=encode(entry);
    if(v.blocked||score===null)return;
    const token=++v.push;
    v.message='正在提交成绩…';
    try{
      const res=await timed(provider().submitSnapshot([{boardId:id,score,updatedAt:Date.now()}]));
      if(token!==v.push)return;
      if(!res.ok||res.status!=='submitted')throw Error('rejected');
      v.message='TapTap 已接收，按账号保留最佳成绩。';
      v.loaded=false;
      await fetchBoard(id,refresh);
    }catch(e){
      if(token===v.push){v.message='提交未确认，可补交本机最佳。';refresh()}
    }
  }
  // 只结算已结束且平台回传的周期一致的全服榜，不读本地预览。
  const rewards=[[1,3000],[3,2500],[10,2000],[50,1500],[100,1000],[500,600],[Infinity,300]]
    .map(([max,medals],i,rows)=>({min:i?rows[i-1][0]+1:1,max,medals}));
  async function monthlyReward(zone,token){
    if(![2,3].includes(zone)||![1,2,3].every(n=>!view(key(zone,n)).blocked))throw Error("请在 TapTap 小游戏内领取。");
    const ranks=await Promise.all([1,2,3].map(n=>personal(key(zone,n),token)));
    if(ranks.some(x=>!x))throw Error("暂未取得完整历史榜，请稍后重试。");
    const places=ranks.map(x=>x.place).filter(n=>Number.isSafeInteger(n)&&n>0);
    if(!places.length)throw Error("该月没有有效参赛名次。");
    const place=Math.min(...places);
    const {medals}=rewards.find(t=>place<=t.max);
    return {place,medals};
  }
  root.NSK.TowerBoards={rewards,monthlyReward,key,period,view,encode,decode,fetchBoard,submit};
})(window);
