import test from 'node:test';import assert from 'node:assert';import {schedule} from '../js/core.js';import {stage,buildQueue} from '../js/review.js';
const D=864e5;
test('mastery needs separate sessions; a lapse removes it',()=>{let i={};let t=0;for(let n=0;n<4;n++){i=schedule(i,4,t,n);t=i.due;}assert.equal(stage(i),'Mastered');assert.equal(stage(schedule(i,1,t,9)),'Learning');
  let one={};t=0;for(let n=0;n<4;n++){one=schedule(one,4,t,'same');t=one.due;}assert.notEqual(stage(one),'Mastered');});
test('queue puts overdue first and caps new items',()=>{const q=buildQueue([{id:'n1'},{id:'n2'},{id:'d',reps:1,interval:D,due:0}],[],{batch:5,newLimit:1},5*D);assert.deepEqual(q.queue.map(i=>i.id),['d','n1']);});
