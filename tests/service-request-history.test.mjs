import test from 'node:test';
import assert from 'node:assert/strict';
import { visibleServiceEvents } from '../src/services/serviceRequestHistory.mjs';

test('history projects only public event types and allowed details', () => {
  const result = visibleServiceEvents([
    {kind:'internal_note_added',detail:'private staff message',created_at:'t1'},
    {kind:'quote_issued',detail:'raw quote snapshot',created_at:'t2',actor_id:'private'},
    {kind:'status_changed',detail:'Please provide details',created_at:'t3'},
    {kind:'unknown_new_event',detail:'not reviewed',created_at:'t4'},
    null,
  ]);
  assert.deepEqual(result,[
    {kind:'quote_issued',detail:'',created_at:'t2'},
    {kind:'status_changed',detail:'Please provide details',created_at:'t3'},
  ]);
  assert.deepEqual(visibleServiceEvents(null),[]);
});
