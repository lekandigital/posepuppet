#!/usr/bin/env node
// lab-split.mjs — the split table's sorting, held by planted cases (09 Playtest Lab, 2026-12-25).
// Each case is a step as scenario.json records one; the rule it holds is in its name. No game, no browser.
//   node tools/playtest/tests/lab-split.mjs
import { sort } from '../lib/sorting.mjs';
const CASES = [
  ['a pass is passed', { state: 'played', class: 'pass', verdict: 'PASS: 8 of 8 checks' }, 'passed'],
  ['a failure is failed', { state: 'played', class: 'fail', verdict: 'FAIL: look' }, 'failed'],
  ['a harness that broke is failed, never skipped', { state: 'played', class: 'harness', verdict: null }, 'failed'],
  ['a run that wrote no record is failed', { state: 'failed to run', class: 'harness', why: 'exit 6' }, 'failed'],
  ['a policy that said SKIP is skipped, never passed', { state: 'played', class: 'unavailable', verdict: 'SKIP: first contact was at 6.5 m/s: not a fast-contact result; play it again' }, 'skipped'],
  ['a check that could not be made on the machine is skipped', { state: 'played', class: 'inconclusive', verdict: 'INCONCLUSIVE: could not be judged here: this browser grants pointer lock' }, 'skipped'],
  ['a PASS in words with a class that is not pass is NOT passed', { state: 'played', class: 'inconclusive', verdict: 'PASS: but a required fact is missing' }, 'skipped'],
  ['a class nobody knows is never promoted to a pass', { state: 'played', class: 'splendid', verdict: 'PASS' }, 'skipped'],
  ['a step with no class and no verdict is skipped, not passed', { state: 'played', class: undefined, verdict: null }, 'skipped'],
  ['a policy that is not in the tree is blocked', { state: 'not run', class: 'unavailable', why: '`tools/playtest/policies/deep-tour-keys.mjs` is not in this tree' }, 'blocked'],
  ['a feature that is not in the build is blocked', { state: 'played', class: 'unavailable', verdict: null, why: 'not in this build: wt-trace.mjs has no water piece' }, 'blocked'],
  ['a build that is not the meant one is blocked', { state: 'failed to run', class: 'environment', why: 'the served build is not the meant build' }, 'blocked'],
  ['a machine under its limit is blocked', { state: 'played', class: 'environment', verdict: null }, 'blocked'],
  ['a step never started is unrun', { state: 'not run', class: 'inconclusive', why: '--dry' }, 'unrun'],
  ['a control that behaved is a control, counted nowhere', { state: 'played', class: 'control', verdict: 'FAIL: the default interface is Astra\'s own frame' }, 'control'],
  ['a control that did not behave is failed', { state: 'played', class: 'control-unexpected', verdict: 'PASS: 11 of 11 checks' }, 'failed'],
  ['a pass whose own check did not hold is failed', { state: 'played', class: 'pass', verdict: 'PASS', expect: { ok: false, text: 'the step\'s own check' } }, 'failed'],
];
let ok = 0, bad = 0;
for (const [name, step, want] of CASES) { const got = sort(step); if (got === want) { ok++; console.log(`ok   ${name}`); } else { bad++; console.log(`FAIL ${name}: sorted as "${got}", wanted "${want}"`); } }
console.log(`\nlab-split: ${ok} of ${CASES.length}`);
process.exit(bad ? 1 : 0);
