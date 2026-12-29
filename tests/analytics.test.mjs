import test from 'node:test';import assert from 'node:assert';import {sessions,filterLogs,recommend,duplicates,examTarget} from '../js/insights.js';
const items=[{id:'a',cid:'c',q:'Ohm?',reps:1,due:0},{id:'b',cid:'d',q:'ohm'}], D=864e5;
test('filters, active time, ranking, duplicates, exam target',()=>{
  const l=[{item:'a',at:5*D,rating:1,sid:1,ms:4000,hint:true},{item:'b',at:D,rating:3,sid:2,ms:1000}];
  assert.equal(filterLogs(l,items,[{id:'c',subject:'S'}],{subject:'S'}).length,1);
  assert.deepEqual([sessions(l)[0].seconds,sessions(l)[0].hints],[4,1]);
  assert.equal(recommend(items,l,5*D)[0].item.id,'a');assert.equal(duplicates(items)[0].length,2);
  const x=examTarget(items,{cids:['c','d'],date:new Date(7*D),minutes:30,intensity:1},l,5*D);
  assert.deepEqual([x.target,x.studied,x.queue.length],[1,1,0]);
});
import {similar,clozeSuggestions,insights} from '../js/insights.js';
test('suggestions and matching confusion',()=>{
  const t=(id,q,a,x={})=>({id,cid:'c',type:'TERM',q,a,...x});
  const l=[t('a','series resistor circuit','Current passes through every component equally',{mixups:{b:2}}),t('b','parallel resistor circuit','Voltage')];
  assert.equal(similar(l).length,0);assert.equal(similar([l[0],t('d','series resistor circuit law','x')]).length,1);
  const c=clozeSuggestions(l);assert.equal(c[0].a,'component');assert.equal(clozeSuggestions([...l,{type:'CLOZE',q:c[0].q,a:c[0].a}]).length,0);
  assert.ok(insights(l,[],[]).some(x=>x.key==='confused:a|b'));
});
