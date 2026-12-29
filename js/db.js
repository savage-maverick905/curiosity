const open=new Promise((ok,no)=>{const r=indexedDB.open('curiosity',1);
  r.onupgradeneeded=()=>['collections','items','logs'].forEach(s=>r.result.createObjectStore(s,{keyPath:'id'}));
  r.onsuccess=()=>ok(r.result); r.onerror=()=>no(r.error);});
export async function tx(stores,mode,fn){const db=await open;return new Promise((ok,no)=>{const t=db.transaction(stores,mode);let out;try{out=fn(n=>t.objectStore(n));}catch(e){t.abort();no(e);}t.oncomplete=()=>ok(out?.result);t.onabort=t.onerror=()=>no(t.error);});}
export const all=s=>tx([s],'readonly',g=>g(s).getAll());
