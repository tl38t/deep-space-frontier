import {createRequire} from 'node:module';

import assert from 'node:assert/strict';

const require=createRequire(import.meta.url);

const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');

(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});
try{const p=await browser.newPage({viewport:{width:390,height:844}});
p.setDefaultTimeout(3000);
p.on('pageerror',e=>{console.error(e.message);
process.exitCode=1});
await p.goto(new URL('../index.html',import.meta.url).href+'#achievements');
await p.waitForTimeout(1200);
await p.evaluate(()=>{let s=NSK.Core.Persistence.state;
s.tech.hourAwards=Object.fromEntries(NSK.Data.Achievements.map(x=>[x.id,1]));
NSK.Engine.Mastery.refresh(s)});
const click=async a=>p.locator('[data-act="'+a+'"]').first().click();
await click('tab:achievements');
await click('achTab:mastery');
for(let width of [390,1366]){await p.setViewportSize({width,height:844});
for(let id of ['mining','industry','combat','explore','trade','support','management']){await click('mvPath:'+id);
const bad=await p.evaluate(()=>[document.documentElement.scrollWidth,document.querySelectorAll('.mv-node').length]);
if(bad[0]>width||bad[1]!=7)assert.fail(JSON.stringify({width,id,bad}))}}await click('mvPath:mining');
await click('mvAdd:mining_ore');
await p.waitForTimeout(1400);
await click('mvConfirm');
await p.locator('[data-cfmok]').click();
await p.reload();
await p.waitForTimeout(600);
assert.deepEqual(await p.evaluate(()=>NSK.Core.Persistence.state.mastery.nodes),{mining_ore:1});
await click('tab:achievements');
await click('achTab:mastery');
await click('mvReset');
await p.locator('[data-cfmok]').click();
assert.deepEqual(await p.evaluate(()=>NSK.Core.Persistence.state.mastery.nodes),{});
console.log('PASS 14 views, save, reload, reset');
}finally{await browser.close()}})();
