const P={"home": "<path d=\"M3 11l9-8 9 8v10h-6v-7H9v7H3z\"/>", "library": "<path d=\"M4 4v16M9 4v16M14 6l5 14\"/>", "study": "<path d=\"M12 3l10 5-10 5L2 8zM2 13l10 5 10-5\"/>", "insights": "<path d=\"M12 5a3.5 3.5 0 0 0-7 1 4 4 0 0 0-1 7 4 4 0 0 0 8 4zM12 5a3.5 3.5 0 0 1 7 1 4 4 0 0 1 1 7 4 4 0 0 1-8 4M12 5v14\"/>", "more": "<circle cx=\"5\" cy=\"12\" r=\"1\"/><circle cx=\"12\" cy=\"12\" r=\"1\"/><circle cx=\"19\" cy=\"12\" r=\"1\"/>", "dots": "<circle cx=\"12\" cy=\"5\" r=\"1\"/><circle cx=\"12\" cy=\"12\" r=\"1\"/><circle cx=\"12\" cy=\"19\" r=\"1\"/>", "lock": "<path d=\"M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4\"/>", "import": "<path d=\"M12 16V4M7 9l5-5 5 5M4 16v4h16v-4\"/>", "search": "<circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"M21 21l-5-5\"/>", "settings": "<path d=\"M4 7h9M18 7h2M4 17h2M11 17h9\"/><circle cx=\"15.5\" cy=\"7\" r=\"2.5\"/><circle cx=\"8.5\" cy=\"17\" r=\"2.5\"/>", "progress": "<path d=\"M4 4v16h16M8 14l4-4 3 3 5-6\"/>", "exam": "<path d=\"M13 2L4 14h7l-1 8 9-12h-7z\"/>", "streak": "<path d=\"M12 22a7 7 0 0 1-7-7c0-5 5-7 5-13 5 3 9 8 9 13a7 7 0 0 1-7 7z\"/>", "new": "<path d=\"M12 5v14M5 12h14\"/>", "weak": "<path d=\"M3 12h4l3-8 4 16 3-8h4\"/>", "star": "<circle cx=\"12\" cy=\"9\" r=\"6\"/><path d=\"M8 14l-1 8 5-3 5 3-1-8\"/>", "due": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7v5l3 2\"/>", "menu": "<path d=\"M3 4h18v16H3zM9 4v16\"/>"};
export const icon=n=>{const s=document.createElement('span');s.className='ic';s.ariaHidden='true';s.innerHTML=`<svg viewBox="0 0 24 24">${P[n]||''}</svg>`;return s;};
export function shell(){
  document.querySelectorAll('[data-i]').forEach(e=>e.prepend(icon(e.dataset.i)));
  const more=document.querySelector('#more'), r=document.documentElement;
  document.querySelector('#moreBtn').onclick=()=>more.showModal();
  more.onclick=e=>{if(e.target===more||e.target.closest('a'))more.close();};
  document.querySelector('#fold').onclick=()=>r.classList.toggle('folded');
  addEventListener('wheel',e=>{if(e.ctrlKey)e.preventDefault();},{passive:false});
  addEventListener('gesturestart',e=>e.preventDefault());
}
const el=(t,c,...k)=>{const e=document.createElement(t);e.className=c;e.append(...k);return e;};
export function group(nodes){const out=[];let box;for(const n of nodes.flat(Infinity).filter(Boolean)){if(n.tagName==='H2'){box=el('section','panel');out.push(box);}box?box.append(n):out.push(n);}return out;}
export const tiles=rows=>el('div','stats',...rows.map(([i,label,v])=>el('div','stat',icon(i),el('strong','',String(v)),el('span','',label))));
export function chart(rows,none){if(!rows.some(r=>r[1]))return el('p','dim',none);const max=Math.max(...rows.map(r=>r[1]));return el('div','chart',...rows.map(([t,n,x=''])=>{const bar=el('i','');bar.style.height=n/max*96+'px';const c=el('div','',el('b','',String(n)),bar,el('span','',t));c.title=`${t}: ${n}${x}`;return c;}));}
const ABOUT={Appearance:['star','Theme, colour, text size'],Study:['study','Goals, batch size, hints'],Memory:['insights','Review intervals and mastery'],Backup:['import','Export and restore'],Data:['library','Storage and reset'],'AI (Groq)':['exam','API key and model'],About:['home','Install and version']};
export function sections(nodes){
  const panels=nodes.filter(n=>n.className==='panel'), slug=p=>p.querySelector('h2').textContent.toLowerCase().replace(/\W+/g,''), open=panels.find(p=>slug(p)===location.hash.split('/')[1]);
  if(open){const h=open.querySelector('h2');return [el('a','back','‹ Settings'),el('h1','',h.textContent),open].map((n,i)=>{if(!i)n.href='#settings';if(i===2)h.remove();return n;});}
  return [...nodes.filter(n=>n.className!=='panel'),el('div','list',...panels.map(p=>{const t=p.querySelector('h2').textContent,[i,d]=ABOUT[t]||['settings',''];const a=el('a','',icon(i),el('span','',el('b','',t),el('small','',d)),el('em','','›'));a.href='#settings/'+slug(p);return a;}))];
}
