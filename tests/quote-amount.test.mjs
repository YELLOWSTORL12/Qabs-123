import test from 'node:test';
import assert from 'node:assert/strict';
import {parseQuoteAmount} from '../src/services/quoteAmount.mjs';
test('quote amount parsing uses exact integer cents and rejects ambiguous input',()=>{
  for(const [input,expected] of [['0',0],['1.2',120],['1.02',102],[' 99.99 ',9999],['1000000.00',100000000],['1000000.01',null],['-1',null],['1.999',null],['1,50',null],['1e3',null],['',null],['1.',null]]) assert.equal(parseQuoteAmount(input),expected,input);
});
