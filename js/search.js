const FIELDS=['q','a','hint','notes','tags'];
export function find(items,cols,query,limit=50){
  const words=query.toLowerCase().split(/\s+/).filter(Boolean);
  if(!words.length) return [];
  const home=new Map(cols.map(c=>[c.id,c])), out=[];
  for(const item of items){
    const col=home.get(item.cid), text=[...FIELDS.map(k=>item[k]),col?.title,col?.subject].join(' ').toLowerCase();
    if(words.every(w=>text.includes(w))&&out.push({item,col})>=limit) break;
  }
  return out;
}
export function searchPage({h,btn,all,edit}){
  return async items=>{
    const cols=await all('collections'), out=h('div',{ariaLive:'polite'});
    let timer;
    const box=h('input',{type:'search',ariaLabel:'Search everything',placeholder:'Search questions, answers, hints, collections',oninput:()=>{clearTimeout(timer);timer=setTimeout(draw,150);}});
    const draw=()=>{const found=find(items,cols,box.value);
      out.replaceChildren(...(!found.length?[h('p',{className:'empty',textContent:box.value.trim()?'No matches. Try fewer or different words.':'Search your questions, answers, hints and collections.'})]:found.map(({item,col})=>h('div',{className:'card'},h('strong',{textContent:item.q}),h('div',{textContent:item.a}),h('div',{className:'dim',textContent:col?`${col.subject}, ${col.title}`:''}),btn('Edit',()=>edit(item.cid,item))))),
        ...(found.length===50?[h('p',{textContent:'Showing the first 50 matches. Add words to narrow the search.'})]:[]));};
    draw();
    return [h('h1',{textContent:'Search'}),box,out];
  };
}
