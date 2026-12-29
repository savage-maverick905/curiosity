import {sessions,streak,insights,strength,filterLogs,recommend,duplicates,examTarget,similar,clozeSuggestions,modeAdvice} from './insights.js';
import {group,tiles,chart} from './ui.js';
import {stage,isWeak,history} from './review.js';
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d;}catch{return d;}};
const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch{}};
export function progressPages({h,btn,all,render,start,config,addItem}){
  return {
    async insights(items){
      const logs=await all('logs'), cols=await all('collections'), off=read('curiosityIntelligenceOff',false);
      const toggle=btn(off?'Enable intelligence':'Disable intelligence',()=>{write('curiosityIntelligenceOff',!off);render();});
      const title=h('h1',{textContent:'Curiosity Intelligence'});
      if(off) return [title,toggle];
      const hidden=read('curiosityDismissed',[]), snoozed=read('curiositySnoozed',{});
      const list=insights(items,logs,cols).filter(x=>!hidden.includes(x.key)&&!(snoozed[x.key]>Date.now()));
      duplicates(items).slice(0,10).forEach(g=>{const key='dup:'+g.map(i=>i.id).sort().join();if(!hidden.includes(key))list.push({key,title:'Possible duplicate: '+g[0].q,why:'Questions match after ignoring case and punctuation. Nothing is changed automatically.',items:g});});
      similar(items).slice(0,10).forEach(g=>{const key='sim:'+g.map(i=>i.id).sort().join();if(!hidden.includes(key)&&!(snoozed[key]>Date.now()))list.push({key,title:`Similar: ${g[0].q} / ${g[1].q}`,why:'The questions share most of their words. This is not evidence that you confuse them.',items:g});});
      const feedback=read('curiosityFeedback',{}), rate=(k,v)=>{write('curiosityFeedback',{...feedback,[k]:v});render();};
      list.sort((a,b)=>(feedback[a.key]==='down')-(feedback[b.key]==='down'));
      const today=new Date().toDateString(), saved=read('curiosityPlan',{}), plan=saved.day===today?saved:{};
      const ranked=recommend(items,logs,Date.now(),read('curiosityExam',{cids:[]}).cids).map(x=>x.item);
      const pool=[...ranked,...items.filter(i=>!i.reps).slice(0,config().newLimit)], suggested=Math.min(pool.length,config().goal);
      const size=h('input',{type:'number',min:1,max:pool.length,value:plan.size||suggested,ariaLabel:'Items in today’s plan'});
      const savePlan=v=>{write('curiosityPlan',{day:today,...v});render();};
      const planCard=!pool.length||plan.dismissed?null:h('div',{className:'card'},h('strong',{textContent:plan.size?`Today’s plan: ${plan.size} items`:`Suggested batch: ${suggested} items`}),
        h('div',{textContent:`${ranked.length} items need attention; your daily goal is ${config().goal}.`}),size,
        h('div',{className:'row'},btn(plan.size?'Update plan':'Accept plan',()=>savePlan({size:Math.max(1,Math.round(+size.value)||suggested)}),'go'),plan.size?btn('Start plan',()=>start(pool.slice(0,plan.size),'plan')):null,btn('Dismiss for today',()=>savePlan({dismissed:true}))));
      const cloze=clozeSuggestions(items).slice(0,5).map(c=>h('div',{className:'card'},h('strong',{textContent:'Cloze suggestion'}),h('div',{textContent:`${c.q}\nAnswer: ${c.a}`}),btn('Save as new item',async()=>{await addItem(c);render();})));
      const next=recommend(items,logs,Date.now(),read('curiosityExam',{cids:[]}).cids).slice(0,10);
      const record=i=>`${i.q}: ${history(logs,i.id).slice(-5).map(l=>['Forgot','Hard','Good','Easy'][l.rating-1]+' '+new Date(l.at).toLocaleDateString()).join(', ')||'no reviews'}`;
      return [title,h('p',{className:'dim',textContent:logs.length<10?`Not enough review data yet (${logs.length} reviews). Study more for reliable insights.`:`Inferences from ${logs.length} self-rated reviews, computed on this device.`}),
        tiles([['study','Reviews logged',logs.length],['weak','Need attention',ranked.length],['new','Never reviewed',items.filter(i=>!i.reps).length]]),
        h('section',{className:'panel'},h('h2',{textContent:'Review workload, next 7 days'}),chart([...Array(7)].map((_,n)=>{const a=new Date().setHours(0,0,0,0)+n*864e5;return [new Date(a).toLocaleDateString(undefined,{weekday:'short'}),items.filter(i=>i.reps&&i.due<a+864e5&&(!n||i.due>=a)).length];}),'No reviews scheduled yet. Study a few items to see your forecast.')),
        planCard,
        next.length?h('div',{className:'card'},h('strong',{textContent:'Study next'}),next.map(x=>h('div',{textContent:`${x.item.q} (${x.reasons.join(', ')}). Suggested: ${modeAdvice(x.item,logs)}.`})),btn('Study these',()=>start(next.map(x=>x.item),'recommended'),'go')):null,
        list.map(x=>h('div',{className:'card'},h('strong',{textContent:x.title}),h('details',{},h('summary',{textContent:'Why this?'}),x.why,h('div',{textContent:x.items.slice(0,10).map(record).join('\n')})),
          h('div',{className:'row'},btn('Study these',()=>start(x.items.slice(0,20),'targeted'),'go'),h('details',{className:'menu'},h('summary',{textContent:'Options'}),btn(feedback[x.key]==='up'?'Marked helpful':'Helpful',()=>rate(x.key,'up')),btn(feedback[x.key]==='down'?'Marked not helpful':'Not helpful',()=>rate(x.key,'down')),btn('Snooze 7 days',()=>{write('curiositySnoozed',{...snoozed,[x.key]:Date.now()+7*864e5});render();}),btn('Dismiss',()=>{write('curiosityDismissed',[...hidden,x.key]);render();}))))),
        cloze,
        h('div',{className:'row'},btn('Restore hidden insights',()=>{write('curiosityDismissed',[]);write('curiositySnoozed',{});render();}),toggle)];
    },
    async exam(items){
      const cols=await all('collections'), logs=await all('logs'), plan=read('curiosityExam',{date:'',cids:[],minutes:30,intensity:1});
      const date=h('input',{type:'datetime-local',value:plan.date}), minutes=h('input',{type:'number',min:5,value:plan.minutes});
      const level=h('select',{},[[1,'Light: 1 pass'],[2,'Steady: 2 passes'],[3,'Intense: 3 passes']].map(([value,textContent])=>h('option',{value,textContent})));level.value=plan.intensity||1;
      const boxes=cols.map(c=>h('input',{type:'checkbox',value:c.id,checked:plan.cids.includes(c.id)}));
      const form=[h('label',{},'Exam date and time',date),h('label',{},'Minutes available per day',minutes),h('label',{},'Intensity',level),cols.map((c,n)=>h('label',{},boxes[n],` ${c.subject}: ${c.title}`)),
        btn('Save plan',()=>{write('curiosityExam',{date:date.value,minutes:Math.max(5,+minutes.value||30),intensity:+level.value,cids:boxes.filter(b=>b.checked).map(b=>b.value)});render();},'go')];
      const out=[h('h1',{textContent:'Exam Rush'}),h('section',{className:'panel'},form.flat())], x=examTarget(items,plan,logs,Date.now(),i=>stage(i,config())==='Mastered');
      if(plan.date&&x.ms>0&&x.mine.length){
        out.push(h('div',{className:'card',textContent:`${Math.floor(x.ms/864e5)}d ${Math.floor(x.ms/36e5%24)}h left. ${x.open.length} of ${x.mine.length} not mastered.\nToday: ${x.studied} studied, target ${x.target} (estimate at 20 seconds each).${x.short?'\nYour daily time is too short for this intensity.':''}`}),
          x.queue.length?btn('Start exam practice',()=>start(x.queue,'exam'),'go'):h('p',{textContent:'Today’s target is done.'}),
          h('p',{className:'dim',textContent:'Early practice does not lengthen review intervals; a Forgot rating still resets the item.'}));
      } else if(plan.date) out.push(h('p',{textContent:x.ms<=0?'That exam date has passed.':'Select at least one collection with items.'}));
      return out;
    },
    async progress(items){
      const logs=await all('logs'), cols=await all('collections'), f=read('curiosityFilter',{range:30,subject:'',cid:'',a:'',b:''}), today=new Date().setHours(0,0,0,0);
      const set=(k,v)=>{write('curiosityFilter',{...f,[k]:v});render();};
      const select=(k,label,opts)=>{const e=h('select',{ariaLabel:label,onchange:()=>set(k,e.value)},opts.map(([value,textContent])=>h('option',{value,textContent})));e.value=f[k];return e;};
      const date=(k,label)=>h('label',{},label,h('input',{type:'date',value:f[k],onchange:e=>set(k,e.target.value)}));
      const custom=f.range==='custom', from=custom?(f.a?+new Date(f.a+'T00:00'):0):+f.range?today-(f.range-1)*864e5:0;
      const to=custom&&f.b?+new Date(f.b+'T23:59:59.999'):Infinity;
      const scope=filterLogs(logs,items,cols,{subject:f.subject,cid:f.cid}), l=scope.filter(x=>x.at>=from&&x.at<=to), past=sessions(l);
      const mine=items.filter(i=>(!f.cid||i.cid===f.cid)&&(!f.subject||cols.find(c=>c.id===i.cid)?.subject===f.subject));
      const pct=a=>a.length?Math.round(100*a.filter(x=>x.rating>1).length/a.length)+'%':'no data';
      const tally=a=>Object.entries(a.reduce((o,k)=>({...o,[k]:(o[k]||0)+1}),{})).map(([k,v])=>`${k}: ${v}`).join(', ')||'none';
      const day=n=>{const d=new Date(today);d.setDate(d.getDate()+n);return d;};
      const count=(a,b)=>scope.filter(x=>x.at>=a&&x.at<b);
      const seen=mine.filter(i=>i.reps), est=seen.length?Math.round(100*seen.reduce((t,i)=>t+strength(i),0)/seen.length)+'%':'no data';
      const name=i=>items.find(x=>x.id===i)?.q??'Deleted item';
      return group([h('h1',{textContent:'Progress'}),h('div',{className:'row'},
          select('range','Date range',[[1,'Today'],[7,'7 days'],[30,'30 days'],[90,'90 days'],[0,'All time'],['custom','Custom']]),
          select('subject','Subject',[['','All subjects'],...[...new Set(cols.map(c=>c.subject))].map(s=>[s,s])]),
          select('cid','Collection',[['','All collections'],...cols.map(c=>[c.id,c.title])])),
        custom?h('div',{className:'row'},date('a','From'),date('b','To')):null,
        tiles([['study','Reviews',l.length],['due','Minutes active',Math.round(past.reduce((t,s)=>t+s.seconds,0)/60)],['streak','Day streak',streak(logs)],['progress','Self-rated recall',pct(l)],['insights','Estimated strength',est],['library','Items',mine.length]]),
        h('p',{className:'dim',textContent:'Estimated strength is a model, not a measurement.'}),h('h2',{textContent:'Mastery'}),
        h('p',{textContent:`${tally(mine.map(i=>stage(i,config())))}`}),
        h('h2',{textContent:'Subjects'}),[...new Set(cols.map(c=>c.subject))].map(s=>{const a=filterLogs(l,items,cols,{subject:s});return h('p',{textContent:`${s}: ${a.length} reviews, ${pct(a)}`});}),
        h('h2',{textContent:'Weekly trend'}),chart([...Array(8)].map((_,n)=>{const d=day(-55+n*7),a=count(+d,+day(-48+n*7));return [d.toLocaleDateString(undefined,{month:'short',day:'numeric'}),a.length,`, ${pct(a)}`];}),'No reviews in the last 8 weeks.'),
        h('h2',{textContent:'Activity, last 35 days'}),h('div',{className:'cal'},[...Array(35)].map((_,n)=>{const d=day(n-34),c=count(+d,+day(n-33)).length;return h('span',{className:c?'on':'',title:`${d.toLocaleDateString()}: ${c} reviews`,ariaLabel:`${d.toLocaleDateString()}: ${c} reviews`,textContent:d.getDate()});})),
        h('h2',{textContent:'Due in the next 7 days'}),chart([...Array(7)].map((_,n)=>[day(n).toLocaleDateString(undefined,{weekday:'short'}),mine.filter(i=>i.reps&&i.due<+day(n+1)&&(!n||i.due>=+day(n))).length]),'Nothing scheduled this week.'),
        h('h2',{textContent:'History'}),h('div',{className:'row'},select('mode','Session mode',[['','All modes'],...[...new Set(past.map(s=>s.mode))].map(m=>[m,m])]),select('bad','Mistakes',[['','All sessions'],['1','With mistakes only']])),
        past.filter(s=>(!f.mode||s.mode===f.mode)&&(!f.bad||s.logs.some(x=>x.rating<3))).slice(0,30).map(s=>{const used=items.filter(i=>s.logs.some(x=>x.item===i.id)), bad=used.filter(i=>s.logs.some(x=>x.item===i.id&&x.rating<3));
          return h('div',{className:'card'},`${new Date(s.start).toLocaleString()} to ${new Date(s.end).toLocaleTimeString()}\n${s.mode}, ${[...new Set(used.map(i=>cols.find(c=>c.id===i.cid)?.title).filter(Boolean))].join(', ')}\n${s.logs.length} ratings, ${s.accuracy}% recalled, ${s.hints} hints, ${Math.ceil(s.seconds/60)||1} min`,
            h('details',{},h('summary',{textContent:'Details'}),s.logs.map(x=>h('div',{textContent:`${name(x.item)}: ${['Forgot','Hard','Good','Easy'][x.rating-1]}${x.from&&x.from!==x.to?`, ${x.from} → ${x.to} because of this rating`:''}`}))),
            h('div',{className:'row'},used.length?btn('Repeat session',()=>start(used,'repeat')):null,bad.length?btn('Review mistakes',()=>start(bad,'mistakes')):null));})]);
    }
  };
}
