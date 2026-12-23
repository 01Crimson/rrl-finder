/* Free searches and studies, and what each person has bought. The counts live in the person's account, so
   reloading or changing device does not reset them. Nothing is limited until the owner turns limits on. */
const Plan = (() => {
  const get = k => { try { return JSON.parse(Phone.get(k)); } catch { return null; } }, put = (k, v) => Phone.put(k, JSON.stringify(v));
  const OWNER = 'abendanoangelo3@gmail.com', NUM = ['freeSearches', 'freeStudies', 'packPrice', 'packSearches', 'packStudies', 'monthPrice', 'monthDays'];
  let set = get('plan-set'), when = 0, own = get('plan-mine'), changed = () => {};
  const me = () => Account.me, uid = () => me()?.uid, mine = () => own && own.uid === uid() ? own : null;
  const isOwner = () => !!Account.live && me()?.email === OWNER && !!me()?.ok;
  const on = () => !!set?.on, month = () => isOwner() || (mine()?.until || 0) > Date.now();
  const left = () => !on() || month() ? Infinity : Math.max(0, set.freeSearches + (mine()?.extra || 0) - (mine()?.used || 0) - owed());
  const limit = () => !on() || month() ? Infinity : set.freeStudies + (mine()?.slots || 0);
  const owed = () => +get('plan-owed-' + uid()) || 0, owe = n => { if (n) put('plan-owed-' + uid(), n); else Phone.remove('plan-owed-' + uid()); };
  async function settings(age = 0) {
    const c = Account.cfg; if (!c || Date.now() - when < age) return;
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 12000);
    try {
      const base = c.store && location.hostname === '127.0.0.1' ? 'http://127.0.0.1:' + c.store : 'https://firestore.googleapis.com';
      const r = await fetch(`${base}/v1/projects/${c.projectId}/databases/(default)/documents/settings/plan?key=${c.apiKey}`, { cache: 'no-store', signal: ctl.signal });
      if (r.ok) { const f = (await r.json()).fields || {}, s = { on: f.on?.booleanValue === true }; for (const k of NUM) s[k] = +(f[k]?.integerValue ?? 0); set = s; }
      else if (r.status === 404 || r.status === 403) set = null; else return;
      when = Date.now(); if (set) put('plan-set', set); else Phone.remove('plan-set'); changed();
    } catch { /* keep what was known */ } finally { clearTimeout(t); }
  }
  async function load(make) { // the person's own counts, newest
    const l = await Account.load(), u = uid(); if (!Account.live) return null;
    let p = await l.plan(u); if (!p && make) { await l.begin(u); p = await l.plan(u); }
    if (uid() !== u) return null;
    own = { used: 0, extra: 0, slots: 0, until: 0, ids: [], ...p, uid: u, saved: !!p }; put('plan-mine', own); changed(); return own;
  }
  async function pay1() { await Account.lib.use(uid()); own.used++; put('plan-mine', own); }
  const denied = e => e?.code === 'permission-denied';
  return {
    init(f) { changed = f; }, settings, load, left, limit, month, isOwner, OWNER, get on() { return on(); }, get set() { return set; }, get mine() { return mine(); },
    async refresh() { await settings(); if (on() && me()) await load().catch(() => {}); changed(); },
    // Before a search: 'ok', 'login', 'verify', 'buy' or 'offline'.
    async ask() {
      await settings(300000); if (!on()) return 'ok';
      if (!me()) return 'login';
      try { await Account.load(); } catch { return 'offline'; }
      if (Account.live && !me().ok) return 'verify';
      try { await load(true); } catch { return 'offline'; }
      if (!Account.live) return 'login';
      if (month()) return 'ok';
      for (let n = owed(); n > 0; n--) try { await pay1(); owe(n - 1); } catch (e) { if (denied(e)) { owe(0); break; } return 'offline'; }
      return left() > 0 ? 'ok' : 'buy';
    },
    // After a search that found something. If the count cannot be saved now, it is added next time.
    async count() { if (!on() || month() || !mine()) return; try { await pay1(); } catch { owe(owed() + 1); } changed(); },
    // Gives a study its place in the account. False when the plan is full.
    async place(id) {
      await settings(300000); if (!on()) return false; await load(true); if (month()) return true;
      if (mine().ids.includes(id)) return true; if (mine().ids.length >= limit()) return false;
      await Account.lib.slot(uid(), id, true); own.ids.push(id); put('plan-mine', own); return true;
    },
    async free(id) { if (on() && mine()?.ids.includes(id)) { await Account.lib.slot(uid(), id, false); own.ids = own.ids.filter(x => x !== id); put('plan-mine', own); } }
  };
})();
