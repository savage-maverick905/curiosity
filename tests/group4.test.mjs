import test from 'node:test';import assert from 'node:assert';import {readFileSync,readdirSync} from 'node:fs';
import {schedule} from '../js/core.js';import {validate} from '../js/backup.js';import {isWeak,weakRule} from '../js/review.js';import {find} from '../js/search.js';
test('custom first intervals',()=>{assert.equal(schedule({},3,0,0,{goodDays:2}).due,2*864e5);assert.equal(schedule({},1,0,0,{forgotMin:5}).due,3e5);});
test('weak threshold',()=>{const l=[1,3,2].map((rating,at)=>({item:'a',rating,at}));assert.ok(isWeak({id:'a'},l));weakRule.weakCount=3;assert.ok(!isWeak({id:'a'},l));weakRule.weakCount=2;});
test('backup rejects repeated ids and damaged numbers',()=>{const c={id:'c',title:'T',subject:'S'},i={id:'i',cid:'c',q:'q',a:'a'},d={app:'curiosity',version:2,collections:[c],items:[i],logs:[]};
  assert.ok(validate(d));assert.throws(()=>validate({...d,items:[i,i]}));assert.throws(()=>validate({...d,items:[{...i,due:'soon'}]}));});
test('search',()=>assert.equal(find([{cid:'c',q:'Ohm law',a:'V = IR'}],[{id:'c',title:'Basics',subject:'Physics'}],'ohm phys').length,1));
test('service worker lists every module',()=>{const sw=readFileSync(new URL('../service-worker.js',import.meta.url),'utf8');for(const f of readdirSync(new URL('../js',import.meta.url)))assert.ok(sw.includes("'js/"+f+"'"),f);});
