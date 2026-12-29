import test from 'node:test';import assert from 'node:assert';import {sessions,insights} from '../js/insights.js';
test('evidence thresholds and deleted items',()=>{const items=[{id:'a',reps:3,q:'x'}], l=[1,1,3].map((rating,n)=>({item:'a',rating,at:n*1000,sid:1}));
  assert.equal(insights(items,l,[])[0].key,'missed');assert.equal(insights(items,l.slice(0,1),[]).length,0);assert.equal(insights([],l,[]).length,0);assert.equal(sessions(l)[0].seconds,2);});
