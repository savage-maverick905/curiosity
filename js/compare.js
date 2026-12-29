const norm=s=>s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
const STOP=new Set('a an the is are of to in on and or that it its for with by as be'.split(' '));
function near(a,b){ // exact, or one edit for words of 5+ letters (never numbers)
  if(a===b) return true;
  if(Math.min(a.length,b.length)<5||/\d/.test(a+b)||Math.abs(a.length-b.length)>1) return false;
  let i=0; while(i<a.length&&a[i]===b[i]) i++;
  return [[1,1],[1,0],[0,1]].some(([x,y])=>a.slice(i+x)===b.slice(i+y));
}
export function compare(type,expected,typed){
  let found=[],missing=[];
  if(type==='LIST'||type==='SEQUENCE'){
    const clean=s=>s.split(type==='SEQUENCE'?/\n/:/\n|,|;/).map(l=>norm(l.replace(/^\s*([-*•]|\d+[.)])\s*/,''))).filter(Boolean);
    const got=clean(typed);
    clean(expected).forEach((e,n)=>{const k=type==='SEQUENCE'?(got[n]&&near(e,got[n])?n:-1):got.findIndex(g=>near(e,g));
      if(k<0) missing.push(e); else {found.push(e); if(type==='LIST') got.splice(k,1);}});
  } else {
    const words=norm(typed).split(' ');
    const all=norm(expected).split(' '), keys=all.filter(w=>!STOP.has(w));
    (keys.length?keys:all).forEach(w=>(words.some(x=>near(w,x))?found:missing).push(w));
  }
  return {found,missing,score:Math.round(100*found.length/(found.length+missing.length||1))};
}
