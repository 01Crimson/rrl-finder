/* Keeps studies in step between this browser and the person's account. The browser copy is always saved first,
   so the site works without an account and without internet. */
const Account = (() => {
  const ST = 'study-', get = (k, d) => { try { return JSON.parse(Phone.get(k)) ?? d; } catch { return d; } }, put = (k, v) => Phone.put(k, JSON.stringify(v));
  const ids = () => JSON.parse(Phone.keys()).filter(k => k.startsWith(ST)).map(k => k.slice(ST.length));
  let cfg = null, lib = null, loading = null, user = null, ui = null, timer, running = null, turn = 0;
  let a = get('acct', null); // {uid,name,email,by,at,seen:{id:ms},dirty:{id:n},when}
  const keep = () => { if (a) put('acct', a); };
  let status = '';
  const tell = s => { status = s; ui?.status(); };
  const MSG = {
    'auth/user-token-expired': 'Log in again, then try this once more.', 'auth/invalid-credential': 'That email or password is not right. If you signed up with Google, use Continue with Google.', 'auth/wrong-password': 'That email or password is not right.', 'auth/user-not-found': 'That email or password is not right.',
    'auth/email-already-in-use': 'That email already has an account. Log in instead.', 'auth/invalid-email': 'Check the email address.', 'auth/missing-email': 'Enter your email address first.',
    'auth/weak-password': 'Use a longer password.', 'auth/password-does-not-meet-requirements': 'Use a stronger password.', 'auth/too-many-requests': 'Too many tries. Wait a few minutes, then try again.',
    'auth/network-request-failed': 'No connection. Check your internet and try again.', 'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site, then try again.',
    'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '', 'auth/user-disabled': 'This account has been turned off.', 'auth/requires-recent-login': 'Log out, log in again, then delete the account.',
    'auth/unauthorized-domain': 'Google login is not set up for this web address yet. The site owner needs to add it to Firebase.', 'auth/operation-not-allowed': 'This way of logging in is not turned on yet. The site owner needs to turn it on in Firebase.', 'auth/configuration-not-found': 'Login is not turned on yet. The site owner needs to turn it on in Firebase.'
  };
  const why = e => e?.code in MSG ? MSG[e.code] : e?.m || 'That did not work. Please try again.' + (e?.code ? ' (' + e.code + ')' : '');

  async function load() {
    if (lib) return lib;
    return loading ||= (async () => {
      try {
        const m = await import('./cloud.js'); let first; const ready = new Promise(r => first = r);
        const l = m.start(cfg, u => { came(u); first(); }, !!ui.google); await ready; return lib = l;
      } catch (e) { loading = null; throw e; }
    })();
  }
  /* Studies of one account never end up in another: they are set aside until that person returns. */
  function setAside() { for (const id of ids()) { const v = Phone.get(ST + id); Phone.remove(ST + id); if (!Phone.put('held-' + a.uid + '-' + id, v)) Phone.put(ST + id, v); } put('heldacct-' + a.uid, a); a = null; Phone.remove('acct'); }
  // Studies over the plan's limit exist only here, so logging out keeps them for this person's next login.
  function aside() { const d = {}; for (const id of a.over) { const v = Phone.get(ST + id); if (v != null && Phone.put('held-' + a.uid + '-' + id, v)) d[id] = 1; } put('heldacct-' + a.uid, { ...a, by: Math.random().toString(36).slice(2, 12), at: 0, seen: {}, dirty: d, over: [] }); }
  function came(u) {
    user = u;
    if (!u) { if (a) tell('Log in again to keep saving to your account.'); ui?.changed(null); return; }
    if (a && a.uid !== u.uid) setAside();
    if (!a) {
      const old = get('heldacct-' + u.uid, null), here = ids(); a = old || { uid: u.uid, by: Math.random().toString(36).slice(2, 12), at: 0, seen: {}, dirty: {} };
      if (old) { const h = 'held-' + u.uid + '-'; for (const k of JSON.parse(Phone.keys())) if (k.startsWith(h)) { const v = Phone.get(k); Phone.remove(k); if (!Phone.put(ST + k.slice(h.length), v)) Phone.put(k, v); } Phone.remove('heldacct-' + u.uid); }
      for (const id of here) a.dirty[id] = ++turn;
    }
    a.name = u.name || a.name || ''; a.email = u.email; a.ok = !!u.ok; keep(); ui?.changed(null); soon(0);
  }
  function soon(ms) { if (!a || !cfg) return; clearTimeout(timer); timer = setTimeout(() => sync().catch(() => {}), ms); }
  function mark(id) { if (!a) return; a.dirty[id] = Date.now() + (++turn) / 1000; keep(); tell(''); soon(2500); }

  const same = (x, y) => { try { const f = s => { const o = JSON.parse(s); delete o.updated; return JSON.stringify(Object.entries(o).sort()); }; return f(x) === f(y); } catch { return false; } };
  function apply(list) { // bring in what other devices changed
    const hit = new Set();
    for (const r of list) {
      if (a.seen[r.id] === r.at) continue; const k = ST + r.id, mine = Phone.get(k), done = () => { a.seen[r.id] = r.at; a.at = Math.max(a.at, r.at); };
      if (r.by === a.by || !/^[a-z0-9]{6,40}$/.test(r.id)) { done(); continue; }
      let ok = r.gone; if (!ok) try { const s = JSON.parse(r.data); ok = s.id === r.id && Array.isArray(s.papers) && Array.isArray(s.drafts); } catch { /* unreadable, skip */ }
      if (!ok) { done(); continue; }
      const edited = a.dirty[r.id] && mine != null;
      if (r.gone) { if (!edited) { delete a.dirty[r.id]; if (mine != null) { Phone.remove(k); hit.add(r.id); } } done(); continue; }
      if (mine != null && same(mine, r.data)) { delete a.dirty[r.id]; done(); continue; }
      if (edited) { // changed in two places: keep both
        const c = JSON.parse(mine), id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7); c.id = id; c.topic = (c.topic || 'Untitled study') + ' (copy)';
        if (!Phone.put(ST + id, JSON.stringify(c))) throw { m: 'This browser has no room left. Delete old studies, then try again.' };
        a.dirty[id] = ++turn; hit.add(id); ui.copied(r.id, id);
      }
      if (!Phone.put(k, r.data)) throw { m: 'This browser has no room left. Delete old studies, then try again.' };
      delete a.dirty[r.id]; hit.add(r.id); done();
    }
    keep(); if (hit.size) ui.changed(hit);
  }
  function sync() { return running ||= go().finally(() => running = null); }
  async function go() {
    if (!a) return; clearTimeout(timer);
    try {
      await load(); if (!user || !a || user.uid !== a.uid) return;
      if (!a.ok) return tell('Confirm your email to start saving to your account.');
      if (ui.busy()) return soon(4000);
      tell('Saving\u2026'); const uid = a.uid, list = await lib.pull(uid, a.at ? a.at - 10000 : 0);
      await ui.flush(); if (a?.uid !== uid) return; if (ui.busy()) return soon(4000);
      apply(list); let big = 0; const over = [];
      for (const id of Object.keys(a.dirty)) {
        const n = a.dirty[id], data = Phone.get(ST + id);
        if (data && new Blob([data]).size > 950000) { big++; continue; }
        const push = () => lib.push(uid, id, data || '', data == null, a.by);
        try { await push(); } catch (e) { // a new study needs a place in the plan first
          if (e?.code !== 'permission-denied' || data == null || !Plan.on) throw e;
          if (a?.uid !== uid) return; if (!await Plan.place(id)) { over.push(id); continue; }
          await push();
        }
        if (a?.uid !== uid) return; if (data == null) await Plan.free(id);
        if (a.dirty[id] === n) delete a.dirty[id]; keep();
      }
      a.when = Date.now(); a.over = over; keep();
      if (over.length) tell(over.length === 1 ? 'One study is over your plan\'s limit, so it stays only on this device.' : over.length + ' studies are over your plan\'s limit, so they stay only on this device.');
      else if (big) tell('One study is too big for your account, so it stays only on this device.'); else if (Object.keys(a.dirty).length) soon(2500); else tell('');
    } catch (e) {
      tell(navigator.onLine === false || e?.code === 'unavailable' ? 'No connection. Your changes are on this device and will be saved to your account later.' : e?.code === 'resource-exhausted' ? 'The free daily limit was reached. Your changes are safe on this device and will be saved later.' : e?.code === 'permission-denied' ? 'Your account could not be opened. The site owner needs to check the Firebase rules.' : e?.m || 'Not saved to your account yet. Your changes are on this device.');
      soon(60000); throw e;
    }
  }
  const pending = () => a ? Object.keys(a.dirty).length : 0;
  function clear() { clearTimeout(timer); status = ''; for (const id of ids()) Phone.remove(ST + id); a = null; Phone.remove('acct'); ui.emptied(); }
  async function setup() { // the login settings; asked for again each time the account window opens, until found
    if (!cfg) try { const t = ui.config ? await ui.config() : await (await fetch('firebase-config.txt', { cache: 'no-cache' })).text(), v = k => (t.match(new RegExp('^\\s*["\']?' + k + '["\']?\\s*:\\s*["\']([^"\']+)["\']', 'm')) || [])[1]; const c = { apiKey: v('apiKey'), authDomain: v('authDomain'), projectId: v('projectId'), appId: v('appId'), emulator: v('emulator'), androidClientId: v('androidClientId'), store: v('store') }; if (c.apiKey && c.authDomain && c.projectId) cfg = c; } catch { /* no accounts on this copy */ }
    return !!cfg;
  }
  return {
    setup, soon, get cfg() { return cfg; }, get lib() { return lib; },
    async init(hooks) {
      ui = hooks;
      await setup();
      ui.changed(null); if (cfg && a) load().catch(() => tell('No connection. Your changes are on this device and will be saved to your account later.'));
      let last = Date.now(); const back = () => { if (!document.hidden && Date.now() - last > 60000) { last = Date.now(); soon(0); } };
      addEventListener('focus', back); addEventListener('visibilitychange', back); addEventListener('online', () => soon(500));
    },
    load, mark, sync, why, pending,
    get on() { return !!cfg; }, get canGoogle() { return !ui.google || !!cfg?.androidClientId; }, get me() { return a; }, get live() { return !!user && !!a; }, get status() { return status; },
    google: async () => { const l = await load(); if (ui.google) await l.token(await ui.google(cfg.androidClientId)); else await l.google(); }, token: async t => { await (await load()).token(t); }, login: async (e, p) => { await (await load()).login(e, p); }, reset: async e => { await (await load()).reset(e); },
    create: async (n, e, p) => { const u = await (await load()).create(n, e, p); if (a && u) { a.name = u.name; keep(); ui.changed(null); } return u; },
    confirm: async () => { await (await load()).confirm(); }, check: async () => (await load()).check(),
    async leave() { // save first, then take the studies off this browser
      if (user && !a.ok) { await ui.flush(); await lib.out(); status = ''; setAside(); ui.emptied(); return; } // nothing is saved online yet, so keep it here for them
      if (user) { await ui.flush(); if (running) await running.catch(() => {}); await sync().catch(() => { throw { m: 'Your latest changes are not in your account yet. Connect to the internet, then log out again.' }; }); if (Object.keys(a.dirty).some(id => !a.over?.includes(id)) || ui.busy()) throw { m: status || 'Your latest changes are still being saved. Try again in a moment.' }; await lib.out(); if (a.over?.length) aside(); clear(); }
      else { setAside(); ui.emptied(); }
    },
    async erase() { await load(); if (!lib.fresh()) throw { code: 'auth/requires-recent-login' }; clearTimeout(timer); if (running) await running.catch(() => {}); await lib.erase(a.uid); clear(); }
  };
})();
