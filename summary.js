/* The built-in helper: no AI. It picks the sentences of an abstract that state the aim, method,
   findings and limits, and builds starter paragraphs that keep those words in quotation marks. */
const Built = (() => {
  const CUES = {
    objective: /\b(aim(s|ed|ing)?|objectives?|purpose|goal|seeks?|sought|intend(s|ed)|propos(e|es|ed)|presents?|presented|introduc(e|es|ed)|investigat(e|es|ed)|examin(e|es|ed)|explor(e|es|ed)|determin(e|es|ed)|assess(es|ed)?)\b/i,
    method: /\b(us(ed|ing)|utiliz(ed|ing)|employ(s|ed|ing)?|datasets?|trained|surveys?|respondents|participants|samples?|sampling|interviews?|questionnaires?|collected|experiments?|quasi-experimental|descriptive|correlational|regression|anova|t-test|randomly|evaluated|consist(s|ed) of|comprises?|optimi[sz]ed)\b/gi,
    findings: /\b(results?|findings?|found|show(s|ed|n)?|reveal(s|ed)?|achiev(e|es|ed|ing)|accurac(y|ies)|outperform(s|ed)?|significant(ly)?|indicat(e|es|ed)|demonstrat(e|es|ed)|conclud(e|es|ed)|attain(s|ed)|obtained|\d+(\.\d+)?\s?%|p\s?[<=]\s?0?\.\d+)/gi,
    gap: /\b(limitations?|limited (to|by)|future (work|research|studies|deployment)|further (research|stud(y|ies)|refinement|investigation|improvement|work)|needs? (improvement|to be)|enhancements? needed|recommend(s|ed|ations?)?|would be more|remains? (unclear|a need|unexplored))\b/i
  };
  const own = /\b(this|the present|the current|our) (present |current )?(study|paper|research|work|article|thesis|project|review)\b|\bwe\b|\bin this (study|paper|work)\b/i;
  function sentences(t) {
    const hold = t.replace(/\s+/g, ' ').replace(/\b(et al|e\.g|i\.e|vs|Fig|Dr|Mr|Ms|Prof|No|approx|cf|St|Eq|sp|spp)\./gi, '$1\u0001').replace(/(\d)\.(\d)/g, '$1\u0001$2');
    return (hold.match(/[^.!?]+(?:[.!?]+(?=\s|$)|[.!?]+[^.!?\s][^.!?]*[.!?]*|$)/g) || []).map(s => s.replace(/\u0001/g, m => '.').replace(/^(abstract|background|objectives?|aims?|purpose|methods?|methodology|results?|findings|conclusions?|introduction)\s*:\s*/i, '').trim()).filter(s => s.split(' ').length > 4);
  }
  // From a whole paper, keep the abstract if one can be found.
  function focus(t) {
    const m = t.match(/\babstract\b[\s:.\u2014-]*([\s\S]{250,5000}?)(?=\b(key\s?words|index terms|1\.?\s+introduction|introduction)\b)/i);
    return (m ? m[1] : t.slice(0, 6000)).replace(/-\s*\n\s*/g, '').replace(/\s+/g, ' ').trim();
  }
  function extract(t) {
    const L = sentences(t), used = new Set(), n = Math.max(1, L.length - 1);
    const best = f => { let b = -1, v = 0; L.forEach((s, i) => { if (used.has(i)) return; const x = f(s, i / n); if (x > v) { v = x; b = i; } }); if (b < 0) return ''; used.add(b); return L[b]; };
    const count = (s, r) => (s.match(r) || []).length, told = /\b(results?|findings?|found (that|to)|showed|revealed|achiev|accurac|outperform|attained|conclud|has been found)/i, did = /\b(we (used|collected|trained|conducted|surveyed|interviewed)|(was|were|is|are|been) (used|utili[sz]ed|employed|collected|trained|conducted|gathered|administered|selected|analy[sz]ed|chosen|adopted|programmed|applied)|(uses|used|using|utili[sz](ed|ing|es)|employ(ed|ing|s)|adopted) (an? |the |both )?[\w-]+|respondents|participants|questionnaires?|surveys?|interviews?|datasets?|research design|sampling)\b/i, back = /\b(can result|results? in|may (also )?be used|can be used|on the other hand|crucial|critical|has become|have become|is becoming|increasingly|growing|nowadays|traditional|current(ly)? .*(not|lack|trends)|need(s|ed)? to|challenge(s)? (of|in) )\b/i;
    // A heading is left out when no sentence clearly belongs to it. An empty heading is better than a wrong one.
    const goal = s => CUES.objective.test(s) && !told.test(s), objective = best((s, p) => goal(s) && (own.test(s) || /^the (study|research|paper|authors|researchers?)\b|^(the )?(aim|purpose|objective|goal|proposed|main)|\bto (address|solve|determine|develop|investigate|examine|explore|assess)\b/i.test(s)) ? 3 + (own.test(s) ? 2 : 0) + (/\b(aim|purpose|objective|goal|sought|intend)/i.test(s) ? 1 : 0) - p : 0);
    const gap = best((s, p) => CUES.gap.test(s) && p >= .5 && !/\bto balance\b/i.test(s) ? 1 + p : 0);
    const findings = best((s, p) => { const c = count(s, CUES.findings), sure = told.test(s) || /\d\s?%|p\s?[<=]/i.test(s); return c && sure && !(back.test(s) && !/\b(results? (?!in\b)|findings?|revealed|showed|found)/i.test(s)) && !/\b(training|testing|validation) set\b/i.test(s) ? Math.min(c, 4) + p + (/\d/.test(s) ? 1 : 0) + (/\b(results?|findings?|revealed|showed|found that)\b/i.test(s) ? 1.5 : 0) : 0; });
    const method = best((s, p) => did.test(s) && !/\b(may (also )?be used|can be used|on the other hand|outperform|accuracy of|overfit|results? (show|reveal|indicat)|findings|despite|although|suggest)/i.test(s) ? Math.min(count(s, CUES.method), 4) + (p > .1 ? .5 : 0) + 1 : 0);
    return { objective, method, findings, gap };
  }
  const stem = w => w.toLowerCase().replace(/(ies)$/, 'y').replace(/(sses|shes|ches)$/, m => m.slice(0, -2)).replace(/([^s])s$/, '$1');
  function shared(p, words) {
    const have = new Set((p.title + ' ' + p.abstract).split(/[^\p{L}\p{N}]+/u).map(stem));
    return words.filter(w => have.has(stem(w)));
  }
  function relate(p, words) {
    const s = shared(p, words), share = words.length ? s.length / words.length : 0;
    return { fit: s.length ? Math.max(1, Math.min(5, Math.round(share * 5))) : 1, why: s.length ? 'It shares these terms with your title: ' + s.join(', ') + '.' : '' };
  }

  const q = s => '\u201c' + s.replace(/[\u201c\u201d"]/g, "'").replace(/\s*[.]$/, '') + '.\u201d';
  function aim(p) {
    const s = p.sum.objective, k = `{{${p.k}}}`;
    if (!s) return `${k} studied a related topic, titled ${q(p.title)}`;
    const m = s.match(/^(?:the )?(?:this|present|current|our)(?: present| current)? (?:study|paper|research|work|article|thesis|project|review)\s+(aim(?:s|ed) to|was (?:conducted|carried out|designed|undertaken) to|[a-z]+(?:s|ed))\s+(.+)$/i);
    if (m && !/^(is|was|has)$/i.test(m[1])) return `${k} ${m[1].toLowerCase().replace(/^was \w+(?: out)? to$/, 'conducted a study to').replace(/^aims to$/, 'aimed to')} ${q(m[2])}`;
    return `${k} described the work in this way: ${q(s)}`;
  }
  // Sentences of the abstract that the summary has not used yet, for longer drafts.
  function extra(p, n) {
    const flat = t => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''), had = Object.values(p.sum).map(flat).filter(Boolean);
    return sentences(p.abstract || '').filter(t => { const f = flat(t); return !had.some(h => h.includes(f) || f.includes(h)); }).slice(0, n);
  }
  // Short: aim and findings. Medium adds the method and limits. Long adds more of the abstract.
  function about(p, len) {
    const S = p.sum, o = [aim(p)];
    if (len === 'long' && p.title && S.objective) o.push(`The paper, titled ${q(p.title).replace(/\.\u201d$/, '\u201d')}${p.venue ? `, appeared in ${p.venue}` : ''}.`.replace(/,? ?$/, ''));
    if (S.method && (len !== 'short' || !S.findings)) o.push(`On the method, the authors wrote: ${q(S.method)}`);
    if (S.findings) o.push(`They reported: ${q(S.findings)}`);
    if (S.gap && len !== 'short') o.push(`They also noted: ${q(S.gap)}`);
    if (len === 'long') { const x = extra(p, 3); if (x.length) o.push(`The abstract adds: ${x.map(q).join(' ')}`); }
    return o.join(' ');
  }
  const link = '[Add how this relates to your study.]';
  function write(kind, ps, topic, len = 'medium') {
    const all = ps.length > 1 ? ps.slice(0, -1).map(p => `{{${p.k}}}`).join(', ') + ` and {{${ps.at(-1).k}}}` : `{{${ps[0].k}}}`;
    const found = L => L.filter(p => p.sum.findings).map(p => `{{${p.k}}} reported: ${q(p.sum.findings)}`).join(' ');
    const synth = n => {
      const o = [`The reviewed work covers ${ps.length} ${ps.length === 1 ? 'source' : 'sources'} related to the present study${topic ? ', ' + q(topic) : '.'}` + (n === 'short' ? ' ' + found(ps) : '')];
      if (n !== 'short') { o.push(ps.map(aim).map(t => t.replace(/([^.\u201d])$/, '$1.')).join(' ')); if (n === 'long') { const m = ps.filter(p => p.sum.method); if (m.length) o.push('On their methods, ' + m.map(p => `{{${p.k}}} wrote: ${q(p.sum.method)}`).join(' ')); } o.push(found(ps)); const g = ps.filter(p => p.sum.gap); if (n === 'long' && g.length) o.push(g.map(p => `{{${p.k}}} also noted: ${q(p.sum.gap)}`).join(' ')); }
      return o.filter(Boolean).join('\n\n') + '\n\n[Add where these studies agree, where they differ, and what that means for your study.]';
    };
    if (kind === 'each') return ps.map(p => about(p, len) + ' ' + link).join('\n\n');
    if (kind === 'synth') return synth(len);
    if (kind === 'gap') {
      const g = ps.filter(p => p.sum.gap), o = [`The reviewed studies by ${all} addressed topics close to the present study.`];
      if (len === 'long') o.push(ps.map(aim).join(' '));
      if (len !== 'short' && found(ps)) o.push(found(ps));
      o.push(g.length ? g.map(p => `{{${p.k}}} noted: ${q(p.sum.gap)}`).join(' ') : 'Their abstracts do not state a limitation, so check the last section of each full paper.');
      return o.join(len === 'short' ? ' ' : '\n\n') + '\n\n[Add what these studies did not cover, and how your study answers it.]';
    }
    const part = (h, L) => L.length ? `## ${h}\n\n${L.map(p => about(p, len) + ' ' + link).join('\n\n')}\n\n` : '';
    return part('Local', ps.filter(p => p.scope === 'local')) + part('Foreign', ps.filter(p => p.scope !== 'local')) + '## Synthesis\n\n' + synth('short');
  }
  return { extract, focus, relate, write };
})();
if (typeof module !== 'undefined') module.exports = Built;
