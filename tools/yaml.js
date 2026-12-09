// Just enough YAML for ResearchFables content, with no packages to install.
//
// Supports what the content files use: lists ("- "), maps ("key: value"), lists of maps,
// "double" and 'single' quoted strings, plain strings, true/false, [flow, lists], and folded (>)
// or literal (|) blocks for long text. Comments start with # (outside quotes). Anything else is an
// error that names the file and line, so a typo never turns silently into wrong content.
'use strict';

class YamlError extends Error {}

function parseYaml(text, file = 'content') {
  const raw = text.replace(/\r\n?/g, '\n').split('\n');
  const lines = raw.map((t, i) => ({ n: i + 1, indent: t.length - t.trimStart().length, text: t.trim(), raw: t }));
  const fail = (line, msg) => { throw new YamlError(`${file}:${line.n}: ${msg}`); };
  const isBlank = (l) => !l || l.text === '' || l.text.startsWith('#');
  const next = (i) => { while (i < lines.length && isBlank(lines[i])) i++; return i; };

  // Strip a comment that is not inside quotes.
  function uncomment(s) {
    let q = null;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === q && !(q === '"' && s[i - 1] === '\\')) q = null; }
      else if (c === '"' || c === "'") q = c;
      else if (c === '#' && (i === 0 || /\s/.test(s[i - 1]))) return s.slice(0, i).trimEnd();
    }
    return s;
  }

  function scalar(s, line) {
    s = uncomment(s).trim();
    if (s === '') return '';
    if (s.startsWith('"')) {
      if (!/^"(?:[^"\\]|\\.)*"$/.test(s)) fail(line, `unclosed or extra text after a "quoted" string: ${s}`);
      try { return JSON.parse(s); } catch { fail(line, `bad escape in ${s}`); }
    }
    if (s.startsWith("'")) {
      if (!/^'(?:[^']|'')*'$/.test(s)) fail(line, `unclosed or extra text after a 'quoted' string: ${s}`);
      return s.slice(1, -1).replace(/''/g, "'");
    }
    if (s.startsWith('[')) {
      if (!s.endsWith(']')) fail(line, `a [list] must close on the same line: ${s}`);
      const inner = s.slice(1, -1).trim();
      if (!inner) return [];
      const parts = [];
      let cur = '';
      let q = null;
      for (const c of inner) {
        if (q) { cur += c; if (c === q) q = null; }
        else if (c === '"' || c === "'") { q = c; cur += c; }
        else if (c === ',') { parts.push(cur); cur = ''; }
        else cur += c;
      }
      parts.push(cur);
      return parts.map((p) => scalar(p, line));
    }
    if (s === 'true') return true;
    if (s === 'false') return false;
    if (s === 'null' || s === '~') return null;
    if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
    if (/^[{&*!%@`]/.test(s)) fail(line, `unsupported YAML: ${s}`);
    return s;
  }

  // A block scalar: the lines indented deeper than the key, folded (>) or kept (|).
  function block(i, indent, style) {
    const out = [];
    let j = i;
    while (j < lines.length && (lines[j].text === '' || lines[j].indent > indent)) { out.push(lines[j]); j++; }
    while (out.length && out[out.length - 1].text === '') out.pop();
    const body = out.filter((l) => l.text !== '');
    const base = body.length ? Math.min(...body.map((l) => l.indent)) : 0;
    const texts = out.map((l) => (l.text === '' ? '' : l.raw.slice(base)));
    const value = style.startsWith('|')
      ? texts.join('\n')
      : texts.reduce((acc, t) => (t === '' ? `${acc}\n` : acc === '' || acc.endsWith('\n') ? acc + t : `${acc} ${t}`), '');
    return [value.trim(), j];
  }

  function node(i, indent) {
    const l = lines[i];
    if (l.text.startsWith('[') || l.text.startsWith('"') || l.text.startsWith("'")) return [scalar(l.text, l), next(i + 1)];
    if (l.text === '-' || l.text.startsWith('- ')) return list(i, indent);
    return map(i, indent);
  }

  function list(i, indent) {
    const items = [];
    i = next(i);
    while (i < lines.length && lines[i].indent === indent && (lines[i].text === '-' || lines[i].text.startsWith('- '))) {
      const l = lines[i];
      const rest = l.text === '-' ? '' : l.text.slice(2).trimStart();
      if (rest === '') {
        const j = next(i + 1);
        if (j >= lines.length || lines[j].indent <= indent) { items.push(null); i = j; continue; }
        const [v, k] = node(j, lines[j].indent);
        items.push(v);
        i = k;
      } else if (/^[A-Za-z_][\w-]*:(\s|$)/.test(rest)) {
        // "- key: value" starts a map whose other keys line up with "key".
        const col = l.indent + (l.text.length - rest.length);
        lines[i] = { ...l, indent: col, text: rest };
        const [v, k] = map(i, col);
        items.push(v);
        i = k;
      } else {
        items.push(scalar(rest, l));
        i = next(i + 1);
      }
      i = next(i);
    }
    return [items, i];
  }

  function map(i, indent) {
    const obj = {};
    i = next(i);
    while (i < lines.length && lines[i].indent === indent) {
      const l = lines[i];
      if (l.text.startsWith('- ') || l.text === '-') fail(l, 'a list item where a key was expected');
      const m = /^([A-Za-z_][\w-]*):(?:\s+(.*))?$/.exec(l.text);
      if (!m) fail(l, `expected "key: value", found: ${l.text}`);
      const [, key, restRaw] = m;
      if (key in obj) fail(l, `"${key}" appears twice`);
      const rest = restRaw === undefined ? '' : uncomment(restRaw).trim();
      if (rest === '') {
        const j = next(i + 1);
        if (j < lines.length && (lines[j].indent > indent || (lines[j].indent === indent && (lines[j].text.startsWith('- ') || lines[j].text === '-')))) {
          const [v, k] = node(j, lines[j].indent);
          obj[key] = v;
          i = k;
        } else { obj[key] = null; i = j; }
      } else if (/^[>|][-+]?$/.test(rest)) {
        const [v, k] = block(i + 1, indent, rest);
        obj[key] = v;
        i = next(k);
      } else {
        obj[key] = scalar(rest, l);
        i = next(i + 1);
      }
    }
    if (i < lines.length && lines[i].indent > indent) fail(lines[i], 'unexpected indentation');
    return [obj, i];
  }

  const start = next(0);
  if (start >= lines.length) return null;
  if (lines[start].indent !== 0) fail(lines[start], 'the first line must not be indented');
  const [value, end] = node(start, 0);
  if (end < lines.length) fail(lines[end], 'unexpected text (check the indentation)');
  return value;
}

module.exports = { parseYaml, YamlError };
