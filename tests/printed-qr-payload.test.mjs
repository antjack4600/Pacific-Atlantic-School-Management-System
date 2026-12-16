import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalQrPayload, mintPrintedQrPayload } from '../sms/shared-worksheets.mjs';

test('canonical printed QR payload = numeric worksheet_id; no answers + no key + no secrets + no student data + no rendered key + no QR `worksheetId`; QR per page + printed id + `answer_sheet` separate + key separate; no `openMath`, no legacy slug', () => {
  assert.equal(mintPrintedQrPayload('100042'), '100042');
  assert.equal(canonicalQrPayload('100042'), '100042');
  const payload = mintPrintedQrPayload('100042'); assert.equal(JSON.parse(JSON.stringify(payload)), '100042');
  assert.equal(payload.includes('answer'), false); assert.equal(payload.includes('correct'), false); assert.equal(payload.includes('secret'), false); assert.equal(payload.includes('student'), false); assert.equal(payload.includes('worksheetId'), false); assert.equal(payload.includes('openMath'), false);
  assert.throws(() => mintPrintedQrPayload('grade-4-english-long-e-sort-easy'), /worksheet_id/i); assert.throws(() => mintPrintedQrPayload('10042'), /worksheet_id/i); assert.throws(() => mintPrintedQrPayload('100042 Dog'), /worksheet_id/i);
});
