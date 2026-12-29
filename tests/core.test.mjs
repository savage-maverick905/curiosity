import test from 'node:test';import assert from 'node:assert';import {schedule,parse} from '../js/core.js';
test('first intervals and early practice',()=>{const a=schedule({},3,0);assert.equal(a.due,864e5);assert.equal(schedule(a,4,1).due,a.due);assert.equal(schedule(a,1,1).interval,6e4);});
test('parser',()=>{const r=parse('TITLE: T\r\n---\r\nTYPE: CLOZE\r\nTEXT: In {{amperes}}.\r\n---\r\nTYPE: QA\r\nQ: x');assert.equal(r.items[0].a,'amperes');assert.match(r.errors[0],/Line 6/);});
