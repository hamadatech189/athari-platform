import test from 'node:test';
import assert from 'node:assert/strict';
import {cairoInput,cairoToUtc} from '../packages/shared/src/cairo-time.mjs';
test('Cairo scheduling uses winter and summer offsets, rejects nonexistent local times',()=>{
 assert.equal(cairoToUtc('2027-01-10T12:00'),'2027-01-10T10:00:00.000Z');
 assert.equal(cairoToUtc('2027-07-10T12:00'),'2027-07-10T09:00:00.000Z');
 assert.equal(cairoInput('2027-07-10T09:00:00.000Z'),'2027-07-10T12:00');
 assert.equal(cairoToUtc('2027-02-30T12:00'),undefined);
 assert.equal(cairoToUtc('2027-04-30T00:30'),undefined);
});
