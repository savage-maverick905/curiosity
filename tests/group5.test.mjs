import test from 'node:test';import assert from 'node:assert';
import {history,isWeak} from '../js/review.js';import {insights,recommend} from '../js/insights.js';
test('history is ordered and refreshes when logs grow',()=>{const l=[{item:'a',at:2,rating:1},{item:'a',at:1,rating:3}];assert.deepEqual(history(l,'a').map(x=>x.at),[1,2]);assert.ok(!isWeak({id:'a'},l));l.push({item:'a',at:3,rating:2});assert.ok(isWeak({id:'a'},l));});
test('10,000 items and 5,000 logs stay quick',()=>{const items=Array.from({length:10000},(_,n)=>({id:'i'+n,cid:'c',q:'q'+n,reps:1,due:0})),logs=Array.from({length:5000},(_,n)=>({item:'i'+n,at:n,rating:1}));
  const t=performance.now();insights(items,logs,[{id:'c',subject:'S'}]);recommend(items,logs);assert.ok(performance.now()-t<2000);});
import {find} from '../js/search.js';
test('search covers notes and tags',()=>assert.equal(find([{cid:'c',q:'x',a:'y',notes:'memo',tags:['exam']}],[],'memo exam').length,1));
