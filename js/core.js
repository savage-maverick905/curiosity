const MIN=6e4, DAY=864e5;
export function schedule(it, rating, now=Date.now(), sid=now, c={}){ // rating 1 Forgot, 2 Hard, 3 Good, 4 Easy
  const s={...it}; s.reps=(s.reps||0)+1;
  // Early practice never extends an interval; only forgetting changes it.
  if(it.last!=null && now<it.due && rating>1) return s;
  const gap=it.last==null?0:now-it.last;
  s.last=now; s.ease=s.ease||2.3;
  const iv=s.interval||0;
  if(rating===1){ if(iv>=DAY) s.lapses=(s.lapses||0)+1; s.ease=Math.max(1.3,s.ease-.2); s.streak=0; s.interval=(c.forgotMin||1)*MIN; s.sids=[]; s.delayed=0; }
  else {
    s.streak=(s.streak||0)+1;
    s.sids=[...new Set([...(s.sids||[]),sid])].slice(-20);
    if(gap>=20*36e5) s.delayed=(s.delayed||0)+1;
    if(rating===2){ s.ease=Math.max(1.3,s.ease-.15); s.interval=iv<DAY?(c.hardMin||10)*MIN:iv*1.2; }
    else if(rating===3) s.interval=iv<DAY?(c.goodDays||1)*DAY:iv*s.ease;
    else { s.interval=iv<DAY?(c.easyDays||3)*DAY:iv*s.ease*1.3; s.ease=Math.min(3,s.ease+.1); }
  }
  s.interval=Math.min(365*DAY,Math.max(MIN,s.interval)); s.due=now+s.interval; return s;
}
const KEYS='TYPE|Q|A|TERM|DEFINITION|TEXT|FORMULA|MEANING|VARIABLES|HINT';
export function parse(src){
  const meta={}, items=[], errors=[]; let block={}, key=null, start=1;
  const flush=()=>{
    if(!Object.keys(block).length) return;
    const t=(block.TYPE||'').toUpperCase();
    const [q,a]={QA:[block.Q,block.A],LIST:[block.Q,block.A],SEQUENCE:[block.Q,block.A],TERM:[block.TERM,block.DEFINITION],
      CLOZE:[block.TEXT?.replace(/\{\{.+?\}\}/g,'_____'),[...(block.TEXT||'').matchAll(/\{\{(.+?)\}\}/g)].map(m=>m[1]).join(', ')],
      FORMULA:[block.MEANING,[block.FORMULA,block.VARIABLES].filter(Boolean).join('\n')]}[t]||[];
    if(!q||!a||(t==='FORMULA'&&!block.FORMULA)) errors.push(`Line ${start}: ${t?`${t} block is missing a required field`:'block has no TYPE'}`);
    else items.push({type:t,q,a,hint:block.HINT||''});
    block={}; key=null;
  };
  src.replace(/^\uFEFF/,'').split(/\r?\n/).forEach((line,n)=>{
    if(line.trim()==='---'){flush(); start=n+2; return;}
    let m;
    if(!block.TYPE&&(m=line.match(/^(TITLE|SUBJECT|DESCRIPTION):\s*(.*)$/))) meta[m[1]]=m[2].trim();
    else if(m=line.match(new RegExp(`^(${KEYS}):\\s*(.*)$`))){key=m[1];block[key]=m[2].trim();}
    else if(key) block[key]=(block[key]+'\n'+line).trim();
    else if(line.trim()) errors.push(`Line ${n+1}: unrecognised text`);
  });
  flush(); return {meta,items,errors};
}
