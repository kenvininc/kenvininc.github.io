/* Shared helpers */
(function () {
  'use strict';
  var U = {};

  U.esc = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  U.$ = function (sel, root) { return (root || document).querySelector(sel); };
  U.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  U.fetchTimeout = function (url, opts, ms) {
    opts = opts || {};
    ms = ms || 12000;
    var ctrl = new AbortController(), timedOut = false;
    var t = setTimeout(function () { timedOut = true; ctrl.abort(); }, ms);
    opts.signal = ctrl.signal;
    return fetch(url, opts).catch(function (e) {
      if (timedOut) { var te = new Error('quá thời gian chờ ' + Math.round(ms / 1000) + 's'); te.name = 'TimeoutError'; throw te; }
      if (e && e.name === 'TypeError') { var ne = new Error('không kết nối được (mạng, firewall hoặc extension chặn)'); ne.name = 'TypeError'; throw ne; }
      throw e;
    }).finally(function () { clearTimeout(t); });
  };

  U.fetchJSON = function (url, opts, ms) {
    return U.fetchTimeout(url, opts, ms).then(function (r) {
      if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
      return r.json();
    });
  };

  U.copy = function (text, btn) {
    var done = function () {
      if (!btn) return;
      var old = btn.textContent;
      btn.textContent = 'Đã copy';
      setTimeout(function () { btn.textContent = old; }, 1200);
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(); });
    } else { fallback(); }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { /* ignore */ }
      ta.remove();
    }
  };

  U.store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  };

  U.fmtDate = function (d) {
    if (!d) return '—';
    var x = d instanceof Date ? d : new Date(d);
    if (isNaN(x)) return String(d);
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(x.getDate()) + '/' + p(x.getMonth() + 1) + '/' + x.getFullYear();
  };

  U.daysBetween = function (a, b) { return Math.round((b - a) / 86400000); };

  U.humanAge = function (from) {
    var d = new Date(from);
    if (isNaN(d)) return '—';
    var now = new Date();
    var months = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
    if (now.getDate() < d.getDate()) months--;
    var y = Math.floor(months / 12), m = months % 12;
    if (y <= 0 && m <= 0) return U.daysBetween(d, now) + ' ngày';
    return (y ? y + ' năm ' : '') + (m ? m + ' tháng' : '');
  };

  U.bytes = function (n) {
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(2) + ' MB';
  };

  U.debounce = function (fn, ms) {
    var t;
    return function () { var a = arguments, s = this; clearTimeout(t); t = setTimeout(function () { fn.apply(s, a); }, ms); };
  };

  U.download = function (blobOrUrl, name) {
    var url = typeof blobOrUrl === 'string' ? blobOrUrl : URL.createObjectURL(blobOrUrl);
    var a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    if (typeof blobOrUrl !== 'string') setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  };

  // UTF-8 safe base64
  U.b64encode = function (str) {
    var bytes = new TextEncoder().encode(str), bin = '';
    for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  };
  U.b64decode = function (b64) {
    var s = b64.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  };

  window.U = U;
})();
