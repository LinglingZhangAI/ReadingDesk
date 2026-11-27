const test=require('node:test');
const assert=require('node:assert/strict');
const {matchesTime}=require('../static/filters.js');
const now=Date.parse('2026-11-26T23:00:00+08:00');
const stamp=value=>Date.parse(value)/1000;
test('today uses Shanghai midnight rather than UTC midnight',()=>{
  assert.equal(matchesTime(stamp('2026-11-25T16:00:00Z'),'today',now),true);
  assert.equal(matchesTime(stamp('2026-11-25T15:59:59Z'),'today',now),false);
});
test('recent seven days includes today and six preceding calendar days',()=>{
  assert.equal(matchesTime(stamp('2026-11-20T00:00:00+08:00'),'week',now),true);
  assert.equal(matchesTime(stamp('2026-11-19T23:59:59+08:00'),'week',now),false);
});
test('calendar month and year have separate date boundaries',()=>{
  assert.equal(matchesTime(stamp('2026-10-31T22:00:00+08:00'),'thismonth',now),false);
  assert.equal(matchesTime(stamp('2026-10-31T22:00:00+08:00'),'month',now),true);
  assert.equal(matchesTime(stamp('2026-01-01T00:00:00+08:00'),'year',now),true);
  assert.equal(matchesTime(stamp('2025-12-31T23:59:59+08:00'),'year',now),false);
});
test('unknown dates appear only in all time and future dates are excluded',()=>{
  assert.equal(matchesTime(0,'all',now),true);
  assert.equal(matchesTime(undefined,'today',now),false);
  assert.equal(matchesTime(stamp('2026-11-27T00:00:00+08:00'),'year',now),false);
});
test('calendar selections filter exactly one Shanghai day',()=>{
  assert.equal(matchesTime(stamp('2026-11-23T16:00:00Z'),'2026-11-24',now),true);
  assert.equal(matchesTime(stamp('2026-11-24T15:59:59Z'),'2026-11-24',now),true);
  assert.equal(matchesTime(stamp('2026-11-24T16:00:00Z'),'2026-11-24',now),false);
});
