// SecurityFables' own checks and drawings, beyond the shared rules in tools/content.js.
//
// A question can show a `scene`: an invented email, text message or web page, drawn as a small,
// plainly labeled illustration (never a working form). Its links are real URLs to reserved,
// invented domains, and `link_claims` say what the explanation claims about them; the build parses
// each URL and checks which host it really opens.
//
//   scene:
//     kind: email | text | page
//     from: "Billing <billing@payments.example>"   (email and text)
//     subject: "Your account is on hold"           (email)
//     url: "https://login.bank.example/"           (page: the address bar)
//     title: "Sign in"                             (page)
//     body: "One paragraph of text."
//     links:                                       (optional)
//       - text: "Verify your account"
//         href: "https://bank.example.account-check.example/verify"
//   link_claims:
//     - link: 1                  (which link, counting from 1)
//       host: account-check.example
//       is: true                 (the link opens that host, or doesn't)
//
// Rules the build enforces on every question:
//   - every domain named anywhere in the question is invented: example.com, example.net or
//     example.org (or a name under them), or a name ending in .example, .test or .invalid
//     (reserved for this by RFC 2606 and RFC 6761)
//   - no real company or brand names in the question text
//   - a scene has a kind, a body, and what its kind needs; its links parse as https URLs; every
//     link claim is true when the URL is parsed
'use strict';

const KINDS = ['email', 'text', 'page'];
const RESERVED = /(^|\.)(example\.(com|net|org)|[a-z0-9-]+\.(example|test|invalid))$/i;
// Real companies and brands a phishing example might be tempted to imitate. Questions use
// invented names instead. (Agencies cited as sources, such as NIST, CISA and the FTC, are fine.)
const BRANDS = /\b(Google|Gmail|Microsoft|Outlook|Office 365|Apple|iCloud|Amazon|PayPal|Venmo|Zelle|Facebook|Meta|Instagram|WhatsApp|Netflix|LinkedIn|Twitter|Dropbox|Chase|Wells Fargo|Bank of America|Citibank|IRS|FedEx|UPS|USPS|DHL|Visa|Mastercard|Walmart|Target|eBay|Spotify|Zoom|Slack|Adobe|Yahoo|Coinbase)\b/;
// A domain name in running text: two or more labels, the last of two or more letters.
const DOMAIN = /\b(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}\b/gi;
// Words with dots that are not domains (file names in examples, abbreviations).
const NOT_DOMAINS = /^(e\.g|i\.e|etc)$/i;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function hostOf(href) {
  try {
    const u = new URL(href);
    return u.protocol === 'https:' ? u.hostname : null;
  } catch {
    return null;
  }
}

// Every piece of text a question shows, for the domain and brand rules.
function textOf(q) {
  const s = q.scene ?? {};
  return [q.prompt, q.ask, q.research_shows, q.note, q.moral, ...(q.choices ?? []).map((c) => c?.text),
    s.from, s.subject, s.url, s.title, s.body, ...(s.links ?? []).flatMap((l) => [l.text, l.href])].filter(Boolean).join(' \n ');
}

