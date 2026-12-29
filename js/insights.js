import {isWeak,history} from './review.js';
export function sessions(logs){
  const m=new Map();
  [...logs].sort((a,b)=>a.at-b.at).forEach(l=>{const k=l.sid??'earlier';if(!m.has(k))m.set(k,[]);m.get(k).push(l);});
  return [...m.values()].map(ls=>({start:ls[0].at,logs:ls,accuracy:Math.round(100*ls.filter(l=>l.rating>1).length/ls.length),
    end:ls.at(-1).at,mode:ls[0].mode||'recall',hints:ls.filter(l=>l.hint).length,
    seconds:Math.round(ls.reduce((t,l,i)=>t+(l.ms??(i?Math.min(l.at-ls[i-1].at,12e4):0)),0)/1000)})).reverse();
}
export function streak(logs,now=Date.now()){
  const days=new Set(logs.map(l=>new Date(l.at).toDateString())), d=new Date(now);
  if(!days.has(d.toDateString())) d.setDate(d.getDate()-1);
  let n=0; while(days.has(d.toDateString())){n++;d.setDate(d.getDate()-1);} return n;
}
export function insights(items,logs,cols){
  const out=[], by=new Map(items.map(i=>[i.id,i])), live=logs.filter(l=>by.has(l.item));
  const add=(key,title,why,list)=>list.length&&out.push({key,title,why,items:list});
  const missed=items.filter(i=>{const l=history(live,i.id);return l.length>=3&&l.filter(x=>x.rating===1).length>=2;});
  add('missed',`${missed.length} item(s) repeatedly missed`,'Rated Forgot 2 or more times across at least 3 reviews.',missed);
  const late=items.filter(i=>history(live,i.id).filter(l=>l.delayed&&l.rating===1).length>=2);
  add('forget',`${late.length} item(s) forgotten after a delay`,'Forgot 2 or more times when 20+ hours had passed. Extra practice may help.',late);
  [...new Set(cols.map(c=>c.subject))].forEach(s=>{const own=new Set(cols.filter(c=>c.subject===s).map(c=>c.id)), mine=items.filter(i=>own.has(i.cid)), ids=new Set(mine.map(i=>i.id)), l=live.filter(x=>ids.has(x.item));
    const acc=Math.round(100*l.filter(x=>x.rating>1).length/l.length);
    if(l.length>=10&&acc<70) add('subject:'+s,`${s}: ${acc}% self-rated recall`,`Based on ${l.length} reviews; flagged below 70%.`,mine.filter(i=>isWeak(i,live)));});
  const pairs={};const mix=(a,b,n)=>{if(by.has(a)&&by.has(b)){const k=[a,b].sort().join('|');pairs[k]=(pairs[k]||0)+n;}};
  live.filter(l=>l.confused).forEach(l=>mix(l.item,l.confused,1));
  items.forEach(i=>Object.entries(i.mixups||{}).forEach(([other,n])=>mix(i.id,other,n)));
  Object.entries(pairs).filter(([,n])=>n>=2).forEach(([k,n])=>{const p=k.split('|').map(x=>by.get(x));add('confused:'+k,`Possibly confused: ${p[0].q} / ${p[1].q}`,`Mixed up ${n} times in typed recall or matching.`,p);});
  const gaps=items.filter(i=>!i.reps);
  const unproven=items.filter(i=>!i.delayed&&history(live,i.id).length>=3);
  add('nodelay',`${unproven.length} item(s) lack delayed recall evidence`,'Rated at least 3 times, but never recalled 20+ hours later.',unproven);
  add('gaps',`${gaps.length} item(s) never reviewed`,'These have no recall evidence yet.',gaps);
  return out;
}
const DAY=864e5;
export const strength=(i,now=Date.now())=>i.reps&&i.interval?.9**(Math.max(0,now-i.last)/i.interval):0;
export function filterLogs(logs,items,cols,{from=0,to=Infinity,subject='',cid=''}={}){
  const home=new Map(items.map(i=>[i.id,i.cid])), sub=new Map(cols.map(c=>[c.id,c.subject]));
  return logs.filter(l=>{const c=home.get(l.item)??l.cid;return l.at>=from&&l.at<=to&&(!cid||c===cid)&&(!subject||sub.get(c)===subject);});
}
export function recommend(items,logs,now=Date.now(),exam=[]){
  return items.map(i=>{const r=[],add=(n,t)=>r.push([n,t]);
    if(i.reps&&i.due<now-DAY) add(40,'overdue'); else if(i.reps&&i.due<=now) add(25,'due');
    if(history(logs,i.id).some(l=>l.rating===1&&now-l.at<3*DAY)) add(20,'forgotten in the last 3 days');
    if(isWeak(i,logs)) add(15,'weak');
    if(i.lapses) add(Math.min(15,i.lapses*5),`${i.lapses} lapse(s)`);
    if(r.length&&exam.includes(i.cid)) add(10,'in your exam plan');
    return {item:i,score:r.reduce((t,x)=>t+x[0],0),reasons:r.map(x=>`${x[1]} +${x[0]}`)};
  }).filter(x=>x.score).sort((a,b)=>b.score-a.score);
}
export function duplicates(items){
  const seen=new Map();
  items.forEach(i=>{const k=i.q.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();if(!seen.has(k))seen.set(k,[]);seen.get(k).push(i);});
  return [...seen.values()].filter(g=>g.length>1);
}
export function examTarget(items,plan,logs,now=Date.now(),done=i=>false){
  const mine=items.filter(i=>plan.cids.includes(i.cid)), open=mine.filter(i=>!done(i)), ms=new Date(plan.date)-now;
  const days=Math.max(1,Math.ceil(ms/DAY)), need=Math.ceil(open.length*(plan.intensity||1)/days), fits=plan.minutes*3;
  const start=new Date(now).setHours(0,0,0,0), today=new Set(logs.filter(l=>l.at>=start).map(l=>l.item));
  const target=Math.min(need,fits,open.length), studied=mine.filter(i=>today.has(i.id)).length;
  const rank=i=>isWeak(i,logs)?0:i.reps&&i.due<=now?1:!i.reps?2:3;
  const sorted=open.filter(i=>!today.has(i.id)).sort((a,b)=>rank(a)-rank(b)||(a.last||0)-(b.last||0)).slice(0,Math.max(0,target-studied));
  const groups=Object.values(Object.groupBy?.(sorted,i=>i.cid)??{all:sorted}), queue=[];
  while(groups.some(g=>g.length)) groups.forEach(g=>g.length&&queue.push(g.shift()));
  return {mine,open,ms,days,target,studied,short:need>fits,queue};
}
const words=s=>new Set(s.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]);
export function similar(items){
  const out=[], groups={};
  items.filter(i=>i.type==='TERM'||i.type==='QA').forEach(i=>(groups[i.cid]??=[]).push([i,words(i.q)]));
  Object.values(groups).forEach(g=>g.slice(0,300).forEach(([a,x],n)=>g.slice(n+1,300).forEach(([b,y])=>{
    const both=[...x].filter(w=>y.has(w)).length, score=both/(x.size+y.size-both||1);
    if(score>=.6&&score<1) out.push([a,b]);})));
  return out;
}
const SKIP=new Set('about after again also because before being between could every their there these those through under using where which while would'.split(' '));
export function clozeSuggestions(items){
  const have=new Set(items.filter(i=>i.type==='CLOZE').map(i=>i.q));
  return items.filter(i=>(i.type==='TERM'||i.type==='QA')&&i.a.split(/\s+/).length>=5).flatMap(i=>{
    const word=(i.a.match(/\p{L}{5,}/gu)||[]).filter(w=>!SKIP.has(w.toLowerCase())).sort((a,b)=>b.length-a.length)[0];
    if(!word) return [];
    const q=`${i.q}: ${i.a.replace(word,'_____')}`;
    return have.has(q)?[]:[{from:i,q,a:word}];
  });
}
export function modeAdvice(i,logs){
  if(i.type==='SEQUENCE') return 'practise ordering the steps';
  if(i.type==='CLOZE') return 'fill in the blanks';
  if(i.type==='LIST') return 'list it from memory';
  return (i.type==='TERM'||i.type==='QA')&&isWeak(i,logs)?'try matching, then typed recall':'typed recall';
}
