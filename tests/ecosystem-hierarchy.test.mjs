import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  PASMS_ECOSYSTEM_APPS,
  PASMS_ECOSYSTEM_HIERARCHY,
  PASMS_ECOSYSTEM_RULE,
  PASMS_FOCUS,
} from '../app/ecosystem-hierarchy.mjs';

test('PASMS ecosystem hierarchy order + focus + standalone components', () => {
  assert.deepEqual([...PASMS_ECOSYSTEM_HIERARCHY], ['PASMS', 'Pedalion', 'Skorz', 'Class Glasses']);
  assert.equal(PASMS_ECOSYSTEM_HIERARCHY[0], 'PASMS');
  assert.deepEqual([...PASMS_ECOSYSTEM_APPS], ['Pedalion', 'Skorz', 'Class Glasses']);
  assert.equal(PASMS_FOCUS, 'PASMS');
  assert.match(PASMS_ECOSYSTEM_RULE, /focus point/i);
  assert.match(PASMS_ECOSYSTEM_RULE, /standalone component/i);
  assert.match(PASMS_ECOSYSTEM_RULE, /system of record/i);
});

test('repo rules + canonical handoff + glossary preserve hierarchy invariant', () => {
  const order = 'PASMS → Pedalion → Skorz → Class Glasses';
  const required = ['AGENTS.md', 'README.md', 'GLOSSARY.md', 'docs/ecosystem-hierarchy.md', 'docs/adr/0001-pasms-ecosystem-hierarchy.md'];
  for (const path of required) {
    const text = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
    assert.ok(text.includes(order), `${path} must state ${order}`);
    assert.ok(/PASMS/i.test(text) && /standalone/i.test(text), `${path} must preserve standalone components`);
  }
  const agents = readFileSync(new URL('../AGENTS.md', import.meta.url), 'utf8');
  assert.ok(agents.includes('focus point'), 'AGENTS must name PASMS focus point');
  assert.ok(agents.includes('PASMS then Pedalion then Skorz then Class Glasses'), 'AGENTS must preserve requested hierarchy');
});
