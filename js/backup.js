export const KEYS=['curiosityConfig','curiosityPrefs','curiosityExam','curiosityPlan','curiosityFilter','curiosityDismissed','curiositySnoozed','curiosityFeedback','curiosityIntelligenceOff','curiosityOnboarded'];
export const STORES=['collections','items','logs'];
export function validate(d,existing=[]){
  if(d?.app!=='curiosity'||![1,2].includes(d.version)||!STORES.every(n=>Array.isArray(d[n]))) throw Error('Not a supported Curiosity backup');
  const str=x=>typeof x==='string'&&x!=='';
  if(!STORES.every(n=>d[n].every(r=>r&&str(r.id)))) throw Error('A record has no valid id');
  if(!d.collections.every(c=>typeof c.title==='string')) throw Error('A collection has no title');
  const cols=new Set([...existing,...d.collections].map(c=>c.id));
  if(!d.items.every(i=>typeof i.q==='string'&&typeof i.a==='string'&&cols.has(i.cid))) throw Error('An item is incomplete or has no collection');
  if(!d.logs.every(l=>str(l.item)&&[1,2,3,4].includes(l.rating)&&Number.isFinite(l.at))) throw Error('A review record is invalid');
  if(!STORES.every(n=>new Set(d[n].map(r=>r.id)).size===d[n].length)) throw Error('The file repeats a record id');
  const num=x=>x===undefined||Number.isFinite(x);
  if(!d.collections.every(c=>c.subject===undefined||typeof c.subject==='string')) throw Error('A collection has a damaged subject');
  if(!d.items.every(i=>['due','last','interval','reps','ease'].every(k=>num(i[k]))&&(i.img===undefined||typeof i.img==='string')&&(i.notes===undefined||typeof i.notes==='string')&&(i.tags===undefined||Array.isArray(i.tags)&&i.tags.every(t=>typeof t==='string')))) throw Error('An item has damaged schedule or image data');
  return d;
}
