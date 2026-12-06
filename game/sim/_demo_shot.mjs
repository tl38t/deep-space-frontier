// 给 battle-observe-demo.html 截图：CDP 打开后点入口/日志，分别截图。
const CDP_HTTP = "http://127.0.0.1:9224";
async function getPageWs(){
  const list=await (await fetch(CDP_HTTP+"/json/list")).json();
  const p=list.find(t=>t.type==="page"&&t.url.includes("battle-observe-demo"));
  if(!p) throw new Error("no page "+JSON.stringify(list.map(t=>t.url)));
  return p.webSocketDebuggerUrl;
}
const ws=new WebSocket(await getPageWs());
let seq=0;const pending=new Map();
ws.addEventListener("message",ev=>{const m=JSON.parse(ev.data);if(m.id&&pending.has(m.id)){
  const{resolve,reject}=pending.get(m.id);pending.delete(m.id);m.error?reject(new Error(JSON.stringify(m.error))):resolve(m.result);}});
await new Promise((r,j)=>{ws.addEventListener("open",r,{once:true});ws.addEventListener("error",j,{once:true});});
const send=(method,params={})=>new Promise((res,rej)=>{const id=++seq;pending.set(id,{resolve:res,reject:rej});ws.send(JSON.stringify({id,method,params}));});
const evalx=async expression=>{const r=await send("Runtime.evaluate",{expression,returnByValue:true,userGesture:true});return r.result?.value;};

await evalx("openBattle()");
await new Promise(r=>setTimeout(r,400));
let shot=await send("Page.captureScreenshot",{format:"png"});
const fs=await import("fs");
fs.writeFileSync("C:/Users/Administrator/AppData/Local/Temp/nsk-demo-battle.png",Buffer.from(shot.data,"base64"));
console.log("battle shot saved");

await evalx("openLog()");
await new Promise(r=>setTimeout(r,400));
shot=await send("Page.captureScreenshot",{format:"png"});
fs.writeFileSync("C:/Users/Administrator/AppData/Local/Temp/nsk-demo-log.png",Buffer.from(shot.data,"base64"));
console.log("log shot saved");
ws.close();process.exit(0);
