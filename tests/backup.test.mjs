import test from 'node:test';import assert from 'node:assert';import {validate} from '../js/backup.js';import {buildQueue,DEFAULTS} from '../js/review.js';
test('backup validation and time limit',()=>{
  const d={app:'curiosity',version:2,collections:[{id:'c',title:'T'}],items:[{id:'i',cid:'c',q:'q',a:'a'}],logs:[]};
  assert.ok(validate(d));assert.throws(()=>validate({...d,collections:[]}));assert.throws(()=>validate({...d,logs:[{id:'l',item:'i',rating:9,at:1}]}));
  const now=Date.now(), used=[{item:'x',at:now,ms:60000}], due=[{id:'d',reps:1,interval:1,due:now-1}], c={...DEFAULTS,minutes:1};
  assert.equal(buildQueue([...due,{id:'n'}],used,c,now).queue.length,0);
});
