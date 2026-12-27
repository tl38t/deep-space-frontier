import assert from 'node:assert/strict';
import {generateKeyPairSync,webcrypto} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,copyFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import vm from 'node:vm';
import {Core,Engine,Data,sandbox} from './economy_runtime.mjs';

// Run the real issuer against an ephemeral test key outside the game and repository.
const dir=mkdtempSync(join(tmpdir(),'dsf-corps-'));
try {
  const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
  const tool=join(dir,'tools','issue-adfree-code.mjs');
  mkdirSync(join(dir,'tools'));
  mkdirSync(join(dir,'.local-secrets'));
  copyFileSync(new URL('../../tools/issue-adfree-code.mjs',import.meta.url),tool);
  writeFileSync(join(dir,'.local-secrets','adfree-private.pem'),privateKey.export({type:'pkcs8',format:'pem'}),{mode:0o600});
  const issue=req=>execFileSync(process.execPath,[tool,req],{encoding:'utf8'}).trim();
  const engine=readFileSync(new URL('../js/engine/ad-free.js',import.meta.url),'utf8')
    .replace(/-----BEGIN PUBLIC KEY-----[\s\S]*?-----END PUBLIC KEY-----/,publicKey.export({type:'spki',format:'pem'}).trim());
  sandbox.crypto=webcrypto;
  const boot=()=>{vm.runInContext(engine,sandbox);return Engine.AdFree;};
  const fresh=()=>Engine.State.defaultState(Date.now(),Data);
  const s=fresh(), other=fresh(), uid=s.corpsUid;
  assert.match(uid,/^DSF(?:-[A-F0-9]{4}){4}$/);
  assert.notEqual(other.corpsUid,uid);
  const old=structuredClone(s);delete old.corpsUid;
  assert.equal(Core.normalize(structuredClone(old)).corpsUid,uid);
  old.lastSeen+=86400000;
  assert.equal(Core.normalize(old).corpsUid,uid);
  const a=boot();
  const legacy=issue('NSK-REQ1.'+Buffer.from(JSON.stringify({v:1,p:'DSF',i:'test-A'})).toString('base64url'));
  assert.ok((await a.redeem(s,legacy,'test-A')).ok);
  assert.equal(await a.restore(s,'test-B'),false);
  assert.equal(await a.restore(s,'test-A'),true);
  const req=a.requestCode(s);
  assert.match(req,/^NSK-REQ2\./);
  const code=issue(req);
  assert.match(code,/^NSK-AD2\./);
  assert.ok((await a.redeem(s,code,'test-A')).ok);
  assert.equal((await a.redeem(s,legacy,'test-A')).reason,'already-corps');
  assert.equal(s.adFreeLicense,code);
  assert.equal((await a.redeem(other,code,'test-B')).reason,'corps');
  assert.equal((await a.redeem(other,'NSK-AD2.invalid.invalid','test-B')).ok,false);
  const P=Core.Persistence, Env=Core.SaveEnvelope;
  P.state=s; P.deviceId='test-A';
  const cloud=Env.decode(Env.encode(Env.create({payload:s,revision:1,deviceId:'test-A'}))).payload;
  for(const saved of [Core.normalize(Core.decodeLocalSave(Core.encodeLocalSave(s))),Core.normalize(cloud),
      P.importFromText(P.exportFileText()),P.importFromText(P.exportCode(false))]){
    const next=boot();
    assert.equal(saved.corpsUid,uid);
    assert.equal(next.requestCode(saved),req);
    assert.ok(await next.restore(saved,'test-B'));
    assert.ok(next.isActive(saved,'test-B'));
    assert.ok(!next.isActive({...other,adFreeLicense:code},'test-B'));
    assert.equal(await next.restore(other,'test-B'),false);
  }
  console.log('PASS corps UID, migration, legacy upgrade, independent saves, local/cloud/file/code restore on device B');
} finally { rmSync(dir,{recursive:true,force:true}); }
