// Reads and checks a Fables game's written content: content/types.yml, styles.yml, sources.yml,
// and every file in content/questions/. The build stops on any problem, listing them all.
//
// Shared by ResearchFables, ChartFables, EthicsFables, SecurityFables and CheckFables: keep their
// copies the same. A game's own checks come in through loadContent's `checkQuestion` option
// (ChartFables: its charts, in tools/chart.js; SecurityFables: its scenes and links, in
// tools/security.js; CheckFables: its exchanges and numbers, in tools/checks.js).
//
// Checks, for every question:
//   - an id, used once; a type and style that exist
//   - a prompt, two to four choices with exactly one marked best: true, and research_shows
//   - at least one source, every source id known
//   - a review field, draft or reviewed; a reviewed question names who reviewed it and cites no
//     source marked verified: no
//   - in AI in Research, and any type marked ai_claims: true, no percentages and no AI tool names
//     (rates vary and go stale)
//   - in a passage type (`passages: true` in types.yml; ResearchFables' Reading Papers): a kind; the choices are the passage's own sentences (or "Nothing...");
//     a passage of three to five sentences, each choice 25 words or fewer; a sound passage's best
//     answer is "Nothing...", and only a sound passage's; a table question has a full table and
//     says it in words; table and too-smooth questions carry arithmetic claims, each one true
//     when computed, each number in it found in the question's own text, and a too-smooth
//     question shows its impossibility; no AI tool names
// And for every source: an id, kind, citation and url; a policy carries its checked date.
'use strict';
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const { parseYaml } = require('./yaml.js');

const ROOT = join(__dirname, '..');
const REVIEW = ['draft', 'reviewed'];
const KINDS = ['statement', 'guideline', 'consensus', 'policy', 'study', 'textbook', 'course'];
const VERIFIED = ['yes', 'partial', 'no'];
// Names of AI tools that must not appear in AI in Research questions (rule 4 of the spec).
const TOOL_NAMES = /\b(ChatGPT|GPT-?\d|Claude|Gemini|Bard|Copilot|Llama|Mistral|Perplexity|DeepSeek|Grok)\b/i;
const RP_KINDS = ['overclaiming', 'table', 'too-smooth', 'sound'];
const NOTHING = /^Nothing\b/;

