import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simhash, hamming, roleKey, comparability, annotateComparisons, SAME_RESUME_MAX_DISTANCE } from '../lib/compare.js';

const S = 'secret';
const base = `Jane Citizen People and Culture Manager. Acme Hotels 2019 to 2025. Led HR for 300 staff across five venues.
Reduced turnover by 35% in two years through onboarding redesign and manager coaching. Saved $2M in agency fees by building an internal recruitment team.
Ran payroll for 300 staff, managed employee relations cases, introduced engagement surveys with 82% participation.
Previously HR Advisor at Sofitel Sydney 2016 to 2019 supporting 450 staff, award winning graduate program, policy rewrite, WHS compliance audits.
Education Bachelor of Business Human Resource Management Western Sydney University. Skills workforce planning, ER, change management, HRIS.`;
const edited = base
  .replace('Reduced turnover by 35% in two years', 'Cut annual turnover 35% in 24 months')
  .replace('Ran payroll for 300 staff,', 'Owned end to end payroll for 300 staff,')
  .replace('Skills workforce planning', 'Core skills: workforce planning, capability frameworks');
const other = `Marcus Lee Senior Software Engineer. Built distributed payment systems in Go and Kotlin processing 4 million transactions daily.
Led a team of six engineers, migrated monolith to services on Kubernetes, reduced p99 latency from 900ms to 120ms.
Previously backend developer at a fintech startup, implemented fraud detection pipeline with Kafka and Flink, on call rotation lead.
Education Bachelor of Computer Science UNSW. Skills Go, Kotlin, Postgres, AWS, Terraform, observability, system design interviews.`;

test('edited versions of the same resume are close; different resumes are far', () => {
  const a = simhash(base, S), b = simhash(edited, S), c = simhash(other, S);
  const dEdit = hamming(a, b), dOther = hamming(a, c);
  assert.ok(dEdit <= SAME_RESUME_MAX_DISTANCE, `edit distance ${dEdit}`);
  assert.ok(dOther > SAME_RESUME_MAX_DISTANCE, `other distance ${dOther}`);
  assert.ok(!/jane|turnover/.test(a), 'hash holds no text');
});

test('role keys normalise small differences only', () => {
  assert.equal(roleKey('Sr. HR Business Partner'), roleKey('senior hr business partner'));
  assert.notEqual(roleKey('HR Manager'), roleKey('Head of People'));
});

test('annotations: comparable, different role, different resume', () => {
  const mk = (id, role, text, score, owner = 'o1') => ({ result_id: id, role_key: roleKey(role), doc_fingerprint: owner, doc_simhash: simhash(text, S), overall_score: score });
  const rows = annotateComparisons([
    mk('1', 'HR Manager', base, 52),
    mk('2', 'HR Manager', edited, 61),            // revised: comparable +9
    mk('3', 'Head of People', edited, 48),        // new role: not comparable
    mk('4', 'HR Manager', other, 70, 'o2'),       // someone else's resume
    mk('5', 'HR Manager', edited, 64),            // compared to #4 (latest same role) -> different resume
  ]);
  assert.deepEqual(rows.map(r => [r.comparison, r.delta]), [
    ['first', null], ['comparable', 9], ['different_role', null], ['different_resume', null], ['different_resume', null],
  ]);
  assert.equal(comparability(rows[0], rows[1]), 'comparable');
});
