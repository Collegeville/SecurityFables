'use strict';
// SecurityFables checks: the content rules, the invented-names rules, the link checks, the two
// banks, and the published site (reviewed questions only).
const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, writeFileSync, readFileSync, cpSync, existsSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const Fables = require('../fables-core/fables.js');
const { loadContent } = require('../tools/content.js');
const { checkQuestion, renderScene, hostOf } = require('../tools/security.js');
const { build, buildBank, loadBank, FILES } = require('../tools/build-bank.js');

const ROOT = join(__dirname, '..');
const load = (root = ROOT) => loadContent(root, { checkQuestion });

test('the committed content passes every check', () => {
  assert.deepEqual(load().errors, []);
});

// A copy of the content with one question's YAML edited as text.
function withEdit(file, id, edit) {
  const root = mkdtempSync(join(tmpdir(), 'securityfables-'));
  cpSync(join(ROOT, 'content'), join(root, 'content'), { recursive: true });
  const path = join(root, 'content', 'questions', file);
  const text = readFileSync(path, 'utf8');
  const start = text.indexOf(`- id: ${id}\n`);
  const end = text.indexOf('\n- id: ', start + 1);
  const block = text.slice(start, end < 0 ? undefined : end);
  writeFileSync(path, text.replace(block, edit(block)));
  try { return load(root).errors; } finally { rmSync(root, { recursive: true }); }
}

test('the shared rules: a source, one best answer, a known type, a reviewer', () => {
  assert.deepEqual(withEdit('phishing.yml', 'ph-002', (b) => b), []);
  assert.ok(withEdit('phishing.yml', 'ph-002', (b) => b.replace('sources: [cisa-phishing]', 'sources: []')).some((e) => /no source/.test(e)));
  assert.ok(withEdit('phishing.yml', 'ph-002', (b) => b.replace('type: phishing', 'type: hacking')).some((e) => /unknown type/.test(e)));
  assert.ok(withEdit('phishing.yml', 'ph-002', (b) => b.replace('reviewed_by: MAH', 'reviewed_by: ""')).some((e) => /needs reviewed_by/.test(e)));
});

test('every name and address is invented: real domains and brands stop the build', () => {
  assert.ok(withEdit('phishing.yml', 'ph-001', (b) => b.replace('whose website is northbank.example', 'whose website is northbank.com')).some((e) => /"northbank\.com" is not an invented one/.test(e)));
  assert.ok(withEdit('phishing.yml', 'ph-001', (b) => b.replace('href: "https://northbank-secure.example/confirm"', 'href: "https://northbank-secure.net/confirm"')).some((e) => /northbank-secure\.net/.test(e)), 'a link to a real-looking domain');
  assert.ok(withEdit('phishing.yml', 'ph-002', (b) => b.replace('A message with perfect', 'A PayPal message with perfect')).some((e) => /brand names \("PayPal"\)/.test(e)));
  assert.ok(withEdit('links.yml', 'ln-003', (b) => b.replaceAll('northbamk.example', 'paypa1-login.example')).length === 0, 'a lookalike with a digit is not a brand word');
  assert.ok(withEdit('links.yml', 'ln-003', (b) => b.replaceAll('northbamk.example', 'secure-paypal.example')).some((e) => /contains a real brand/.test(e)), 'a brand hidden in an invented address');
});

test('link claims are checked by parsing the address', () => {
  assert.equal(hostOf('https://northbank.example@login-help.example/signin'), 'login-help.example');
  assert.equal(hostOf('https://northbank.example.account-verify.example/login'), 'northbank.example.account-verify.example');
  assert.equal(hostOf('http://plain.example/'), null, 'only https links');
  assert.ok(withEdit('links.yml', 'ln-002', (b) => b.replace('host: login-help.example\n      is: true', 'host: northbank.example\n      is: true')).some((e) => /link claim is wrong/.test(e)));
  assert.ok(withEdit('links.yml', 'ln-005', (b) => b.replace('host: help.northbank.example\n      is: true', 'host: help.northbank.example\n      is: false')).some((e) => /link claim is wrong/.test(e)));
  assert.ok(withEdit('links.yml', 'ln-005', (b) => b.replace('link: 1', 'link: 2')).some((e) => /doesn't have/.test(e)));
});

test('scenes are drawings: labeled, escaped, and never a form', () => {
  const page = renderScene({ kind: 'page', url: 'https://accounts.example/', title: '<b>Sign in</b>', body: 'x' });
  assert.ok(page.includes('a drawing, not a working form'));
  assert.ok(!/<(input|form|button|script)\b/i.test(page));
  assert.ok(!page.includes('<b>'));
  for (const q of load().questions.filter((x) => x.scene)) {
    const html = renderScene(q.scene);
    assert.ok(/Illustration:/.test(html), q.id);
    assert.ok(!/<(input|form|button|script|a)\b/i.test(html), `${q.id} has a live control or link`);
  }
});

test('the committed banks are what the builder makes', () => {
  const built = JSON.parse(JSON.stringify(build()));
  assert.deepEqual(loadBank(FILES.bank.file, FILES.bank.variable), built.bank);
  assert.deepEqual(loadBank(FILES.preview.file, FILES.preview.variable), built.preview);
});

test('the published bank holds reviewed questions only; the preview holds every question', () => {
  const { content } = build();
  const bank = loadBank(FILES.bank.file, FILES.bank.variable);
  const preview = loadBank(FILES.preview.file, FILES.preview.variable);
  const parts = (b) => [...b.daily.flatMap((d) => d.parts), ...b.unlimited];
  assert.ok(parts(bank).every((p) => p.review === 'reviewed'));
  assert.equal(preview.unlimited.length, content.questions.length);
  for (const p of parts(preview)) {
    assert.ok(p.researchShows && p.moral && p.sources.length, p.id);
    assert.ok(Number.isInteger(p.answer) && p.answer < p.choices.length, p.id);
  }
});

test('at launch, reviewed questions make a valid bank, and a played day never changes', () => {
  const { content } = build();
  const reviewed = content.questions.map((q) => ({ ...q, review: 'reviewed', reviewed_by: 'test' }));
  const opts = { firstDay: '2027-01-04', committed: null, name: 'test' };
  const first = buildBank(reviewed, content, { ...opts, today: '2027-01-04' });
  assert.deepEqual(Fables.validateBank(first), { ok: true, errors: [] });
  const tomorrow = buildBank(reviewed, content, { ...opts, today: '2027-01-05', committed: first });
  assert.deepEqual(tomorrow, first);
});

test('the published site never holds the preview, the review page or the content', () => {
  const out = mkdtempSync(join(tmpdir(), 'securityfables-site-'));
  try {
    const { siteBuilder } = require('../fables-core/build-site.js');
    siteBuilder({ root: ROOT, bank: 'SECURITYFABLES_BANK' }).buildSite('2026-12-14', out);
    assert.ok(existsSync(join(out, 'index.html')));
    for (const f of ['preview.html', 'review.html', join('puzzles', 'preview.js'), 'content']) assert.ok(!existsSync(join(out, f)), f);
  } finally {
    rmSync(out, { recursive: true });
  }
});

test('the vendored core matches its VERSION', () => {
  assert.equal(Fables.VERSION, readFileSync(join(ROOT, 'fables-core', 'VERSION'), 'utf8').trim());
});
