import {compare} from './compare.js';
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]];}return a;};
export function answerInput(h,btn,it){
  const blanks=(it.q.match(/_____/g)||[]).length, answers=it.a.split(', ');
  if(it.type==='CLOZE'&&blanks&&blanks===answers.length){
    const inputs=answers.map((a,i)=>h('input',{ariaLabel:`Blank ${i+1}`,placeholder:`Blank ${i+1}: starts with ${a[0]}, ${a.length} characters`}));
    return {el:h('div',{className:'row'},inputs),check:()=>inputs.map((x,i)=>`Blank ${i+1}: ${compare('QA',answers[i],x.value).score===100?'correct':'check again'}`).join('. ')};
  }
  if(it.type==='SEQUENCE'){
    const steps=it.a.split('\n').map(s=>s.replace(/^\s*([-*•]|\d+[.)])\s*/,'').trim()).filter(Boolean);
    let order=shuffle(steps), from=null; const el=h('ol');
    const move=(a,b)=>{if(b<0||b>=order.length)return;order.splice(b,0,...order.splice(a,1));draw();};
    const draw=()=>el.replaceChildren(...order.map((s,i)=>h('li',{className:'card',draggable:true,ondragstart:e=>{from=i;e.dataTransfer.setData('text',s);},ondragover:e=>e.preventDefault(),ondrop:e=>{e.preventDefault();move(from,i);}},s,' ',Object.assign(btn('Up',()=>move(i,i-1)),{ariaLabel:`Move up: ${s}`}),Object.assign(btn('Down',()=>move(i,i+1)),{ariaLabel:`Move down: ${s}`}))));
    draw();
    return {el,check:()=>`${order.filter((s,i)=>s===steps[i]).length} of ${steps.length} steps in the right place.`};
  }
  const box=h('textarea',{rows:3,ariaLabel:'Your answer',placeholder:'Type your answer from memory (optional)'});
  return {el:box,check:()=>{if(!box.value.trim())return '';const r=compare(it.type,it.a,box.value);return `Keyword match ${r.score}%. Missing: ${r.missing.join(', ')||'none'}. This is not a meaning check, so rate yourself.`;}};
}
export function matching(h,btn,items,again,missed){
  const pool=shuffle(items.filter(i=>i.type==='TERM'||i.type==='QA'));
  const set=pool.filter((x,n)=>pool.findIndex(y=>y.a===x.a)===n).slice(0,5);
  if(set.length<2)return [h('p',{textContent:'Matching needs at least two term or question items with different answers.'})];
  let picked=null,left=set.length,misses=0; const msg=h('p',{ariaLive:'polite',textContent:'Pick a term, then its match.'});
  const terms=set.map(i=>{const b=btn(i.q,()=>{picked?.b.classList.remove('go');picked?.b.setAttribute('aria-pressed','false');picked={i,b};b.classList.add('go');b.setAttribute('aria-pressed','true');});return b;});
  const defs=shuffle(set).map(i=>{const b=btn(i.a,()=>{if(!picked){msg.textContent='Pick a term first.';return;}
    if(picked.i!==i){misses++;missed?.(picked.i,i);msg.textContent='Not a match. Try again.';return;}
    b.disabled=picked.b.disabled=true;picked.b.classList.remove('go');picked=null;msg.textContent=--left?'Correct.':`All matched with ${misses} misses.`;});return b;});
  return [h('h1',{textContent:'Matching'}),msg,h('div',{className:'match'},h('div',{},terms),h('div',{},defs)),btn('Play again',again),h('p',{className:'dim',textContent:'Practice only: this does not change your review schedule.'})];
}
