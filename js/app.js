import {examPage} from './exam.js';
import {cardsPage,curve} from './cards.js';
import {aiPage,aiSettings,shuffle,explainItem,tutor} from './ai.js';
import {openRoxanne,endChat} from './roxanne.js';
import {icon,shell} from './ui.js';
import {insights,streak} from './insights.js';
import {schedule,parse} from './core.js';
import {settingsPages,applyPrefs,prefs,saveFile} from './settings.js';
import {searchPage} from './search.js';
import {weakRule,DEFAULTS,stage as stageOf,requirements,isWeak,buildQueue} from './review.js';
const config=()=>{try{return {...DEFAULTS,...JSON.parse(localStorage.getItem('curiosityConfig'))};}catch{return {...DEFAULTS};}};
const stage=i=>stageOf(i,config());
import {tx,all} from './db.js';
import {progressPages} from './progress.js';
import {answerInput,matching} from './modes.js';
async function purge(ids){const gone=new Set(ids), logs=await all('logs');await tx(['items','logs'],'readwrite',g=>{ids.forEach(id=>g('items').delete(id));logs.filter(l=>gone.has(l.item)).forEach(l=>g('logs').delete(l.id));});render();}
const KEY='curiositySession';
const saved=()=>{try{return JSON.parse(localStorage.getItem(KEY));}catch{return null;}};
const keep=v=>{try{v?localStorage.setItem(KEY,JSON.stringify(v)):localStorage.removeItem(KEY);}catch{}};
let matchId=null;
const view=document.querySelector('#view'), id=()=>Date.now().toString(36)+Math.random().toString(36).slice(2);
const h=(tag,props={},...kids)=>{const e=Object.assign(document.createElement(tag),props);e.append(...kids.flat().filter(x=>x!=null));return e;};
const btn=(t,f,c='')=>h('button',{textContent:t,onclick:f,className:c});
let session=null, only=null, editing=null;
const edit=(cid,item)=>{editing={cid,item};location.hash='edit';};
const study=cid=>{only=cid;session=null;keep(null);location.hash==='#study'?render():location.hash='study';};

