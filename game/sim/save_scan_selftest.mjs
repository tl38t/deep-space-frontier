import assert from "node:assert/strict";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
let writes=0, cache="private-save", fail=false;
const fs={
 readFile(o){o.fail({errMsg:"ENOENT"});},
 writeFile(o){writes++;o.fail({errMsg:"permission denied private-save",errno:13});}
};
global.window={tap:{env:{USER_DATA_PATH:"mock"},getFileSystemManager:()=>fs,
 getStorage(o){if(fail)o.fail({errMsg:"permission denied"});else o.success({data:o.key==="test"?cache:""});},
 getStorageInfoSync(){return {keys:["test"],currentSize:10,limitSize:10};},
 setStorage(o){writes++;o.fail({errMsg:"quota exceeded"});}
}};
const S=require("../js/core/storage.js"),valid=x=>x===cache;
S.protect("test",valid);
assert.equal((await S.preload("test")).status,"ok");
assert.equal(S.getItem("test"),cache);
S.lock(false);
S.setItem("test","next");
assert.equal(await S.flush("test"),false);
const before=writes;
const report=await S.scan("test",valid);
assert.equal(writes,before);
assert.equal(S.getItem("test"),cache);
assert.ok(!report.includes(cache));
assert.match(report,/权限拒绝/);
assert.match(report,/容量不足/);
assert.match(report,/tap 有效/);
fail=true;
assert.equal((await S.preload("test")).status,"error");
console.log(report);
delete window.tap.getStorage;
delete window.tap.setStorage;
global.localStorage={getItem:k=>k==="test"?cache:null};
for(const message of ["readFile:fail file does not exist","ENOENT","permission denied"]){
  S.reset();
  S.protect("test",valid);
  fs.readFile=o=>o.fail({errMsg:message});
  const result=await S.preload("test");
  if(message==="permission denied") assert.equal(result.status,"error");
  else {
    assert.equal(result.backend,"localStorage");
    assert.equal(S.getItem("test"),cache);
  }
}
const browser=new Map([["test",cache],["test.recent",cache]]);
global.localStorage={getItem:k=>browser.get(k)??null,setItem:(k,v)=>browser.set(k,v),removeItem:k=>browser.delete(k)};
const files=new Map();
fs.readFile=o=>files.has(o.filePath)?o.success({data:files.get(o.filePath)}):o.fail({errMsg:"file not exist"});
for(const mode of ["denied","partial","ok"]){
  S.reset(); S.protect("test",valid);
  fs.writeFile=o=>{
    if(mode==="denied")return o.fail({errMsg:"permission denied"});
    files.set(o.filePath,mode==="partial"?"broken":o.data);o.success({});
  };
  assert.equal((await S.preload("test")).backend,mode==="ok"?"tapfile":"localStorage");
  assert.equal(S.getItem("test"),cache);
  assert.equal(browser.get("test"),cache);
}
await S.preload("test.recent");
assert.equal(S.getItem("test.recent"),cache);
assert.equal(browser.has("test.pendingFile"),false);
window.SaveEnvelope={create:()=>({checksum:"ok"})};
const Cloud=require("../js/core/cloud-save-service.js");
const cloud=new Cloud({provider:{uploadArchive:()=>new Promise(()=>{})}});
cloud._available=true;
const original=global.setTimeout;
global.setTimeout=(fn,ms)=>original(fn,ms===30000?1:ms);
try {
  assert.equal((await cloud.uploadNow({})).reason,"UPLOAD_TIMEOUT");
  assert.equal(cloud.status().busy,false);
  assert.equal(cloud.status().state,"error");
  cloud.provider.uploadArchive=async()=>({archiveId:"a"});
  assert.ok((await cloud.uploadNow({})).ok);
}finally{global.setTimeout=original;}
console.log("PASS migration, fallback, partial file recovery, cloud timeout and success");
