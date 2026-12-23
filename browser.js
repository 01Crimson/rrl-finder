/* The web side of the app: does with ordinary browser features what the Android app does natively. */
const Phone = (() => {
  const done = new Map(), KEY = 'rrl-finder:';
  let full = false;
  return {
    request(id, url, headers, body, seconds) {
      const ctl = new AbortController(); let late = false; const t = setTimeout(() => { late = true; ctl.abort(); }, seconds * 1000);
      fetch(url, { method: body == null ? 'GET' : 'POST', headers: JSON.parse(headers), body: body ?? undefined, signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
        .then(async r => ({ code: r.status, body: await r.text() }))
        .catch(() => ({ code: 0, body: '', why: late ? 'Timeout' : navigator.onLine === false ? 'Offline' : '' }))
        .then(r => { clearTimeout(t); done.set(id, JSON.stringify(r)); window.netDone(id); });
    },
    take(id) { const r = done.get(id); done.delete(id); return r; },
    put(k, v) { try { localStorage.setItem(KEY + k, v); return true; } catch { full = true; return false; } },
    get(k) { try { return localStorage.getItem(KEY + k); } catch { return null; } },
    remove(k) { try { localStorage.removeItem(KEY + k); return true; } catch { return false; } },
    keys() { try { return JSON.stringify(Object.keys(localStorage).filter(k => k.startsWith(KEY)).map(k => k.slice(KEY.length))); } catch { return '[]'; } },
    save(name, mime, base64) {
      const u = URL.createObjectURL(new Blob([Uint8Array.from(atob(base64), c => c.charCodeAt(0))], { type: mime })), a = document.createElement('a');
      a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000);
    },
    copy(text) {
      const old = () => { const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); };
      navigator.clipboard?.writeText ? navigator.clipboard.writeText(text).catch(old) : old();
    },
    insets: () => '0,0', dark(on) { document.querySelector('meta[name=theme-color]').content = on ? '#0b0c0f' : '#ffffff'; }
  };
})();
