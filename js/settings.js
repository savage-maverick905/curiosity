import {aiSettings} from './ai.js';
import {endChat} from './roxanne.js';
import {group,sections} from './ui.js';
import {KEYS,STORES,validate} from './backup.js';
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d;}catch{return d;}};
const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch{}};
export const prefs=()=>({accent:'#00adef',theme:'dark',style:'modern',illustrations:true,font:16,motion:false,compact:false,shortcuts:true,hints:true,...read('curiosityPrefs',{})});
export function applyPrefs(){
  const p=prefs(), r=document.documentElement;
  r.dataset.theme=p.theme; r.dataset.style=p.style; r.style.setProperty('--blue',/^#[0-9a-f]{6}$/i.test(p.accent)?p.accent:'#00adef'); r.style.fontSize=p.font+'px'; r.classList.toggle('calm',p.motion); r.classList.toggle('compact',p.compact);
}
export function saveFile(d,name){
  const url=URL.createObjectURL(new Blob([JSON.stringify(d)],{type:'application/json'}));
  Object.assign(document.createElement('a'),{href:url,download:`${name}-${new Date().toISOString().slice(0,10)}.json`}).click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
let installer=null;
globalThis.addEventListener?.('beforeinstallprompt',e=>{e.preventDefault();installer=e;});
const SAMPLE=[['What does spaced repetition do?','Spreads reviews over increasing intervals'],['What is active recall?','Retrieving an answer from memory before seeing it'],['What does a Forgot rating do?','Brings the item back soon']];
export function settingsPages({h,btn,tx,all,render,config}){
  const select=(value,opts,change,label)=>{const e=h('select',{ariaLabel:label,onchange:()=>change(e.value)},opts.map(([value,textContent])=>h('option',{value,textContent})));e.value=value;return h('label',{},label,e);};
  const number=(key,label,min)=>h('label',{},label,h('input',{type:'number',min,value:config()[key],onchange:e=>{write('curiosityConfig',{...config(),[key]:Math.max(min,Math.round(+e.target.value)||min)});render();}}));
  const pref=(k,v)=>{write('curiosityPrefs',{...prefs(),[k]:v});applyPrefs();};
  const check=(k,label)=>h('label',{},h('input',{type:'checkbox',checked:prefs()[k],onchange:e=>pref(k,e.target.checked)}),' '+label);
  const done=()=>{write('curiosityOnboarded',true);render();};
  async function sample(){
    await tx(['collections','items'],'readwrite',g=>{g('collections').put({id:'sample',title:'Sample (removable)',subject:'Sample'});
      SAMPLE.forEach(([q,a],n)=>g('items').put({id:'sample-'+n,cid:'sample',type:'QA',q,a,hint:'',created:Date.now(),due:Date.now()}));});done();
  }
  async function removeSample(){
    if(!confirm('Remove the sample collection and its items?'))return;
    const mine=(await all('items')).filter(i=>i.cid==='sample'), ids=new Set(mine.map(i=>i.id)), logs=await all('logs');
    await tx(STORES,'readwrite',g=>{g('collections').delete('sample');mine.forEach(i=>g('items').delete(i.id));logs.filter(l=>ids.has(l.item)).forEach(l=>g('logs').delete(l.id));});render();
  }
  async function download(){
    const d={app:'curiosity',version:2,exported:Date.now(),settings:{}};
    const req={};await tx(STORES,'readonly',g=>STORES.forEach(n=>req[n]=g(n).getAll()));STORES.forEach(n=>d[n]=req[n].result);
    KEYS.forEach(k=>{const v=localStorage.getItem(k);if(v!=null)d.settings[k]=v;});
    saveFile(d,'curiosity-backup');write('curiosityLastBackup',Date.now());
  }
  function restorePicker(){
    const out=h('div',{ariaLive:'polite'});
    const file=h('input',{type:'file',accept:'.json',ariaLabel:'Backup file',onchange:async()=>{try{
      const f=file.files[0];if(!f)return;if(f.size>3e8)throw Error('File is over 300 MB');
      const d=JSON.parse(await f.text()), cols=await all('collections');validate(d,cols);
      const have=new Set((await all('items')).map(i=>i.id)), same=d.items.filter(i=>have.has(i.id)).length;
      const settings=h('input',{type:'checkbox'});
      const restore=async replace=>{try{
        if(replace){validate(d);if(!confirm('Replace ALL current collections, items and history with this file?'))return;}
        await tx(STORES,'readwrite',g=>STORES.forEach(n=>{if(replace)g(n).clear();d[n].forEach(r=>g(n).put(r));}));
        if(settings.checked)KEYS.forEach(k=>{if(typeof d.settings?.[k]==='string')try{JSON.parse(d.settings[k]);localStorage.setItem(k,d.settings[k]);}catch{}});
        localStorage.removeItem('curiositySession');applyPrefs();alert('Restore complete');render();
      }catch(e){alert('Restore failed, data unchanged: '+e.message);}};
      out.replaceChildren(h('p',{textContent:`${d.collections.length} collections, ${d.items.length} items (${same} already here), ${d.logs.length} reviews.`}),
        h('label',{},settings,' Also restore settings'),h('div',{className:'row'},btn('Merge (matching records are overwritten)',()=>restore(false),'go'),btn('Replace everything',()=>restore(true))));
    }catch(e){out.textContent='Cannot read backup: '+e.message;}}});
    return [file,out];
  }
  return {
    onboarding(cols){
      if(cols.length||read('curiosityOnboarded',false))return null;
      return h('div',{className:'card'},h('h2',{textContent:'Welcome to Curiosity'}),h('p',{textContent:'Add material, recall each answer before revealing it, then rate yourself. Reviews are scheduled from your ratings. No account needed.'}),
        number('goal','Daily goal (reviews)',1),h('div',{className:'row'},btn('Try the sample',sample,'go'),btn('Import my own',()=>{write('curiosityOnboarded',true);location.hash='import';}),btn('Skip',done)));
    },
    async settings(){
      const est=await navigator.storage?.estimate?.(), last=read('curiosityLastBackup',0);
      const p=prefs(), section=t=>h('h2',{textContent:t});
      return sections(group([h('h1',{textContent:'Settings'}),section('Appearance'),
        select(p.theme,[['dark','Dark'],['light','Light'],['system','System']],v=>pref('theme',v),'Theme'),
        select(p.style,[['modern','Modern'],['2010s','2010s'],['2000s','2000s'],['1990s','1990s'],['1980s','1980s'],['1970s','1970s']],v=>pref('style',v),'Style'),
        select(p.accent,[['#00adef','Blue'],['#ed6627','Orange'],['#35c48b','Green'],['#b794f6','Purple']],v=>pref('accent',v),'Accent colour'),
        select(p.font,[[14,'Small'],[16,'Default'],[19,'Large']],v=>pref('font',+v),'Text size'),check('illustrations','6D illustrations'),check('motion','Reduce motion'),check('compact','Compact layout'),
        section('Study'),check('shortcuts','Keyboard shortcuts'),check('hints','Show hints'),number('goal','Daily goal',1),number('batch','Batch size',1),number('newLimit','New items per day',0),number('minutes','Time limit (min, 0 = off)',0),
        section('Memory'),number('forgotMin','First Forgot interval (minutes)',1),number('hardMin','First Hard interval (minutes)',1),number('goodDays','First Good interval (days)',1),number('easyDays','First Easy interval (days)',1),number('sessions','Sessions to master',2),number('delayed','Delayed recalls to master',1),number('days','Mastery interval (days)',1),number('weakCount','Weak after this many Forgot/Hard',1),number('weakWindow','within this many recent ratings',1),
        section('Backup'),h('p',{textContent:'Data lives only in this browser and is not encrypted. Clearing site data erases it. '+(last?'Last export: '+new Date(last).toLocaleDateString():'No export yet.')}),btn('Export backup',download,'go'),h('p',{textContent:'Restore from a file:'}),restorePicker(),
        section('Data'),est?h('p',{textContent:`Using about ${((est.usage||0)/1e6).toFixed(1)} MB.`}):null,
        h('div',{className:'row'},btn('Remove sample',removeSample),btn('Delete review history',async()=>{if(confirm('Delete all review history? Items and schedules stay. This cannot be undone.')){await tx(['logs'],'readwrite',g=>g('logs').clear());render();}}),
          btn('Reset…',()=>resetSheet(btn))),
        aiSettings(),section('About'),installer?btn('Install app',async()=>{await installer.prompt();installer=null;render();}):h('p',{textContent:'To install, use your browser menu: Install app or Add to Home screen.'}),h('p',{className:'dim',textContent:'Curiosity. No account, telemetry or remote AI. Everything runs on this device.'})]));
    }
  };
}

function resetSheet(btn){
  const parts=[['study','Courses, questions and history',true],['logs','Review history only',false],['prefs','Settings and preferences',false],['chat','Roxanne chat',false],['key','Groq API key and model',false]];
  const boxes={}, el=(t,p={},...k)=>{const e=Object.assign(document.createElement(t),p);e.append(...k);return e;};
  const d=el('dialog',{className:'sheet',onclose:()=>d.remove()},el('h2',{textContent:'What should be deleted?'}),
    ...parts.map(([k,t,on])=>el('label',{className:'pickrow'},boxes[k]=el('input',{type:'checkbox',checked:on}),' '+t)),
    el('div',{className:'row'},btn('Delete selected',async()=>{
      const on=k=>boxes[k].checked;if(!parts.some(([k])=>on(k))||!confirm('Delete the selected data? This cannot be undone.'))return;
      const stores=on('study')?STORES:on('logs')?['logs']:[];
      if(stores.length){await tx(stores,'readwrite',g=>stores.forEach(n=>g(n).clear()));localStorage.removeItem('curiositySession');}
      if(on('prefs'))[...KEYS,'curiosityLastBackup','curiosityRange'].forEach(k=>localStorage.removeItem(k));
      if(on('chat'))endChat();
      if(on('key'))['curiosityGroqKey','curiosityGroqModel','curiosityGeminiKey','curiosityAI','curiosityDraft'].forEach(k=>localStorage.removeItem(k));
      d.close();applyPrefs();location.hash='home';
    }),btn('Cancel',()=>d.close())));
  document.body.append(d);d.showModal();
}