function itemList(mine,row){
  const body=h('div'); let shown=0;
  const more=btn('Show more',()=>add());
  const add=()=>{body.append(...mine.slice(shown,shown+100).map(row));shown+=100;more.hidden=shown>=mine.length;};
  return h('details',{ontoggle:()=>{if(!shown)add();}},h('summary',{textContent:'Items'}),body,more);
}
const pages={
 tests:examPage,
 cards:cardsPage,
 ai:aiPage,
 async home(items){
  const logs=await all('logs'), cfg=config(), cols=await all('collections');
  const scope=items.filter(i=>!cfg.subject||cols.find(c=>c.id===i.cid)?.subject===cfg.subject), plan=buildQueue(scope,logs,cfg);
  const done=logs.filter(l=>l.at>=new Date().setHours(0,0,0,0)).length, hour=new Date().getHours();
  const pct=Math.min(100,Math.round(100*done/cfg.goal));
  const stat=(i,label,v)=>h('div',{className:'stat'},icon(i),h('strong',{textContent:v}),h('span',{textContent:label}));
  const quick=(i,label,f)=>{const b=btn(label,f,'quick');b.prepend(icon(i));return b;};
  const tip=(i,label,to)=>h('a',{href:'#'+to,className:'iconlink',title:label,ariaLabel:label},icon(i));
  const tips=localStorage.getItem('curiosityIntelligenceOff')==='true'?null:insights(items,logs,cols).slice(0,3);
  return [h('header',{},h('div',{},h('h1',{textContent:hour<12?'Good morning':hour<18?'Good afternoon':'Good evening'}),h('p',{className:'dim',textContent:new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})})),h('div',{className:'row'},tip('search','Search','search'),tip('settings','Settings','settings'))),
   extras.onboarding(cols),
   h('section',{className:'hero'},h('div',{className:'ring',style:`--p:${pct}`,role:'img',ariaLabel:`${pct}% of daily goal`},h('b',{textContent:pct+'%'})),
    h('div',{},h('h2',{textContent:'Today’s study'}),h('p',{textContent:`${done} of ${cfg.goal} reviews done, ${Math.max(0,cfg.goal-done)} to go`}),h('p',{className:'dim',textContent:plan.queue.length?`Next batch: ${plan.queue.length} items, about ${Math.ceil(plan.queue.length/3)} min`:'Nothing due right now'}),
     btn(saved()?'Continue studying':'Start studying',()=>saved()?location.hash='study':study(null),'go'))),
   h('div',{className:'stats'},stat('due',`Due (${plan.overdue} overdue)`,plan.due.length),stat('new','New today',plan.fresh.length),stat('weak','Weak memories',items.filter(i=>isWeak(i,logs)).length),stat('streak','Day streak',streak(logs)),stat('progress','Self-rated recall',logs.length?Math.round(100*logs.filter(l=>l.rating>1).length/logs.length)+'%':'–'),stat('star','Mastered',items.filter(i=>stage(i)==='Mastered').length)),
   h('div',{className:'quicks'},quick('study','Review now',()=>study(null)),quick('import','Import material',()=>location.hash='import'),quick('exam','Exam Rush',()=>location.hash='exam'),quick('lock','Memory Lock',()=>location.hash='lock')),
   curve(logs),
   h('section',{className:'card'},h('h2',{textContent:'Intelligence insights'}),h('p',{className:'dim',textContent:'Calculated on this device from your reviews, not AI-generated.'}),tips?.length?tips.map(t=>h('p',{textContent:t.title})):h('p',{textContent:tips?'No insights yet. Add material and study.':'Intelligence is turned off.'}),h('a',{href:'#insights',textContent:'Open Intelligence'}))];
 },
 async library(items){
  const cols=await all('collections');
  const search=h('input',{type:'search',placeholder:'Filter collections',ariaLabel:'Filter collections',oninput:()=>{const q=search.value.toLowerCase();view.querySelectorAll('.card').forEach(c=>c.hidden=!c.textContent.toLowerCase().includes(q));}});
  const name=h('input',{placeholder:'New collection name',ariaLabel:'New collection name'});
  return [h('h1',{textContent:'Library'}),search,h('div',{className:'row'},name,btn('Create collection',async()=>{const title=name.value.trim();if(!title)return name.focus();await tx(['collections'],'readwrite',g=>g('collections').put({id:id(),title,subject:'General'}));render();})),cols.length?null:h('p',{textContent:'No collections yet. Create one or import text.'}),
   h('div',{className:'grid'},cols.map(c=>{const mine=items.filter(i=>i.cid===c.id);return h('div',{className:'card'},h('strong',{textContent:c.title}),h('div',{className:'dim',textContent:`${c.subject}, ${mine.length} items`}),
    h('progress',{max:mine.length||1,value:mine.filter(i=>stage(i)==='Mastered').length,ariaLabel:'Mastery'}),h('div',{className:'dim',textContent:`${mine.filter(i=>i.reps&&i.due<=Date.now()).length} due for review`}),
    h('div',{className:'row'},btn('Study',()=>study(c.id),'go'),btn('Add item',()=>edit(c.id)),h('details',{className:'menu'},h('summary',{ariaLabel:'More actions',title:'More actions'},icon('dots')),cols.length>1?btn('Move into another course',()=>{
      const d=h('dialog',{className:'sheet',onclose:()=>d.remove()});
      d.append(h('h2',{textContent:`Move “${c.title}” into`}),...cols.filter(x=>x.id!==c.id).map(x=>btn(x.title,async()=>{
        const items=await all('items'), logs=await all('logs');
        await tx(['collections','items','logs'],'readwrite',g=>{items.filter(i=>i.cid===c.id).forEach(i=>g('items').put({...i,cid:x.id}));logs.filter(l=>l.cid===c.id).forEach(l=>g('logs').put({...l,cid:x.id}));g('collections').delete(c.id);});
        d.close();keep(null);session=null;render();})),btn('Cancel',()=>d.close()));
      document.body.append(d);d.showModal();}):null,btn('Match',()=>{matchId=c.id;location.hash='match';}),btn('Rename',async()=>{const title=prompt('Collection name',c.title)?.trim();if(!title)return;const subject=prompt('Subject',c.subject)?.trim()||c.subject;await tx(['collections'],'readwrite',g=>g('collections').put({...c,title,subject}));render();}),btn('Export',async()=>{const ids=new Set(mine.map(i=>i.id));saveFile({app:'curiosity',version:2,exported:Date.now(),settings:{},collections:[c],items:mine,logs:(await all('logs')).filter(l=>ids.has(l.item))},'curiosity-collection');}),btn('Delete',async()=>{if(!confirm(`Delete “${c.title}” and its ${mine.length} items?`))return;
      await tx(['collections','items'],'readwrite',g=>{g('collections').delete(c.id);mine.forEach(i=>g('items').delete(i.id));});render();}))),
    btn('Delete several',()=>{const boxes=mine.map(()=>h('input',{type:'checkbox'})), d=h('dialog',{className:'sheet',onclose:()=>d.remove()},
      h('div',{className:'pickbar'},btn('Cancel',()=>d.close()),btn('Select all',()=>boxes.forEach(b=>b.checked=true)),btn('Delete selected',async()=>{const ids=mine.filter((_,n)=>boxes[n].checked).map(i=>i.id);if(ids.length&&confirm(`Permanently delete ${ids.length} questions and their history?`)){d.close();await purge(ids);}},'go')),
      mine.map((i,n)=>h('label',{className:'pickrow'},boxes[n],h('span',{textContent:i.q}))));document.body.append(d);d.showModal();}),
    itemList(mine,i=>h('div',{className:'item'},h('span',{textContent:`${i.q} (${stage(i)})`}),btn('Edit',()=>edit(c.id,i)),btn('Delete',async()=>{if(confirm('Permanently delete this question and its history?'))await purge([i.id]);}))));}))];
 },
 async import(){
  const box=h('textarea',{rows:12,ariaLabel:'Study text',placeholder:'TITLE: Basic Electronics\nSUBJECT: Mechatronics\n---\nTYPE: QA\nQ: What is a resistor?\nA: A component that opposes current.'});
  const out=h('div',{ariaLive:'polite'});
  const file=h('input',{type:'file',accept:'.txt',ariaLabel:'Text file',onchange:async()=>{if(file.files[0])box.value=await file.files[0].text();}});
  const preview=async()=>{const {meta,items,errors}=parse(box.value), old=await all('items'), cols=await all('collections');
   const title=meta.TITLE||'Untitled', subject=meta.SUBJECT||'General';
   const col=cols.find(c=>c.title===title&&c.subject===subject)||{id:id(),title,subject};
   const seen=new Set(old.filter(i=>i.cid===col.id).map(i=>i.q+'|'+i.a));
   const fresh=items.filter(i=>{const k=i.q+'|'+i.a;return seen.has(k)?false:seen.add(k);});
   out.replaceChildren(h('p',{textContent:`${fresh.length} to add, ${items.length-fresh.length} duplicates skipped, ${errors.length} errors`}),
    ...errors.map(e=>h('p',{textContent:e})),...fresh.slice(0,100).map(i=>h('div',{className:'card',textContent:`${i.q}\n${i.a}`})),...(fresh.length>100?[h('p',{textContent:`Previewing the first 100 of ${fresh.length}.`})]:[]),
    ...(fresh.length?[btn(`Save ${fresh.length} items`,async()=>{await tx(['collections','items'],'readwrite',g=>{g('collections').put(col);fresh.forEach(i=>g('items').put({...i,id:id(),cid:col.id,created:Date.now(),due:Date.now()}));});location.hash='library';},'go')]:[]));};
  return [h('h1',{textContent:'Import'}),h('label',{className:'drop',ondragover:e=>e.preventDefault(),ondrop:async e=>{e.preventDefault();const d=e.dataTransfer.files[0];if(d?.name.endsWith('.txt'))box.value=await d.text();}},icon('import'),'Drop or choose a .txt file, or paste below',file),box,h('div',{className:'row'},btn('Preview',preview,'go')),out];
 },
 async study(items){
  const old=saved();
  if(!session&&old){only=old.only;const queue=old.ids.map(x=>items.find(i=>i.id===x)).filter(Boolean);if(queue.length)session={queue,n:old.n,sid:old.sid,mode:old.mode};}
  if(!session){
    let queue;
    if(only) queue=items.filter(i=>i.cid===only).sort((a,b)=>(!a.reps)-(!b.reps)||a.due-b.due).slice(0,config().batch);
    else {const cfg=config(), cols=await all('collections');queue=buildQueue(items.filter(i=>!cfg.subject||cols.find(c=>c.id===i.cid)?.subject===cfg.subject),await all('logs'),cfg).queue;}
    session={queue,n:0};
  }
  session.queue=session.queue.map(q=>items.find(i=>i.id===q.id)).filter(Boolean);
  session.sid??=Date.now();
  const store=()=>keep(session.queue.length?{only,mode:session.mode,sid:session.sid,n:session.n,ids:session.queue.map(i=>i.id)}:null);store();
  const it=session.queue[0];
  if(!it){const t=config().minutes&&!only&&items.some(i=>i.reps&&i.due<=Date.now());return [h('h1',{textContent:session.n?'Session complete':t?'Daily time limit reached':'Nothing due'}),t?h('p',{textContent:'Some reviews are still due. Raise the limit in Settings to continue today.'}):null,h('p',{textContent:`${session.n} ratings recorded.`}),btn('Back home',()=>{endChat();session=null;only=null;location.hash='home';},'go')];}
  const col=(await all('collections')).find(c=>c.id===it.cid);
  const input=answerInput(h,btn,it), shown=Date.now(), hiddenBefore=away;
  let hinted=false, rated=false;
  const result=h('p',{ariaLive:'polite'});
  const answer=h('div',{className:'card answer',textContent:it.notes?`${it.a}\n\nNotes: ${it.notes}`:it.a,hidden:true});
  const rates=h('div',{className:'rates',hidden:true},['Forgot','Hard','Good','Easy'].map((t,k)=>btn(`${k+1} ${t}`,async()=>{
    if(rated)return;rated=true;
    const next=schedule(it,k+1,Date.now(),session.sid,config());await tx(['items','logs'],'readwrite',g=>{g('items').put(next);g('logs').put({id:id(),item:it.id,rating:k+1,at:Date.now(),sid:session.sid,cid:it.cid,mode:session.mode||(only?'collection':'daily'),hint:hinted,ms:Math.max(0,Math.min(12e4,Date.now()-shown-(away-hiddenBefore))),from:stage(it),to:stage(next),delayed:it.last!=null&&Date.now()-it.last>=20*36e5,confused});});
    session.queue.shift();if(k===0)session.queue.push(next);session.n++;store();render();})));
  let confused;
  const reveal=btn('Reveal answer',()=>{
    const flat=x=>(x||'').trim().toLowerCase(), said=flat(input.el.value);
    if(said&&said!==flat(it.a))confused=items.find(i=>i.id!==it.id&&i.cid===it.cid&&flat(i.a)===said)?.id;answer.hidden=rates.hidden=false;reveal.hidden=true;
    result.textContent=input.check();
    if(!it.ai){const ok=said===flat(it.a);answer.after(tutor({q:it.q,a:it.a,opts:said&&!ok?[it.a,said]:[it.a],got:said&&!ok?said:null}));}rates.querySelector('button').focus();},'go');
  let opts=[];
  const choices=it.ai?h('div',{className:'choices'},(opts=shuffle([it.a,...shuffle(it.ai.wrong.filter(w=>w!==it.a)).slice(0,3)])).map(t=>btn(t,e=>{if(!answer.hidden)return;e.currentTarget.classList.add(t===it.a?'right':'wrong');reveal.click();result.textContent=t===it.a?'Correct':'Not quite';[...choices.children].find(b=>b.textContent===it.a).classList.add('right');choices.append(explainItem(it,opts,t));}))):null;
  if(it.ai)input.el.hidden=true;
  return [h('p',{className:'dim',textContent:`${col?.title||'Study'}: ${session.queue.length} left`}),h('progress',{value:session.n,max:session.n+session.queue.length,ariaLabel:'Session progress'}),h('div',{className:'card question',textContent:it.ai&&it.ai.q[0]===it.q?shuffle(it.ai.q)[0]:it.q}),choices,
   it.img?.startsWith('data:image/')?h('img',{src:it.img,alt:'Image for this question, select to zoom',className:'pic',tabIndex:0,onclick:e=>e.target.classList.toggle('zoom'),onkeydown:e=>{if(e.key==='Enter')e.target.classList.toggle('zoom');}}):null,
   it.hint&&prefs().hints?h('details',{ontoggle:()=>hinted=true},h('summary',{textContent:'Hint'}),it.hint):null,input.el,result,answer,h('div',{className:'row'},reveal),rates];
 },
 async lock(items){
  const logs=await all('logs'), cfg=config(), date=t=>t?new Date(t).toLocaleString():'never';
  const list=h('div',{className:'grid'}), only=h('select',{ariaLabel:'Filter'},['All','New','Learning','Weak','Strong','Mastered'].map(t=>h('option',{textContent:t})));
  const match=i=>only.value==='All'||(only.value==='Weak'?isWeak(i,logs):only.value==='Strong'?['Reinforcing','Retained'].includes(stage(i)):stage(i)===only.value);
  const draw=()=>list.replaceChildren(...items.filter(match).slice(0,200).map(i=>h('div',{className:'card'},h('strong',{textContent:i.q}),
   h('div',{},h('span',{className:'badge',textContent:stage(i)}),isWeak(i,logs)?h('span',{className:'badge bad',textContent:'Weak'}):null),
   h('progress',{max:cfg.sessions,value:Math.min(cfg.sessions,i.sids?.length||0),ariaLabel:'Successful sessions'}),h('details',{},h('summary',{textContent:'Details'}),
   h('div',{className:'dim',textContent:`Successful sessions: ${i.sids?.length||0}. Lapses: ${i.lapses||0}. Last: ${date(i.last)}. Next: ${i.reps?date(i.due):'not scheduled'}.`}),
   h('div',{className:'dim',textContent:requirements(i,cfg).length?'Still needs: '+requirements(i,cfg).join('; '):'All mastery requirements met.'})))));
  if(!items.length)list.append(h('p',{textContent:'No items yet. Import material to begin.'}));
  only.onchange=draw;draw();
  return [h('h1',{textContent:'Memory Lock'}),only,list];
 },
 async match(items){return matching(h,btn,items.filter(i=>i.cid===matchId),render,(a,b)=>{a.mixups={...a.mixups,[b.id]:(a.mixups?.[b.id]||0)+1};tx(['items'],'readwrite',g=>g('items').put(a));});},
 async edit(items){
  if(!editing)return [h('p',{textContent:'Choose an item from the Library.'})];
  const {cid,item}=editing;
  const type=h('select',{ariaLabel:'Type'},['QA','TERM','FORMULA','LIST','SEQUENCE',...(item?.type==='CLOZE'?['CLOZE']:[])].map(t=>h('option',{textContent:t})));
  type.value=item?.type||'QA';
  const field=(label,value)=>h('textarea',{rows:3,ariaLabel:label,placeholder:label,value:value||''});
  const q=field('Question or prompt',item?.q),a=field('Answer (one per line for lists)',item?.a),hint=field('Hint (optional)',item?.hint),notes=field('Notes (optional)',item?.notes),tags=field('Tags, separated by commas (optional)',item?.tags?.join(', ')),msg=h('p',{ariaLive:'polite'});
  const place=h('select',{},(await all('collections')).map(c=>h('option',{value:c.id,textContent:`${c.subject}: ${c.title}`})));place.value=cid;
  const save=async copy=>{
    if(!q.value.trim()||!a.value.trim()){msg.textContent='Add both a question and an answer.';return;}
    const fresh={id:id(),created:Date.now(),due:Date.now()}, base=!item?fresh:copy?{type:item.type,...fresh}:item;
    await tx(['items'],'readwrite',g=>g('items').put({...base,cid:place.value,type:type.value,q:q.value.trim(),a:a.value.trim(),hint:hint.value.trim(),notes:notes.value.trim(),tags:[...new Set(tags.value.split(',').map(t=>t.trim()).filter(Boolean))],img}));
    editing=null;session=null;location.hash='library';
  };
  let img=item?.img||'';
  const preview=h('img',{className:'pic',alt:'Attached image preview',src:img,hidden:!img});
  const pick=h('input',{type:'file',accept:'image/png,image/jpeg,image/webp',ariaLabel:'Image (optional, up to 2 MB)',onchange:()=>{const f=pick.files[0];if(!f)return;if(f.size>2e6){msg.textContent='Choose an image under 2 MB.';return;}const r=new FileReader();r.onload=()=>{img=r.result;preview.src=img;preview.hidden=false;};r.readAsDataURL(f);}});
  return [h('h1',{textContent:item?'Edit item':'Add item'}),type,h('label',{},'Collection',place),q,a,hint,notes,tags,pick,preview,btn('Remove image',()=>{img='';pick.value='';preview.hidden=true;}),msg,h('div',{className:'row'},btn('Save item',()=>save(false),'go'),item?btn('Save as copy',()=>save(true)):null,btn('Cancel',()=>location.hash='library'))];
 }
};
Object.assign(pages,progressPages({h,btn,all,addItem:c=>tx(['items'],'readwrite',g=>g('items').put({id:id(),cid:c.from.cid,type:'CLOZE',q:c.q,a:c.a,hint:'',created:Date.now(),due:Date.now()})),render:()=>render(),config,start:(queue,mode)=>{if(!queue.length)return;keep(null);only=null;session={queue:[...queue],n:0,mode};location.hash='study';}}));
let away=0, left=null;
document.addEventListener('visibilitychange',()=>{if(document.hidden)left=Date.now();else if(left){away+=Date.now()-left;left=null;}});
const extras=settingsPages({h,btn,tx,all,render:()=>render(),config});
pages.settings=extras.settings;
pages.search=searchPage({h,btn,all,edit});
let latest=0;
async function render(){
 const mine=++latest;
 const {weakCount,weakWindow}=config();Object.assign(weakRule,{weakCount,weakWindow});
 const route=location.hash.slice(1).split('/')[0], page=pages[route]?route:'home';
 document.body.dataset.page=page;
 document.querySelectorAll('nav a,#more a').forEach(a=>a.hash==='#'+page?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 try{const out=(await pages[page](await all('items'))).flat(Infinity).filter(Boolean);if(mine===latest){view.replaceChildren(...out);if(document.activeElement===document.body)view.focus({preventScroll:true});}}
 catch(e){if(mine===latest)view.textContent='Could not load your data: '+e.message;}
}
applyPrefs();shell();
document.body.append(h('button',{className:'fab',textContent:'Ask Roxanne',onclick:()=>openRoxanne()}));
addEventListener('hashchange',render);
addEventListener('keydown',e=>{if(document.querySelector('dialog[open]')||!prefs().shortcuts||location.hash!=='#study'||e.target.matches('input,textarea,select')||(e.key===' '&&e.target.matches('button,summary')))return;
 if(e.key==='h'){const d=view.querySelector('details');if(d)d.open=!d.open;return;}
 if(e.key==='Escape'){location.hash='home';return;}
 const b=[...view.querySelectorAll('button')].find(b=>!b.closest('[hidden]')&&!b.hidden&&(e.key===' '?b.textContent==='Reveal answer':b.textContent.startsWith(e.key+' ')));
 if(b){e.preventDefault();b.click();}});
const sw=navigator.serviceWorker;
if(sw){
 let asked=false;
 sw.addEventListener('controllerchange',()=>{if(asked)location.reload();});
 sw.register('service-worker.js').then(reg=>{
  const offer=()=>{if(reg.waiting&&sw.controller&&!document.querySelector('.update'))document.body.append(h('div',{className:'card update',role:'status'},'A new version is ready. ',btn('Update now',()=>{asked=true;reg.waiting.postMessage('skip');},'go')));};
  offer();reg.addEventListener('updatefound',()=>reg.installing.addEventListener('statechange',offer));
 }).catch(()=>{});
}
navigator.storage?.persist?.();render();
