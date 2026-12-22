import test from 'node:test';
import assert from 'node:assert/strict';
import { findUpdate, isNewer } from '../electron/update.js';

test('порівняння версій', () => {
  for (const [a, b] of [['v0.1.1', '0.1.0'], ['0.10.0', '0.9.9'], ['v1.0.0', '0.99.99']]) {
    assert.ok(isNewer(a, b), `${a} новіша за ${b}`);
    assert.ok(!isNewer(b, a), `${b} не новіша за ${a}`);
  }
  for (const bad of ['0.1.0', 'v0.1.0', 'nightly', '', null, undefined, 'v2.0.0-beta']) assert.ok(!isNewer(bad, '0.1.0'), String(bad));
});

test('нова версія з GitHub; без інтернету чи релізів — тиша', async () => {
  const answer = (tag, ok = true) => async () => ({ ok, json: async () => ({ tag_name: tag }) });
  assert.equal(await findUpdate('0.1.0', answer('v0.2.0')), '0.2.0');
  assert.equal(await findUpdate('0.2.0', answer('v0.2.0')), null);
  assert.equal(await findUpdate('0.1.0', answer('v0.2.0', false)), null);
  assert.equal(await findUpdate('0.1.0', async () => { throw new Error('offline'); }), null);
  assert.equal(await findUpdate('0.1.0', async () => ({ ok: true, json: async () => { throw new SyntaxError('html'); } })), null);
});
