const DAY=864e5;
export const DEFAULTS={goal:20,batch:20,newLimit:10,subject:'',sessions:3,delayed:1,days:21,minutes:0,weakCount:2,weakWindow:5,forgotMin:1,hardMin:10,goodDays:1,easyDays:3};
export const weakRule={weakCount:2,weakWindow:5};
export function requirements(i,c=DEFAULTS){
  const out=[], s=c.sessions-(i.sids?.length||0), d=c.delayed-(i.delayed||0);
  if(s>0) out.push(`${s} more successful recall(s) in separate sessions`);
  if(d>0) out.push(`${d} more delayed recall(s), 20 hours or more apart`);
  if((i.interval||0)<c.days*DAY) out.push(`review interval of at least ${c.days} days`);
  return out;
}
export function stage(i,c=DEFAULTS){
  if(!i.reps) return 'New';
  if(i.interval<DAY) return 'Learning';
  if(!requirements(i,c).length) return 'Mastered';
  return (i.delayed||0)>0&&i.interval>=7*DAY?'Retained':'Reinforcing';
}
export function isWeak(i,logs){
  const last=logs.filter(l=>l.item===i.id).sort((a,b)=>a.at-b.at).slice(-weakRule.weakWindow);
  return last.filter(l=>l.rating<3).length>=Math.min(weakRule.weakCount,weakRule.weakWindow);
}
export function buildQueue(items,logs,c=DEFAULTS,now=Date.now()){
  const today=new Date(now).setHours(0,0,0,0);
  const first={};logs.forEach(l=>first[l.item]=Math.min(first[l.item]??l.at,l.at));
  const room=Math.max(0,c.newLimit-Object.values(first).filter(t=>t>=today).length);
  const rank=i=>i.due<now-DAY?0:i.interval<DAY?1:isWeak(i,logs)?2:3;
  const due=items.filter(i=>i.reps&&i.due<=now).map(i=>[rank(i),i]).sort((a,b)=>a[0]-b[0]||a[1].due-b[1].due).map(x=>x[1]);
  const fresh=items.filter(i=>!i.reps).slice(0,room);
  const overdue=due.filter(i=>i.due<now-DAY).length, used=logs.reduce((t,l)=>t+(l.at>=today?l.ms||0:0),0);
  const left=c.minutes?Math.ceil(Math.max(0,c.minutes*6e4-used)/2e4):Infinity;
  return {due,fresh,overdue,queue:[...due,...(left?fresh:[])].slice(0,Math.min(c.batch,Math.max(overdue,left)))};
}