// ---- the arithmetic in Reading Papers questions
// Each claim names one operation and what it should come to:
//   sum | product | mean: [a, b, ...]    difference: [a, b] (a - b)    ratio: [a, b] (a / b, times
//   `scale` if given)    percent: [part, whole]    percent_change: [from, to]
//     with equals: x (it comes to x) or not: x (it does not), rounded to `round` places (default 2)
//   greater: [a, b] (a > b)    increasing: [a, b, ...] (each larger than the last)
//   contains: [low, high] with value: v (low <= v <= high)
//     with is: true or false
// Mark the claim that shows a too-smooth passage's impossibility with flaw: true, unless it is
// already a not: or is: false claim.
const OPS = {
  sum: (xs) => xs.reduce((s, x) => s + x, 0),
  product: (xs) => xs.reduce((s, x) => s * x, 1),
  mean: (xs) => xs.reduce((s, x) => s + x, 0) / xs.length,
  difference: ([a, b]) => a - b,
  ratio: ([a, b], c) => (a / b) * (c.scale ?? 1),
  percent: ([a, b]) => (a / b) * 100,
  percent_change: ([a, b]) => ((b - a) / a) * 100,
  greater: ([a, b]) => a > b,
  increasing: (xs) => xs.every((x, i) => i === 0 || x > xs[i - 1]),
  contains: ([lo, hi], c) => lo <= c.value && c.value <= hi,
};
function checkArithmetic(claim) {
  const ops = Object.keys(OPS).filter((k) => k in claim);
  if (ops.length !== 1) return { problem: `an arithmetic claim needs exactly one of ${Object.keys(OPS).join(', ')}` };
  const op = ops[0];
  const xs = claim[op];
  if (!Array.isArray(xs) || !xs.every((x) => typeof x === 'number')) return { problem: `${op} needs a list of numbers` };
  const got = OPS[op](xs, claim);
  const numbers = [...xs, ...['equals', 'not', 'value', 'scale'].filter((k) => k in claim).map((k) => claim[k])];
  if (typeof got === 'boolean') {
    if (typeof claim.is !== 'boolean') return { problem: `${op} needs is: true or is: false` };
    return { ok: got === claim.is, shows: claim.is === false || claim.flaw === true, numbers, said: `${op} [${xs.join(', ')}] is ${got}, not ${claim.is}` };
  }
  const places = claim.round ?? 2;
  const r = Math.round(got * 10 ** places) / 10 ** places;
  if ('equals' in claim) return { ok: r === claim.equals, shows: claim.flaw === true, numbers, said: `${op} [${xs.join(', ')}] comes to ${r}, not ${claim.equals}` };
  if ('not' in claim) return { ok: r !== claim.not, shows: true, numbers, said: `${op} [${xs.join(', ')}] does come to ${claim.not}` };
  return { problem: `${op} needs equals: or not:` };
}
// Every number a question shows: in its passage, table, explanation and choices.
const numbersIn = (text) => (String(text).match(/-?\d[\d,]*(\.\d+)?/g) ?? []).map((n) => Number(n.replace(/,/g, '')));
const sentencesIn = (text) => String(text).split(/(?<=[.!?])\s+(?=[A-Z"(])/).filter((x) => x.trim());

function read(file) {
  return parseYaml(readFileSync(file, 'utf8'), file.replace(`${ROOT}/`, ''));
}

function loadContent(root = ROOT, { checkQuestion } = {}) {
  const dir = join(root, 'content');
  const errors = [];
  const types = read(join(dir, 'types.yml')) ?? [];
  const styles = read(join(dir, 'styles.yml')) ?? [];
  const sources = read(join(dir, 'sources.yml')) ?? [];
  const questions = readdirSync(join(dir, 'questions')).filter((f) => f.endsWith('.yml')).sort()
    .flatMap((f) => (read(join(dir, 'questions', f)) ?? []).map((q) => ({ ...q, file: `content/questions/${f}` })));

  const typeIds = new Set(types.map((t) => t.id));
  // Passage types get the Reading Papers rules. Without a flag, the type with id reading-papers.
  const flagged = types.filter((t) => t.passages === true).map((t) => t.id);
  const passageTypes = new Set(flagged.length ? flagged : ['reading-papers']);
  const styleIds = new Set(styles.map((s) => s.id));
  for (const t of types) if (!t.id || !t.name || !t.badge) errors.push(`types.yml: every type needs id, name and badge (${JSON.stringify(t)})`);
  for (const s of styles) if (!s.id || !s.name || !s.lead || !s.ask || !s.level) errors.push(`styles.yml: every style needs id, name, lead, ask and level (${s.id ?? '?'})`);

  const sourceById = new Map();
  for (const s of sources) {
    const where = `sources.yml ${s.id ?? '(no id)'}`;
    if (!s.id) { errors.push(`${where}: no id`); continue; }
    if (sourceById.has(s.id)) errors.push(`${where}: the id is used twice`);
    sourceById.set(s.id, s);
    if (!KINDS.includes(s.kind)) errors.push(`${where}: kind must be one of ${KINDS.join(', ')}`);
    if (!s.citation || !s.url) errors.push(`${where}: needs a citation and a url`);
    if (s.url && !/^https:\/\//.test(s.url)) errors.push(`${where}: the url must start with https://`);
    if (!VERIFIED.includes(s.verified)) errors.push(`${where}: verified must be yes, partial or no`);
    if (s.checked && !/^\d{4}-\d{2}-\d{2}$/.test(String(s.checked))) errors.push(`${where}: checked must be a date, YYYY-MM-DD`);
    if (s.kind === 'policy' && s.verified !== 'no' && !s.checked) errors.push(`${where}: a policy needs the date it was checked`);
  }

  const seen = new Set();
  for (const q of questions) {
    const where = `${q.file} ${q.id ?? '(no id)'}`;
    if (!q.id) errors.push(`${where}: no id`);
    else if (seen.has(q.id)) errors.push(`${where}: the id is used twice`);
    seen.add(q.id);
    if (!typeIds.has(q.type)) errors.push(`${where}: unknown type "${q.type}"`);
    if (!styleIds.has(q.style)) errors.push(`${where}: unknown style "${q.style}"`);
    for (const t of q.also ?? []) if (!typeIds.has(t)) errors.push(`${where}: "also" names an unknown type "${t}"`);
    if (!q.prompt) errors.push(`${where}: no prompt`);
    const choices = Array.isArray(q.choices) ? q.choices : [];
    if (choices.length < 2 || choices.length > 4) errors.push(`${where}: needs two to four choices`);
    if (choices.filter((c) => c?.best === true).length !== 1) errors.push(`${where}: exactly one choice must have best: true`);
    if (choices.some((c) => !c?.text)) errors.push(`${where}: every choice needs text`);
    if (new Set(choices.map((c) => c?.text)).size !== choices.length) errors.push(`${where}: two choices are the same`);
    if (!q.research_shows) errors.push(`${where}: no research_shows explanation`);
    const cited = Array.isArray(q.sources) ? q.sources : [];
    if (!cited.length) errors.push(`${where}: no source`);
    for (const id of cited) if (!sourceById.has(id)) errors.push(`${where}: unknown source "${id}"`);
    if (!('review' in q)) errors.push(`${where}: no review field`);
    else if (!REVIEW.includes(q.review)) errors.push(`${where}: review must be draft or reviewed`);
    if (q.review === 'reviewed') {
      if (!q.reviewed_by) errors.push(`${where}: a reviewed question needs reviewed_by`);
      for (const id of cited) if (sourceById.get(id)?.verified === 'no') errors.push(`${where}: cites ${id}, which is not verified yet`);
    }
    if (passageTypes.has(q.type)) {
      if (!RP_KINDS.includes(q.kind)) errors.push(`${where}: kind must be one of ${RP_KINDS.join(', ')}`);
      const passage = String(q.prompt ?? '').replace(/\s+/g, ' ').trim();
      const n = sentencesIn(passage).length;
      if (n < 3 || n > 5) errors.push(`${where}: the passage should be three to five sentences (found ${n})`);
      for (const c of choices) {
        if (!c?.text) continue;
        if (!NOTHING.test(c.text) && !passage.includes(c.text)) errors.push(`${where}: the choice "${c.text}" is not one of the passage's sentences`);
        if (c.text.split(/\s+/).length > 25) errors.push(`${where}: the choice "${c.text.slice(0, 40)}..." is longer than 25 words`);
      }
      const best = choices.find((c) => c?.best === true);
      if (best && q.kind === 'sound' && !NOTHING.test(best.text)) errors.push(`${where}: a sound passage's best answer is "Nothing..."`);
      if (best && q.kind !== 'sound' && NOTHING.test(best.text)) errors.push(`${where}: only a sound passage has "Nothing..." as its best answer`);
      if (q.kind === 'table') {
        const t = q.table;
        if (!t?.caption || !Array.isArray(t.columns) || !Array.isArray(t.rows) || !t.words) errors.push(`${where}: a table question needs a table with caption, columns, rows and words`);
        else if (t.rows.some((r) => !Array.isArray(r) || r.length !== t.columns.length)) errors.push(`${where}: every table row needs one cell per column`);
      }
      const claims = Array.isArray(q.arithmetic) ? q.arithmetic : [];
      if (['table', 'too-smooth'].includes(q.kind) && !claims.length) errors.push(`${where}: a ${q.kind} question needs arithmetic claims for the build to check`);
      const shown = new Set(numbersIn([q.prompt, q.research_shows, ...(q.table ? [q.table.words, q.table.caption, ...q.table.rows.flat()] : []), ...choices.map((c) => c?.text)].join(' ')));
      let showsFlaw = false;
      for (const claim of claims) {
        const r = checkArithmetic(claim);
        if (r.problem) { errors.push(`${where}: ${r.problem}`); continue; }
        if (!r.ok) errors.push(`${where}: arithmetic is wrong: ${r.said}`);
        if (r.shows) showsFlaw = true;
        for (const x of r.numbers) if (!shown.has(x)) errors.push(`${where}: the number ${x} in an arithmetic claim is not in the question's text`);
      }
      if (q.kind === 'too-smooth' && claims.length && !showsFlaw) errors.push(`${where}: a too-smooth question needs a claim showing the impossibility (not: or is: false)`);
      const text = [q.prompt, q.ask, q.research_shows, q.note, ...choices.map((c) => c?.text)].filter(Boolean).join(' ');
      const tool = TOOL_NAMES.exec(text);
      if (tool) errors.push(`${where}: no AI tool names in Reading Papers questions ("${tool[0]}")`);
    }
    if (checkQuestion) for (const e of checkQuestion(q, { passageTypes, sourceById })) errors.push(`${where}: ${e}`);
    if (q.type === 'ai-in-research' || types.find((t) => t.id === q.type)?.ai_claims === true) {
      const text = [q.prompt, q.ask, q.research_shows, q.note, ...choices.map((c) => c?.text)].filter(Boolean).join(' ');
      if (/\d\s*%|\bpercent\b/i.test(text)) errors.push(`${where}: no percentages in AI questions`);
      const tool = TOOL_NAMES.exec(text);
      if (tool) errors.push(`${where}: no AI tool names in AI questions ("${tool[0]}")`);
    }
  }
  return { types, styles, sources, questions, sourceById, passageTypes, errors };
}

module.exports = { loadContent, checkArithmetic, numbersIn, sentencesIn, ROOT };