function domainsIn(text) {
  // Email addresses and URLs contribute their host; other dotted words are checked as they are.
  const out = [];
  for (const m of String(text).matchAll(/https?:\/\/[^\s"'<>)]+/g)) {
    const h = (() => { try { return new URL(m[0]).hostname; } catch { return null; } })();
    if (h && /[a-z]/i.test(h)) out.push(h); // "https://" written as a word has no host
  }
  const rest = String(text).replace(/https?:\/\/[^\s"'<>)]+/g, ' ');
  for (const m of rest.matchAll(DOMAIN)) if (!NOT_DOMAINS.test(m[0])) out.push(m[0].toLowerCase());
  return out;
}

// One scene as the game shows it: an HTML string, every value escaped. A sign-in page is a
// drawing with labeled boxes, never an input.
function renderScene(s) {
  const links = (s.links ?? []).map((l) => `<span class="sf-link" title="${esc(l.href)}">${esc(l.text)}</span>`).join(' ');
  const body = `<p class="sf-body">${esc(s.body)}</p>${links ? `<p class="sf-links">${links}</p>` : ''}`;
  const linkList = (s.links ?? []).length
    ? `<p class="sf-hrefs">${(s.links ?? []).map((l, i) => `<span>Link ${i + 1} goes to: <code>${esc(l.href)}</code></span>`).join('')}</p>` : '';
  if (s.kind === 'email') {
    return `<div class="sf-scene sf-email"><p class="sf-tag">Illustration: an email</p><p class="sf-head"><span>From:</span> ${esc(s.from)}</p><p class="sf-head"><span>Subject:</span> ${esc(s.subject)}</p>${body}${linkList}</div>`;
  }
  if (s.kind === 'text') {
    return `<div class="sf-scene sf-text"><p class="sf-tag">Illustration: a text message</p><p class="sf-head"><span>From:</span> ${esc(s.from)}</p><div class="sf-bubble">${body}</div>${linkList}</div>`;
  }
  return `<div class="sf-scene sf-page"><p class="sf-tag">Illustration: a web page (a drawing, not a working form)</p><p class="sf-bar"><code>${esc(s.url)}</code></p><p class="sf-title">${esc(s.title)}</p>${body}<div class="sf-fake" aria-hidden="true"><span>Email</span><span>Password</span><span class="sf-fake-button">Sign in</span></div>${linkList}</div>`;
}

function checkQuestion(q) {
  const errors = [];
  const text = textOf(q);
  for (const d of new Set(domainsIn(text))) if (!RESERVED.test(d)) errors.push(`the domain "${d}" is not an invented one (use example.com, a name under it, or a name ending in .example, .test or .invalid)`);
  const brand = BRANDS.exec(text);
  if (brand) errors.push(`no real company or brand names ("${brand[0]}"); invent one`);
  // A brand can hide inside an invented address too, such as a label in a lookalike domain.
  const brandWords = BRANDS.source.slice(3, -3).split('|').map((b) => b.toLowerCase().replace(/[^a-z0-9]/g, ''));
  for (const d of new Set(domainsIn(text))) {
    const inDomain = brandWords.find((b) => d.toLowerCase().replace(/[^a-z0-9.]/g, '').split('.').some((label) => label.includes(b) && b.length >= 4));
    if (inDomain) errors.push(`the address "${d}" contains a real brand ("${inDomain}"); invent one`);
  }
  const s = q.scene;
  if (s) {
    if (!KINDS.includes(s.kind)) return [...errors, `scene kind must be one of ${KINDS.join(', ')}`];
    if (!s.body) errors.push('a scene needs a body');
    if (s.kind === 'email' && (!s.from || !s.subject)) errors.push('an email scene needs from and subject');
    if (s.kind === 'text' && !s.from) errors.push('a text scene needs from');
    if (s.kind === 'page' && (!s.url || !s.title)) errors.push('a page scene needs url and title');
    if (s.kind === 'page' && !hostOf(s.url)) errors.push(`the page url "${s.url}" is not an https URL`);
    for (const l of s.links ?? []) {
      if (!l.text || !l.href) errors.push('every link needs text and href');
      else if (!hostOf(l.href)) errors.push(`the link "${l.href}" is not an https URL`);
    }
  }
  for (const c of Array.isArray(q.link_claims) ? q.link_claims : []) {
    const link = s?.links?.[c.link - 1];
    const href = c.link === 'page' ? s?.url : link?.href;
    if (!href) { errors.push(`link claim names link ${c.link}, which the scene doesn't have`); continue; }
    if (typeof c.is !== 'boolean' || !c.host) { errors.push('a link claim needs host and is: true or false'); continue; }
    const got = hostOf(href) === String(c.host).toLowerCase();
    if (got !== c.is) errors.push(`link claim is wrong: ${href} opens ${hostOf(href)}, so "opens ${c.host}" is ${got}, not ${c.is}`);
    if (!text.includes(c.host)) errors.push(`the host ${c.host} in a link claim is not in the question's text`);
  }
  if (q.link_claims && !q.scene) errors.push('link_claims without a scene');
  return errors;
}

module.exports = { checkQuestion, renderScene, hostOf, domainsIn, RESERVED };
