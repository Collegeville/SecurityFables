// SecurityFables: is it safe, or does it only look safe? Built on FablesCore, which does the page
// shell, daily pick, weekly ramp, Unlimited, sharing, streaks, Stats and Help. This file supplies
// the settings, how a question is drawn (with its illustration of an email, text or page), how an
// answer is checked, and the "Why" explanation with its sources.
//
// index.html plays puzzles/bank.js (reviewed questions only). preview.html plays
// puzzles/preview.js (drafts included) under its own saved data, so trying drafts never touches
// real results. Drafts are marked on screen.
(function () {
  'use strict';
  const PREVIEW = window.SECURITYFABLES_PREVIEW ?? null;
  const bank = PREVIEW ?? window.SECURITYFABLES_BANK;
  const TYPES = bank.types ?? {};
  const STYLES = bank.styles ?? {};

  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? '' : v);
    }
    node.append(...children.flat().filter((c) => c != null && c !== false));
    return node;
  }

  const typeName = (q) => TYPES[q.type]?.name ?? q.type;
  // A table or figure a passage describes: shown as a small table, and said in words too.
  const tableFor = (t) => el('figure', { class: 'sf-table' },
    el('div', { class: 'sf-table-scroll', tabindex: '0', role: 'region', 'aria-label': t.caption },
      el('table', {},
        el('caption', {}, t.caption),
        el('thead', {}, el('tr', {}, t.columns.map((c) => el('th', { scope: 'col' }, c)))),
        el('tbody', {}, t.rows.map((r) => el('tr', {}, r.map((v, i) => el(i ? 'td' : 'th', i ? {} : { scope: 'row' }, v))))))),
    el('figcaption', { class: 'sf-table-words' }, el('span', {}, 'In words: '), t.words));
  // An illustration of an email, text message or web page, drawn by tools/build-bank.js from the
  // question (tools/security.js escapes every value; a sign-in page is a drawing, never a form).
  const sceneFor = (sc) => {
    const holder = document.createElement('figure');
    holder.className = 'sf-figure';
    holder.innerHTML = sc.html;
    return holder;
  };
  const badge = (q) => el('p', { class: 'sf-meta' },
    el('span', { class: 'sf-badge', 'aria-hidden': 'true' }, TYPES[q.type]?.badge ?? ''),
    el('span', {}, `${typeName(q)} · ${STYLES[q.style]?.name ?? q.style}`),
    q.review === 'draft' ? el('span', { class: 'sf-draft' }, 'Draft, not yet reviewed') : null);

  Fables.start({
    game: {
      id: PREVIEW ? 'securityfables-preview' : 'securityfables',
      name: 'SecurityFables',
      tagline: 'Is it safe, or does it only look safe?',
      icon: 'icons/icon.svg',
      color: '#27272a',
      colorDark: '#bef264',
      year: 2026,
      maxAttempts: 2,
      url: 'https://collegeville.github.io/SecurityFables/',
      feedbackUrl: 'https://github.com/Collegeville/SecurityFables/issues/new?title=Puzzle%20{id}%20({serial})',
      version: bank.version, // stamped by the publish; none when opened from disk
      conceptLabels: Object.fromEntries(Object.entries(TYPES).map(([id, t]) => [id, t.name])),
      levelLabels: Object.fromEntries(Object.values(STYLES).map((s) => [s.level, s.name])),
      help: `
        <h2>How to play</h2>
        <p>Each day brings three or four short questions about everyday security: spotting a
        phishing message, choosing passwords and sign-in methods, reading where a link really goes,
        keeping devices updated, and telling real risks from imagined ones. Tap the answer you think
        is best. You get two tries when there are four choices, one when there are fewer.</p>
        <p>Questions come in three styles: an <strong>assumption check</strong> states a common
        belief and asks what the guidance actually says; a <strong>scene</strong> describes an
        everyday situation and asks what to do; and <strong>spot the flaw</strong> shows a message,
        link or page and asks what gives it away.</p>
        <p>Every company, person and web address is invented, using names set aside for examples
        such as <code>example.com</code> and <code>.example</code>. The pictures of emails, texts
        and sign-in pages are drawings, never working forms.</p>
        <p>After each question, <strong>Why</strong> explains the answer and names its source,
        such as NIST's digital identity guidelines or CISA's advice, with a link.</p>
        ${PREVIEW ? '<p><strong>This is the preview.</strong> It plays every question, drafts included, and keeps its results apart from the real game.</p>' : ''}`,
      about: `
        <h2>Why these puzzles</h2>
        <p>Most security trouble starts with an everyday moment: a message that looks urgent, a
        link that looks right, a password chosen in a hurry. AI makes convincing fakes cheap, so
        the habits that catch them matter more, not less. SecurityFables keeps those habits sharp,
        a few questions a day. It teaches recognition and defense only, and it is for practice and
        fun, never for grading.</p>
        <h2>What you'll learn</h2>
        <ol>
          <li><strong>Phishing:</strong> the tells, and what to do instead of clicking.</li>
          <li><strong>Passwords and sign-in:</strong> length over complexity, password managers, multifactor sign-in and passkeys.</li>
          <li><strong>Links and addresses:</strong> reading the real site in a web address.</li>
          <li><strong>Updates and devices:</strong> why updating promptly matters.</li>
          <li><strong>Real versus imagined risks:</strong> what a padlock does and doesn't mean, and what public Wi-Fi risks today.</li>
          <li><strong>For developers:</strong> the basics of the OWASP Top 10.</li>
        </ol>
        <p>Every question traces to a named source, such as NIST, CISA, the FTC or OWASP. Every
        example is invented; no real company, person or site is imitated.</p>`,
    },

    bank,

    render(q, area, play) {
      const choices = el('ol', { class: 'sf-choices', 'aria-label': 'Choices' }, q.choices.map((text, i) => {
        const reveal = play.done && i === q.answer;
        const tried = play.answers.includes(i) && !reveal;
        return el('li', {}, el('button', {
          type: 'button',
          class: `sf-choice${tried ? ' tried' : ''}${reveal ? ' is-answer' : ''}`,
          disabled: play.done || play.answers.includes(i),
          'aria-label': `${'ABCD'[i]}: ${text}${tried && !reveal ? ', already tried' : ''}${reveal ? ', the best answer' : ''}`,
          onclick: () => play.submit(i),
        }, el('span', { class: 'sf-letter', 'aria-hidden': 'true' }, 'ABCD'[i]), el('span', {}, text)));
      }));
      area.append(
        badge(q),
        el('div', { class: `sf-card sf-${q.style}` }, el('p', { class: 'sf-lead' }, q.lead), el('p', { class: 'sf-prompt' }, q.prompt), q.scene ? sceneFor(q.scene) : null, q.table ? tableFor(q.table) : null),
        el('p', { class: 'sf-ask' }, q.ask),
        choices,
      );
    },

    check(q, answer) {
      return answer === q.answer ? { correct: true, mark: 'hit' } : { correct: false, mark: 'miss' };
    },

    conceptOf: (q) => q.type,

    // "Why": the explanation and its named sources, after each question.
    resultNote(q, { screen }) {
      if (screen !== 'puzzle' || !q.researchShows) return [];
      return [el('section', { class: 'sf-shows', 'aria-label': 'Why' },
        el('h3', {}, 'Why'),
        el('p', {}, q.researchShows),
        q.note ? el('p', { class: 'sf-note' }, q.note) : null,
        el('ul', { class: 'sf-sources' }, q.sources.map((s) => el('li', {},
          el('span', {}, s.citation, ' '),
          el('a', { href: s.url, target: '_blank', rel: 'noopener' }, 'Read the source'),
          s.checked ? el('span', { class: 'sf-checked' }, ` (policy checked ${s.checked})`) : null))))];
    },
  });
})();
