import {Data as D} from '../game/sim/economy_runtime.mjs';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
const root=new URL('../game/',import.meta.url);
mkdirSync(new URL('assets/icons/deathspace-gear/',root),{recursive:true});
const badges={
  angel:['#5be5ff','M7 10 20 16 33 10 26 22 20 27 14 22Z'],
  blood:['#ff676e','M20 6 29 20 20 29 11 20Z'],
  sansha:['#bc9aff','M6 20 20 9 34 20 20 26Z']
};
for(const e of D.Equipment.all().filter(e=>e.deathspaceTier<=6)){
  const base=D.IconMap.forEquipment(D.Equipment.byId(e.baseItemId));
  const art=readFileSync(new URL(base,root)).toString('base64');
  const [color,path]=badges[e.faction];
  const sup=e.deathspaceVariant==='supervisor';
  const pips=[2,3,4,6].slice(0,[2,3,4,6].indexOf(e.deathspaceTier)+1).map((_,i)=>
    '<path transform="translate('+i*13+' 0)" d="M7 121l5-10h9l-5 10Z"/>').join('');
  writeFileSync(new URL(e.img,root),`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 128 128" width="128" height="128">
<rect x="2" y="2" width="124" height="124" rx="12" fill="#091723"/>
<image x="6" y="6" width="116" height="116" xlink:href="data:image/webp;base64,${art}"/>
<rect x="2" y="2" width="124" height="124" rx="12" fill="none" stroke="${sup?'#ffce66':color}" stroke-width="4"/>
<path fill="#08131f" d="M4 14Q4 4 14 4H44L31 34H4ZM4 107H70L60 124H14Q4 124 4 114Z"/>
<g fill="${color}"><path d="${path}"/>${pips}</g>
${sup?'<path fill="#ffce66" stroke="#291b06" stroke-width="2" d="M109 81l5 14 11 6-11 6-5 15-5-15-12-6 12-6Z"/>':''}
</svg>`);
}
