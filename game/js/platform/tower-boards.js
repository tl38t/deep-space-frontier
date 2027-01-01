/* 战域：按舰级、人数分榜。平台按账号保留最高整数分。 */
(function(root){
  'use strict';
  const cfg=root.LeaderboardPlatformConfig;
  const states=new Map();
  const key=(zone,count)=>'tower:'+zone+':'+count;
  // 阵容榜只读写船型。编号按最大下标递增排列，船型表只允许在末尾追加。
  const fleetBoards={'tower:3:3':'v4lho7rbxixxjwa3ax'};
  const hulls={
    2:['raylight','spearfalcon','swiftblade','gale','bloodthorn','umbra','tracer','hive','miner_destroyer','gas_destroyer'],
    3:['dawnlight','warfalcon','stormblade','thunder','crimson','nether','starmap','weaver','miner_cruiser','gas_cruiser','dolphin']
  };
  const tables=new Map();
  function combinations(id){
    if(tables.has(id))return tables.get(id);
    const [,z,n]=id.split(':'), ships=hulls[z], table=[null];
    function add(left,end,tail){
      if(!left){table.push(tail);return}
      for(let i=0;i<end&&table.length<1000;i++)add(left-1,i+1,[ships[i],...tail]);
    }
    if(ships&&/^[123]$/.test(n))add(+n,ships.length,[]);
    tables.set(id,table);
    return table;
  }
  function fleetScore(id,entry){
    const score=encode(entry),ships=hulls[id.split(':')[1]];
    if(!ships||!score)return null;
    const names=()=>entry.ship?.split(' / ').map(name=>ships.find(k=>root.NSK.Data.Ships.shipById(k)?.name===name));
    const ids=entry.hulls??(typeof entry.ship==='string'?names():null);
    if(!Array.isArray(ids)||ids.length!==Number(id.split(':')[2])||!ids.every(k=>ships.includes(k)))return null;
    const sorted=ids.slice().sort((a,b)=>ships.indexOf(a)-ships.indexOf(b));
    const code=combinations(id).findIndex(row=>row&&row.every((k,i)=>k===sorted[i]));
    return code>0?score*1000+code:null;
  }
  function fleetCall(id,score){
    const leaderboardId=fleetBoards[id];
    return timed(new Promise((resolve,reject)=>{
      const mgr=root.tap.getLeaderboardManager();
      const callback={onSuccess:resolve,onFailure:(code,msg)=>reject(failure(code,msg))};
      if(score)mgr.submitScores({scores:[{leaderboardId,score}],callback});
      else mgr.loadLeaderboardScores({leaderboardId,collection:'public',maxSize:100,continuationToken:'',callback});
    }));
  }
  async function readFleets(id,refs,current,refresh,v){
    try{
      const result=await fleetCall(id);
      if(!current())return;
      if(!Array.isArray(result?.scores))throw failure('invalid-list');
      for(const item of result.scores){
        const ref=refs.get(item?.user?.openid), packed=Number(item?.score);
        if(!ref||!Number.isSafeInteger(packed)||Math.floor(packed/1000)!==ref.score)continue;
        const ids=combinations(id)[packed%1000];
        if(ids)ref.row.ship=ids.map(k=>root.NSK.Data.Ships.shipById(k).name).join(' / ');
      }
    }catch(e){if(current())v.fleetError='阵容读取失败 · '+failure(e).message}
    if(current())refresh();
  }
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
  // 仅推迟首次领奖。沿用原自然月记录键，避免旧版已领取的首期重复发放。
  const firstSettlement=Date.UTC(2027,0,6,16);
  function period(now=Date.now()){
    const offset=8*3600000;
    const d=new Date(Math.max(now,Date.UTC(2026,11,1)-offset)+offset);
    const y=d.getUTCFullYear(),m=d.getUTCMonth();
    const start=Date.UTC(y,m,1)-offset,end=Date.UTC(y,m+1,1)-offset;
    const previous=Date.UTC(y,m-1,1)-offset;
    const first=now<firstSettlement;
    const next=first?firstSettlement:end;
    return {start,end:next,first,phase:first?0:start,previous,label:new Date(next+offset).toISOString().slice(0,10)+' 00:00',
      previousToken:previous/1000+'-'+(start/1000-1)};
  }
  const errors={
    500000:'榜单周期已过期',500001:'未找到排行榜 ID',500002:'榜单与游戏不匹配',
    500198:'每页条数无效',500201:'缺少榜单 ID',104:'请先同意 TapTap 隐私协议',
    'invalid-list':'TapTap 返回的榜单格式异常','list-missing':'当前 TapTap 版本不支持全服列表',
    timeout:'TapTap 请求超时（12 秒）',missing:'当前 TapTap 版本不支持个人排名',
    invalid:'TapTap 返回的排名数据不完整',period:'平台未返回对应月份的历史榜',
    'config-missing':'榜单尚未配置', 'board-not-reportable':'榜单 ID 无效'
  };
  function failure(code,detail){
    if(code?.kind)return code;
    const key=String(code?.code??code?.message??code??'');
    const known=Object.prototype.hasOwnProperty.call(errors,key);
    const reason=known?errors[key]:key==='unavailable'?'排行榜服务不可用':'TapTap 请求失败';
    const label=/^-?\d+$/.test(key)?'（错误码 '+key+'）':'';
    const raw=detail??code?.message??(!known&&typeof code==='string'?code:'');
    const msg=typeof raw==='string'?raw.replace(/https?:\/\/\S+|(?:authorization|token|openid|session|cookie)\S*[:=\s].*/ig,'[已隐藏]').replace(/\s+/g,' ').trim().slice(0,100):'';
    const err=Error(reason+label+(msg&&msg!==reason&&msg!=='timeout'?' · '+msg:''));
    err.kind=key;
    err.retryable=!known||key==='timeout';
    return err;
  }
  async function retry(read){
    try{return await read()}catch(e){
      if(!e.retryable)throw e;
      await new Promise(resolve=>setTimeout(resolve,350));
      return read();
    }
  }
  async function personal(id,periodToken){
    let mgr;
    try{mgr=root.tap?.getLeaderboardManager?.()}catch(e){throw failure(e)}
    if(!mgr)throw failure('unavailable','无法初始化排行榜服务');
    if(!mgr?.loadCurrentPlayerLeaderboardScore)throw failure('missing');
    const result=await timed(new Promise((onSuccess,onFailure)=>
      mgr.loadCurrentPlayerLeaderboardScore({leaderboardId:cfg.resolveTapTapLeaderboardId(id),
        collection:'public',periodToken:periodToken||'',callback:{onSuccess,onFailure:(code,msg)=>onFailure(failure(code,msg))}}))).catch(e=>{throw failure(e)});
    const board=result?.leaderboard;
    const token=board?.period?.periodToken??board?.periodToken;
    if(periodToken&&!board)throw failure('invalid');
    if(periodToken&&token!==periodToken)throw failure('period');
    if(!result||(!Object.prototype.hasOwnProperty.call(result,'currentUserScore')&&!Object.prototype.hasOwnProperty.call(board||{},'score')))throw failure('invalid');
    const score=Object.prototype.hasOwnProperty.call(result,"currentUserScore")?result.currentUserScore:board.score, place=Number(score?.rank??0);
    if((score&&score.rank==null&&score.score!==0)||!Number.isSafeInteger(place)||place<0||(!place&&Number(score?.score)>0))throw failure('invalid');
    return {place,rank:score?.rankDisplay||(place?'第 '+place+' 名':'未上榜'),token,periods:board?.availablePeriods};
  }
  const firstToken=period(Date.UTC(2027,0,1)).previousToken;
  function historicalToken(token,periods){
    // 首期可能从开榜当天开始，仍须精确截止于北京时间 1 月 1 日零点前。
    if(token!==firstToken||!Array.isArray(periods)||periods.some(p=>p?.periodToken===token))return token;
    const [start,end]=token.split('-').map(Number);
    const matches=periods.map(p=>p?.periodToken).filter(t=>{
      if(!/^\d+-\d+$/.test(t))return false;
      const [a,b]=t.split('-').map(Number);
      return a>start&&a<=end&&b===end;
    });
    return matches.length===1?matches[0]:token;
  }
  function view(id){
    if(!states.has(id))states.set(id,{rows:[],seq:0,push:0});
    const v=states.get(id);
    const month=period().phase;
    if(v.month!==month){
      v.seq++;v.push++;
      Object.assign(v,{month,rows:[],place:null,mine:null,last:null,loading:false,loaded:false,message:'',error:'',mineError:'',periods:null});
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
  async function fetchBoard(id,refresh,pendingFleet){
    const v=view(id);
    if(v.blocked)return;
    const token=++v.seq, cycle=period();
    const current=()=>token===v.seq&&cycle.phase===period().phase;
    v.loading=true;v.error='';v.fleetError='';v.mineError='';v.mine=null;v.place=null;v.last=null;
    let own=null;
    const list=retry(async()=>{
      const data=await timed(provider().fetchLeaderboard(id,{limit:50,collection:'public',includeOwner:!!fleetBoards[id]})).catch(e=>{throw failure(e)});
      if(!data.connected)throw failure(data.code??data.reason,data.sdkMessage??(data.code==null&&data.reason==='unavailable'?'无法初始化排行榜服务':undefined));
      return data;
    }).then(data=>{
      if(!current())return;
      const refs=new Map();
      v.rows=data.rows.flatMap(row=>{
        const entry=decode(Number(row.score));
        if(!entry)return [];
        const shown={...entry,rank:row.rank,name:row.name};
        if(row.owner)refs.set(row.owner,{score:Number(row.score),row:shown});
        return [shown];
      });
      if(fleetBoards[id]&&refs.size)void Promise.resolve(pendingFleet).then(()=>{
        if(current())return readFleets(id,refs,current,refresh,v);
      });
      own=data.rows.find(row=>row.isCurrentPlayer&&Number(row.rank)>0);
      v.loaded=true;refresh();
    }).catch(e=>{if(current())v.error='全服列表 · '+e.message});
    const mine=retry(()=>personal(id)).then(info=>{
      if(!current())return;
      v.place=info.place;v.mine=info.rank;v.periods=info.periods;
      refresh();
      // 上月预览独立返回，不占用本月加载状态，领奖时再核验。
      if(!cycle.first&&info.token!==''){
        personal(id,historicalToken(cycle.previousToken,info.periods)).then(last=>{
          if(current()){v.last=last.rank;refresh()}
        }).catch(()=>{});
      }
    }).catch(e=>{if(current())v.mineError='个人排名 · '+e.message});
    await Promise.all([list,mine]);
    if(!current())return;
    if(v.place===null&&own){v.place=Number(own.rank);v.mine='第 '+v.place+' 名（来自全服列表）'}
    v.loading=false;
    refresh();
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
      let pending;
      if(fleetBoards[id]&&Number(res.results?.[0]?.rawScore)===score){
        const packed=fleetScore(id,entry);
        if(packed)pending=fleetCall(id,packed).then(response=>{
          const saved=response?.results?.find?.(x=>x?.leaderboardId===fleetBoards[id]);
          if(Math.floor(Number(saved?.scoreResult?.rawScore)/1000)!==score)throw failure('invalid');
        }).catch(e=>{
          if(token===v.push){v.message='正式成绩已提交，阵容同步失败 · '+failure(e).message;refresh()}
        });
      }
      await fetchBoard(id,refresh,pending);
    }catch(e){
      if(token===v.push){v.message='提交未确认，可补交本机最佳。';refresh()}
    }
  }
  // 仅首期在历史榜不可用时允许读取实时全服排名，绝不按本机排名发奖。
  const rewards=[[1,3000],[3,2500],[10,2000],[50,1500],[100,1000],[500,600],[Infinity,300]]
    .map(([max,medals],i,rows)=>({min:i?rows[i-1][0]+1:1,max,medals}));
  async function monthlyReward(zone,token){
    if(![2,3].includes(zone)||![1,2,3].every(n=>!view(key(zone,n)).blocked))throw Error("请在 TapTap 小游戏内领取。");
    let cycle=period(),valid=false;
    for(let i=0;i<3&&!cycle.first;i++){
      if(token===cycle.previousToken)valid=true;
      cycle=period(cycle.start-1);
    }
    if(!valid)throw Error('只能领取最近三个已结算月份的奖励。');
    let ranks=[],live=false;
    for(const n of [1,2,3]){
      const id=key(zone,n);
      try{
        const cached=view(id).periods;
        let requested=historicalToken(token,cached);
        try{
          ranks.push(await retry(()=>personal(id,requested)));
        }catch(error){
          if(token!==firstToken||requested!==token)throw error;
          // 核对首期开榜时间。永久榜明确返回空周期时，平台可能拒绝带周期的请求。
          const info=await personal(id).catch(()=>null);
          requested=historicalToken(token,info?.periods);
          if(requested===token){
            if(info?.token===''&&['500002','period','500000'].includes(error.kind))throw failure('period');
            throw error;
          }
          ranks.push(await retry(()=>personal(id,requested)));
        }
      }catch(e){
        if(token===firstToken&&['period','500000'].includes(e.kind)){
          // 首期无历史周期时，三榜全部重查当前名次，不能把两种时间口径混合择优。
          live=true;
          ranks=[];
          for(const size of [1,2,3]){
            try{ranks.push(await retry(()=>personal(key(zone,size))))}
            catch(err){throw Error(['','单舰','双舰','三舰'][size]+'榜 · '+err.message+'。未发奖，请重新查询。')}
          }
          break;
        }
        throw Error(['','单舰','双舰','三舰'][n]+'榜 · '+e.message+'。未扣除领取机会，请稍后重试。');
      }
    }
    const places=ranks.map(x=>x.place).filter(n=>Number.isSafeInteger(n)&&n>0);
    if(!places.length)throw Error(live?"当前全服榜未上榜，请补交本机最佳后再领取。":"该月没有有效参赛名次。");
    const place=Math.min(...places);
    const {medals}=rewards.find(t=>place<=t.max);
    return live?{place,medals,live:true,claimedAt:Date.now()}:{place,medals};
  }
  root.NSK.TowerBoards={firstToken,rewards,monthlyReward,key,period,view,encode,decode,fleetScore,fetchBoard,submit};
})(window);
