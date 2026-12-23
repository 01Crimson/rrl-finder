/* Citations, references and the Word file. Plain functions, no page access.
   Drafts hold markers: {{S1}} = authors in the sentence, [[S1,S2]] = in brackets. */
const Cite = (() => {
  const str = v => (v == null ? '' : String(v)).trim();
  const clean = x => ({
    title: str(x.title).replace(/\s+/g, ' ').replace(/\.$/, ''),
    authors: (Array.isArray(x.authors) ? x.authors : []).map(a => typeof a === 'string'
      ? (a.includes(',') ? { family: a.split(',')[0].trim(), given: a.split(',').slice(1).join(',').trim() } : { family: a.trim(), given: '' })
      : { family: str(a?.family), given: str(a?.given) }).filter(a => a.family),
    year: (str(x.year).match(/\d{4}/) || [''])[0],
    venue: str(x.venue), volume: str(x.volume), issue: str(x.issue), pages: str(x.pages),
    doi: str(x.doi).replace(/^(https?:\/\/)?(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, ''),
    url: /^https?:\/\//i.test(str(x.url)) ? str(x.url) : '',
    scope: /^local/i.test(str(x.scope)) ? 'local' : /^unk/i.test(str(x.scope)) ? 'unknown' : 'foreign',
    pdf: /^https:\/\//i.test(str(x.pdf)) ? str(x.pdf) : '', abstract: str(x.abstract), cited: +x.cited || 0, src: str(x.from),
    fit: Math.min(5, Math.max(0, Math.round(+x.fit || 0))),
    why: str(x.why),
    sum: { objective: str(x.objective), method: str(x.method), findings: str(x.findings), gap: str(x.gap) }
  });

  // Every complete top-level JSON object in a reply, even if the reply was cut short.
  function scan(t) {
    const out = [];
    let depth = 0, from = 0, quoted = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (quoted) { if (c === '\\') i++; else if (c === '"') quoted = false; continue; }
      if (c === '"' && depth) quoted = true;
      else if (c === '{') { if (!depth++) from = i; }
      else if (c === '}' && depth && !--depth) {
        try { const o = JSON.parse(t.slice(from, i + 1)); Array.isArray(o.papers) ? out.push(...o.papers) : out.push(o); } catch { /* skip a broken one */ }
      }
    }
    return out;
  }

  const norm = u => str(u).toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const slug = s => str(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const same = (a, b) => slug(a.title) === slug(b.title) || !!(a.doi && a.doi.toLowerCase() === b.doi.toLowerCase());
  const link = p => p.doi ? 'https://doi.org/' + p.doi : /^https?:\/\//i.test(p.url) ? p.url : '';
  const last = p => p.authors[0]?.family || p.title;
  const names = p => p.authors.length ? p.authors.slice(0, 6).map(a => a.given ? a.given + ' ' + a.family : a.family).join(', ') + (p.authors.length > 6 ? ', et al.' : '') : 'Author not found';
  const missing = p => [!p.authors.length && 'author', !p.year && 'year', !p.venue && 'journal', !link(p) && 'link'].filter(Boolean);
  const initials = g => g.replace(/\.-/g, '-').split(/[\s.]+/).filter(Boolean).map(w => w.split('-').filter(Boolean).map(x => x[0].toUpperCase() + '.').join('-')).join(' ');

  function split(text) {
    const out = []; let at = 0;
    for (const m of text.matchAll(/\[\[([^\]]*)\]\]|\{\{([^}]*)\}\}/g)) {
      const keys = (m[1] ?? m[2]).match(/S\d+/g);
      if (!keys) continue;
      if (m.index > at) out.push({ s: text.slice(at, m.index) });
      out.push({ keys, told: m[2] != null, raw: m[0] });
      at = m.index + m[0].length;
    }
    if (at < text.length) out.push({ s: text.slice(at) });
    return out;
  }
  function order(drafts, papers) {
    const o = [];
    for (const d of drafts) for (const t of split(d.text)) for (const k of t.keys || []) if (!o.includes(k) && papers.some(p => p.k === k)) o.push(k);
    return o;
  }
  function who(p, joiner) {
    const a = p.authors;
    if (!a.length) return '\u201c' + p.title.split(/\s+/).slice(0, 4).join(' ') + '\u201d';
    return a.length === 1 ? a[0].family : a.length === 2 ? `${a[0].family} ${joiner} ${a[1].family}` : a[0].family + ' et al.';
  }
  // 2020a, 2020b when two cited works would otherwise look the same.
  function yearOf(p, papers, o) {
    const twins = papers.filter(q => o.includes(q.k) && q.year === p.year && who(q, '&') === who(p, '&')).sort((a, b) => a.title.localeCompare(b.title));
    const s = twins.length > 1 ? String.fromCharCode(97 + twins.indexOf(p)) : '';
    return p.year ? p.year + s : 'n.d.' + (s && '-' + s);
  }
  function inText(t, papers, style, o, lang) {
    const and = lang === 'Filipino' ? 'at' : 'and';
    const ps = t.keys.map(k => papers.find(p => p.k === k)).filter(Boolean);
    if (!ps.length) return '(source removed)';
    const num = p => '[' + (o.indexOf(p.k) + 1) + ']';
    if (t.told) {
      const one = p => who(p, and) + (style === 'apa' ? ` (${yearOf(p, papers, o)})` : style === 'ieee' ? ' ' + num(p) : '');
      return ps.map(one).join(` ${and} `);
    }
    if (style === 'ieee') return [...ps].sort((a, b) => o.indexOf(a.k) - o.indexOf(b.k)).map(num).join(', ');
    const s = [...ps].sort((a, b) => last(a).localeCompare(last(b)));
    return '(' + s.map(p => style === 'apa' ? `${who(p, '&')}, ${yearOf(p, papers, o)}` : who(p, 'and')).join('; ') + ')';
  }
  const plain = (d, papers, style, o, heads) => split(heads ? d.text : d.text.replace(/^## /gm, '')).map(t => t.keys ? inText(t, papers, style, o, d.lang) : t.s).join('');
  // After a hand edit, turn citations that still read the same back into markers, in order.
  function unplain(text, d, papers, style, o) {
    let out = '', rest = text;
    for (const t of split(d.text)) {
      if (!t.keys) continue;
      const s = inText(t, papers, style, o, d.lang), i = rest.indexOf(s);
      if (i < 0) continue;
      out += rest.slice(0, i) + t.raw; rest = rest.slice(i + s.length);
    }
    return (out + rest).trim();
  }

  const dot = s => /[.?!]$/.test(s) ? s : s + '.';
  function ref(p, style, papers, o) {
    const A = p.authors, r = [], put = (t, i) => t && r.push(i ? { t, i: 1 } : { t }), pg = p.pages.replace(/\s*-+\s*/g, '\u2013');
    if (style === 'apa') {
      const L = A.map(a => a.given ? `${a.family}, ${initials(a.given)}` : a.family);
      const by = L.length > 20 ? L.slice(0, 19).join(', ') + ', . . . ' + L.at(-1) : L.length > 1 ? L.slice(0, -1).join(', ') + ', & ' + L.at(-1) : L[0];
      const y = `(${yearOf(p, papers, o)}). `;
      put(by ? dot(by) + ' ' + y + dot(p.title) + ' ' : dot(p.title) + ' ' + y);
      if (p.venue) { put(p.venue, 1); if (p.volume) { put(', '); put(p.volume, 1); } if (p.issue) put(`${p.volume ? '' : ', '}(${p.issue})`); if (pg) put(', ' + pg); put('. '); }
      put(link(p));
    } else if (style === 'mla') {
      const f = A[0] && (A[0].given ? `${A[0].family}, ${A[0].given}` : A[0].family);
      const by = A.length > 2 ? f + ', et al' : A.length === 2 ? `${f}, and ${[A[1].given, A[1].family].filter(Boolean).join(' ')}` : f;
      put((by ? dot(by) + ' ' : '') + '\u201c' + dot(p.title) + '\u201d ');
      if (p.venue) put(p.venue, 1);
      put([p.venue && ' ', p.volume && 'vol. ' + p.volume, p.issue && 'no. ' + p.issue, p.year, pg && (/\u2013|,/.test(pg) ? 'pp. ' : 'p. ') + pg, link(p)].filter(Boolean).join(', ').replace(/^ , /, ', ') + '.');
    } else {
      const L = A.map(a => a.given ? `${initials(a.given)} ${a.family}` : a.family);
      const by = L.length > 6 ? L[0] + ' et al.' : L.length > 2 ? L.slice(0, -1).join(', ') + ', and ' + L.at(-1) : L.join(' and ');
      put(`[${o.indexOf(p.k) + 1}] ${by ? by + ', ' : ''}\u201c${p.title},\u201d `);
      if (p.venue) { put(p.venue, 1); put(', '); }
      put([p.volume && 'vol. ' + p.volume, p.issue && 'no. ' + p.issue, pg && 'pp. ' + pg, p.year, p.doi && 'doi: ' + p.doi].filter(Boolean).join(', ') + '.');
      if (!p.doi && link(p)) put(' [Online]. Available: ' + link(p));
    }
    return r;
  }
  function refs(papers, style, o) {
    const L = o.map(k => papers.find(p => p.k === k));
    if (style !== 'ieee') L.sort((a, b) => last(a).localeCompare(last(b)) || a.year.localeCompare(b.year) || a.title.localeCompare(b.title));
    return L.map(p => ref(p, style, papers, o));
  }

  async function docx(P, Zip) {
    const x = s => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const run = (t, i, b) => `<w:r><w:rPr>${b ? '<w:b/>' : ''}${i ? '<w:i/>' : ''}</w:rPr><w:t xml:space="preserve">${x(t)}</w:t></w:r>`;
    const para = (runs, props) => `<w:p><w:pPr>${props}</w:pPr>${runs}</w:p>`;
    const H = (t, n) => para(run(t, 0, 1), `<w:pStyle w:val="Heading${n}"/>`);
    const o = order(P.drafts, P.papers);
    let body = H('Review of Related Literature', 1);
    for (const d of P.drafts) for (const b of plain(d, P.papers, P.style, o, true).split(/\n+/).map(s => s.trim()).filter(Boolean))
      body += b.startsWith('## ') ? H(b.slice(3), 2) : para(run(b), '<w:spacing w:after="0" w:line="480" w:lineRule="auto"/><w:ind w:firstLine="720"/>');
    const R = refs(P.papers, P.style, o);
    if (R.length) body += H('References', 1) + R.map(r => para(r.map(q => run(q.t, q.i)).join(''), '<w:spacing w:after="0" w:line="480" w:lineRule="auto"/><w:ind w:left="720" w:hanging="720"/>')).join('');
    const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"', top = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const head = (n, jc) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:jc w:val="${jc}"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>`;
    const z = new Zip();
    z.file('[Content_Types].xml', top + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>');
    z.file('_rels/.rels', top + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    z.file('word/_rels/document.xml.rels', top + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
    z.file('word/styles.xml', `${top}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${head(1, 'center')}${head(2, 'left')}</w:styles>`);
    z.file('word/document.xml', `${top}<w:document ${W}><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`);
    return z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }
  return { clean, scan, norm, same, link, last, names, missing, split, order, inText, plain, unplain, refs, docx };
})();
if (typeof module !== 'undefined') module.exports = Cite;
