const ls=(k,d='')=>{try{return localStorage.getItem(k)||d;}catch{return d;}};
export const aiOpts=()=>{try{return {groq:true,gemini:true,first:'gemini',three:false,...JSON.parse(ls('curiosityAI','{}'))};}catch{return {groq:true,gemini:true,first:'gemini',three:false};}};
export const setAI=(k,v)=>localStorage.setItem('curiosityAI',JSON.stringify({...aiOpts(),[k]:v}));
export const KEYNAME={groq:'curiosityGroqKey',gemini:'curiosityGeminiKey'};
const order=()=>{const o=aiOpts();return (o.first==='groq'?['groq','gemini']:['gemini','groq']).filter(p=>o[p]&&ls(KEYNAME[p]));};
export const hasKey=()=>order().length>0;
const models=p=>p==='groq'?[...new Set([ls('curiosityGroqModel','openai/gpt-oss-120b'),'qwen/qwen3.8-27b','openai/gpt-oss-20b'])]:['gemini-3.5-flash-lite','gemini-3.1-flash-lite'];
async function send(p,model,messages,json,max){
  let r;
  if(p==='groq')r=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+ls(KEYNAME.groq),'Content-Type':'application/json'},body:JSON.stringify({model,messages,max_completion_tokens:max,...(model.includes('gpt-oss')&&{reasoning_effort:'low'}),...(json&&{response_format:{type:'json_object'}})})});
  else{const sys=messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
    r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,{method:'POST',headers:{'x-goog-api-key':ls(KEYNAME.gemini),'Content-Type':'application/json'},body:JSON.stringify({...(sys&&{systemInstruction:{parts:[{text:sys}]}}),contents:messages.filter(m=>m.role!=='system').map(m=>({role:m.role==='assistant'?'model':'user',parts:[{text:m.content}]})),generationConfig:{maxOutputTokens:max*2,...(json&&{responseMimeType:'application/json'})}})});}
  const d=await r.json().catch(()=>null);
  if(!r.ok){const wait=+r.headers.get('retry-after')||parseFloat(d?.error?.details?.find(x=>x.retryDelay)?.retryDelay)||30;throw Object.assign(new Error(`${p} ${r.status}: ${d?.error?.message||'request failed'}`),{status:r.status,wait});}
  const text=p==='groq'?d.choices?.[0]?.message?.content:d.candidates?.[0]?.content?.parts?.filter(x=>!x.thought).map(x=>x.text||'').join('');
  if(!text)throw new Error(`${p} returned an empty reply`);
  return text.replace(/<think>[\s\S]*?<\/think>/g,'');
}
const cool={};
export async function complete(messages,{json=false,max=4000,say,only}={}){
  const list=(only?[only]:order()).flatMap(p=>models(p).map(m=>[p,m]));
  if(!list.length)throw new Error('Turn on an AI provider and add its key in Settings.');
  let last;
  for(let round=0;round<4;round++){
    for(const [p,m] of list){if(cool[m]>Date.now())continue;
      try{return await send(p,m,messages,json,max);}
      catch(e){last=e;if(e.status===429)cool[m]=Date.now()+e.wait*1000;say?.(`${m} unavailable, trying the next option…`);}}
    const wait=Math.min(...list.map(([,m])=>cool[m]||Infinity))-Date.now();
    if(!(wait<=65000))break;
    say?.(`Waiting ${Math.ceil(Math.max(wait,0)/1000)}s for the limit to reset…`);await new Promise(f=>setTimeout(f,Math.max(wait,0)+500));
  }
  throw last||new Error('All models are at their limit. Try again later.');
}
