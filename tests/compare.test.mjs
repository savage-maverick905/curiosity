import test from 'node:test';import assert from 'node:assert';import {compare} from '../js/compare.js';
test('lists and spelling',()=>{assert.equal(compare('LIST','- Conduction\n- Convection','convection, conducton').score,100);assert.equal(compare('SEQUENCE','1. Plan\n2. Test','Test\nPlan').score,0);assert.equal(compare('QA','12 volts','13 volts').score,50);});
