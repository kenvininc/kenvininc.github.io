/* Domain lookup: DNS (DoH), RDAP, Certificate Transparency, IP info.
 * Everything runs in the browser against public CORS-enabled APIs.
 * Nothing is guessed: a source that fails is shown as unavailable. */
(function () {
  'use strict';
  var U = window.U;

  var DNS_TYPES = { A: 1, NS: 2, CNAME: 5, SOA: 6, MX: 15, TXT: 16, AAAA: 28, CAA: 257 };

  function normalize(input) {
    var s = String(input || '').trim().toLowerCase();
    if (!s) return null;
    s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
    s = s.split(/[\/?#]/)[0];
    s = s.replace(/^[^@]*@/, '').replace(/:\d+$/, '').replace(/\.$/, '');
    if (!s) return null;
    var host;
    try { host = new URL('http://' + s).hostname; } catch (e) { return null; }
    if (!/^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/.test(host)) return null;
    return host;
  }

  // ---------- DNS over HTTPS ----------
  function doh(name, type) {
    var q = 'name=' + encodeURIComponent(name) + '&type=' + type;
    var cf = U.fetchJSON('https://cloudflare-dns.com/dns-query?' + q + '&do=1', { headers: { accept: 'application/dns-json' } }, 8000);
    return cf.catch(function () {
      return U.fetchJSON('https://dns.google/resolve?' + q + '&do=1', {}, 8000);
    }).then(function (j) {
      var code = DNS_TYPES[type];
      var ans = (j.Answer || []).filter(function (a) { return a.type === code; }).map(function (a) {
        return { data: a.data, ttl: a.TTL };
      });
      return { status: j.Status, ad: !!j.AD, answers: ans, raw: j };
    });
  }

  function dnsAll(domain) {
    var types = Object.keys(DNS_TYPES);
    var jobs = types.map(function (t) {
      return doh(domain, t).then(function (r) { return [t, r]; }, function (e) { return [t, { error: e.message }]; });
    });
    jobs.push(doh('_dmarc.' + domain, 'TXT').then(function (r) { return ['DMARC', r]; }, function (e) { return ['DMARC', { error: e.message }]; }));
    // DMARC policy is inherited from the organizational domain (approximated as the last 2 labels)
    var labels = domain.split('.');
    if (labels.length > 2) {
      var org = labels.slice(-2).join('.');
      jobs.push(doh('_dmarc.' + org, 'TXT').then(function (r) { r.from = org; return ['DMARC_ORG', r]; }, function () { return ['DMARC_ORG', null]; }));
    }
    return Promise.all(jobs).then(function (rows) {
      var out = {};
      rows.forEach(function (r) { out[r[0]] = r[1]; });
      var hasDmarc = function (x) { return x && x.answers && x.answers.some(function (a) { return /v=DMARC1/i.test(a.data); }); };
      if (!hasDmarc(out.DMARC) && hasDmarc(out.DMARC_ORG)) { out.DMARC = out.DMARC_ORG; out.DMARC.inherited = true; }
      delete out.DMARC_ORG;
      return out;
    });
  }

  // ---------- RDAP (WHOIS) ----------
  // Same flow as whois.dailoc.dev/index.php:
  //   IANA bootstrap (cached 24h) -> registry RDAP server directly -> local fallback table.
  //   2xx = registered, 404 or "not found" body = not registered, anything else = unknown.
  //   Domain results are cached for 15 minutes.
  var IANA_BOOTSTRAP_URL = 'https://data.iana.org/rdap/dns.json';
  var BOOT_KEY = 'dl-rdap-boot', BOOTSTRAP_CACHE_TTL = 86400000;   // 24h
  var RESULT_PREFIX = 'dl-rdap:', RESULT_CACHE_TTL = 900000;        // 15 min
  var HTTP_TIMEOUT = 12000;
  var RDAP_HEADERS = { headers: { accept: 'application/rdap+json, application/json;q=0.9, */*;q=0.1' } };

  var FALLBACK_RDAP = {
    com: 'https://rdap.verisign.com/com/v1/',
    net: 'https://rdap.verisign.com/net/v1/',
    org: 'https://rdap.publicinterestregistry.org/rdap/',
    info: 'https://rdap.identitydigital.services/rdap/',
    biz: 'https://rdap.identitydigital.services/rdap/',
    pro: 'https://rdap.identitydigital.services/rdap/',
    io: 'https://rdap.nic.io/',
    ai: 'https://rdap.nic.ai/'
  };

  function withSlash(u) { return u.replace(/\/+$/, '') + '/'; }

  // { ok, http_code, effective_url, raw } ; network errors and timeouts reject
  function rdapGet(url) {
    return U.fetchTimeout(url, RDAP_HEADERS, HTTP_TIMEOUT).then(function (r) {
      return r.text().then(function (body) {
        var json = null;
        try { json = JSON.parse(body); } catch (e) { /* not JSON */ }
        var good = r.status >= 200 && r.status < 300 && json && typeof json === 'object';
        return { ok: !!good, http_code: r.status, effective_url: r.url || url, raw: json || body };
      });
    });
  }

  function getIanaBootstrap() {
    var c = U.store.get(BOOT_KEY, null);
    if (c && c.at && c.data && Date.now() - c.at < BOOTSTRAP_CACHE_TTL) return Promise.resolve({ ok: true, cached: true, data: c.data });
    return U.fetchJSON(IANA_BOOTSTRAP_URL, {}, 20000).then(function (j) {
      // store only tld -> first URL, the full file is ~70 KB
      var data = {};
      (j.services || []).forEach(function (sv) {
        if (!Array.isArray(sv) || !Array.isArray(sv[0]) || !Array.isArray(sv[1])) return;
        var urls = sv[1].filter(function (u) { return typeof u === 'string'; });
        if (!urls[0]) return;
        sv[0].forEach(function (t) { if (typeof t === 'string') data[t.toLowerCase()] = urls[0]; });
      });
      U.store.set(BOOT_KEY, { at: Date.now(), data: data });
      return { ok: true, cached: false, data: data };
    }, function (e) { return { ok: false, error: e.message || 'Không tải được IANA RDAP bootstrap' }; });
  }

  function rdapBaseUrlForTld(tld) {
    tld = tld.toLowerCase();
    return getIanaBootstrap().then(function (b) {
      if (b.ok && b.data[tld]) return { ok: true, source: b.cached ? 'iana-bootstrap-cache' : 'iana-bootstrap-live', tld: tld, base_url: withSlash(b.data[tld]) };
      if (FALLBACK_RDAP[tld]) return { ok: true, source: 'local-fallback', tld: tld, base_url: withSlash(FALLBACK_RDAP[tld]) };
      return { ok: false, source: 'none', tld: tld, base_url: null, error: b.ok ? 'đuôi .' + tld + ' không có RDAP công khai' : b.error, noRdap: b.ok };
    });
  }

  function isNotFound(res) {
    if (res.http_code === 404) return true;
    if (res.ok) return false;
    var t = (typeof res.raw === 'string' ? res.raw : JSON.stringify(res.raw || '')).toLowerCase();
    return /not found|object not found|domain not found|no entries found/.test(t);
  }

  // Candidates: name as typed, then parent names (gist.github.com -> github.com), min 2 labels.
  function rdap(domain, opts) {
    opts = opts || {};
    var key = RESULT_PREFIX + domain;
    if (!opts.force) {
      var c = U.store.get(key, null);
      if (c && c.at && Date.now() - c.at < RESULT_CACHE_TTL && c.data) { c.data.cached = true; return Promise.resolve(c.data); }
    }
    var tld = domain.split('.').pop();
    var labels = domain.split('.'), candidates = [];
    for (var i = 0; i <= labels.length - 2 && candidates.length < 3; i++) candidates.push(labels.slice(i).join('.'));

    return rdapBaseUrlForTld(tld).then(function (base) {
      if (!base.ok) { var e = new Error(base.error); e.noRdap = !!base.noRdap; throw e; }
      var idx = 0;
      function next() {
        var name = candidates[idx++];
        var url = base.base_url + 'domain/' + encodeURIComponent(name);
        return rdapGet(url).then(function (res) {
          var meta = { queried: name, http_code: res.http_code, rdap_base_url: base.base_url, source_url: url, effective_url: res.effective_url, bootstrap_source: base.source, generated_at: new Date().toISOString(), cached: false };
          if (res.ok) return Object.assign(meta, { registered: true }, parseRdap(res.raw, name), { raw: res.raw });
          if (isNotFound(res)) {
            if (idx < candidates.length) return next();
            return Object.assign(meta, { registered: false, ldhName: name, raw: res.raw });
          }
          var err = new Error('RDAP server trả HTTP ' + res.http_code); err.status = res.http_code; throw err;
        });
      }
      return next();
    }).then(function (data) {
      U.store.set(key, { at: Date.now(), data: data });
      return data;
    });
  }

  function vcardValue(ent, field) {
    var v = ent && ent.vcardArray && ent.vcardArray[1];
    if (!Array.isArray(v)) return null;
    for (var i = 0; i < v.length; i++) {
      if (Array.isArray(v[i]) && v[i][0] === field && v[i][3] != null) {
        if (typeof v[i][3] === 'string') return v[i][3];
        if (Array.isArray(v[i][3])) return v[i][3].filter(function (x) { return typeof x === 'string' && x; }).join(', ');
      }
    }
    return null;
  }

  // Top-level entity first (as in index.php), then nested ones (registrant is often nested on some registries)
  function findEntity(entities, role) {
    var stack = (entities || []).slice();
    while (stack.length) {
      var e = stack.shift();
      if (e && (e.roles || []).indexOf(role) !== -1) return e;
      if (e && e.entities) stack = stack.concat(e.entities);
    }
    return null;
  }

  function publicId(ent, type) {
    var ids = (ent && ent.publicIds) || [];
    for (var i = 0; i < ids.length; i++) if (String(ids[i].type || '').toLowerCase() === type.toLowerCase()) return String(ids[i].identifier);
    return null;
  }

  function eventDate(j, action) {
    var evs = j.events || [];
    for (var i = 0; i < evs.length; i++) if (String(evs[i].eventAction || '').toLowerCase() === action && evs[i].eventDate) return evs[i].eventDate;
    return null;
  }

  function parseRdap(j, queried) {
    var registrar = findEntity(j.entities, 'registrar');
    var registrant = findEntity(j.entities, 'registrant');
    return {
      ldhName: String(j.ldhName || j.unicodeName || queried).toLowerCase(),
      handle: j.handle || null,
      registrar: registrar ? (vcardValue(registrar, 'fn') || registrar.handle || null) : null,
      registrarHandle: registrar ? registrar.handle || null : null,
      registrarIana: registrar ? publicId(registrar, 'IANA Registrar ID') : null,
      registrarEmail: registrar ? vcardValue(registrar, 'email') : null,
      registrarPhone: registrar ? vcardValue(registrar, 'tel') : null,
      registrant: registrant ? (vcardValue(registrant, 'fn') || vcardValue(registrant, 'org')) : null,
      created: eventDate(j, 'registration'),
      expires: eventDate(j, 'expiration'),
      updated: eventDate(j, 'last changed'),
      rdapDbUpdated: eventDate(j, 'last update of rdap database'),
      status: (j.status || []).filter(function (x) { return typeof x === 'string'; }),
      nameservers: (j.nameservers || []).map(function (n) { return String(n.ldhName || n.unicodeName || '').toLowerCase(); }).filter(Boolean),
      dnssec: j.secureDNS ? !!j.secureDNS.delegationSigned : null
    };
  }

  // ---------- Certificate Transparency ----------
  function matchesHost(name, host) {
    name = name.trim().toLowerCase();
    if (name === host) return true;
    if (name.indexOf('*.') === 0) {
      var base = name.slice(2);
      var rest = host.slice(0, host.length - base.length);
      return host.endsWith('.' + base) && rest.split('.').filter(Boolean).length === 1;
    }
    return false;
  }

  function ctCrtSh(host) {
    var url = 'https://crt.sh/?q=' + encodeURIComponent(host) + '&output=json&exclude=expired';
    return U.fetchJSON(url, {}, 15000).then(function (rows) {
      var now = Date.now();
      var certs = rows.filter(function (r) {
        var names = String(r.name_value || '').split('\n');
        return names.some(function (n) { return matchesHost(n, host); }) && Date.parse(r.not_after + 'Z') > now;
      }).map(function (r) {
        var m = /O=([^,]+)/.exec(r.issuer_name || '');
        var cn = /CN=([^,]+)/.exec(r.issuer_name || '');
        return {
          issuer: (m ? m[1] : '') + (cn ? ' (' + cn[1] + ')' : '') || r.issuer_name,
          notBefore: r.not_before + 'Z',
          notAfter: r.not_after + 'Z',
          names: String(r.name_value || '').split('\n'),
          link: 'https://crt.sh/?id=' + r.id
        };
      });
      return { source: 'crt.sh', certs: certs };
    });
  }

  function issuerLabel(iss) {
    if (!iss) return '—';
    var cn = /CN=([^,]+)/.exec(iss.name || '');
    var org = iss.friendly_name || ((/O=([^,]+)/.exec(iss.name || '') || [])[1]) || '';
    return (org + (cn ? ' (' + cn[1] + ')' : '')).trim() || iss.name || '—';
  }

  function ctCertSpotter(host) {
    var url = 'https://api.certspotter.com/v1/issuances?domain=' + encodeURIComponent(host) + '&expand=dns_names&expand=issuer';
    return U.fetchJSON(url, {}, 15000).then(function (rows) {
      var now = Date.now();
      var certs = rows.filter(function (r) {
        return (r.dns_names || []).some(function (n) { return matchesHost(n, host); }) && Date.parse(r.not_after) > now;
      }).map(function (r) {
        return {
          issuer: issuerLabel(r.issuer),
          notBefore: r.not_before,
          notAfter: r.not_after,
          names: r.dns_names || [],
          link: null
        };
      });
      return { source: 'Cert Spotter', certs: certs };
    });
  }

  function ct(host) {
    // Cert Spotter first: crt.sh is often overloaded (502/429).
    return ctCertSpotter(host).catch(function () { return ctCrtSh(host); }).then(function (r) {
      r.certs.sort(function (a, b) { return Date.parse(b.notBefore) - Date.parse(a.notBefore); });
      return r;
    });
  }

  // ---------- IP info ----------
  function ipInfo(ip) {
    return U.fetchJSON('https://ipwho.is/' + encodeURIComponent(ip), {}, 8000).then(function (j) {
      if (j.success === false) throw new Error(j.message || 'ipwho.is lỗi');
      var c = j.connection || {};
      return {
        ip: j.ip, country: j.country, countryCode: j.country_code, region: j.region, city: j.city,
        asn: c.asn, org: c.org, isp: c.isp, flag: j.flag && j.flag.emoji
      };
    });
  }

  // ---------- HTTPS reachability ----------
  // no-cors returns an opaque response if the server answers over TLS; a network/TLS error rejects.
  function httpsReach(host) {
    var t0 = performance.now();
    return U.fetchTimeout('https://' + host + '/', { mode: 'no-cors', cache: 'no-store', redirect: 'follow' }, 10000)
      .then(function () { return { ok: true, ms: Math.round(performance.now() - t0) }; },
        function (e) { return { ok: false, error: e.name === 'TimeoutError' ? 'quá thời gian chờ' : 'không kết nối được' }; });
  }

  // ---------- scoring ----------
  function score(r) {
    var items = [];
    function add(ok, label, pts, detail) { items.push({ state: ok, label: label, pts: pts, detail: detail || '' }); }
    var dns = r.dns || {};
    var A = (dns.A && dns.A.answers) || [], AAAA = (dns.AAAA && dns.AAAA.answers) || [];
    var NS = (dns.NS && dns.NS.answers) || [];
    // RFC 7505 null MX ("0 .") means the domain accepts no mail
    var MX = ((dns.MX && dns.MX.answers) || []).filter(function (m) { return !/^0\s+\.?$/.test(m.data.trim()); });
    var TXT = (dns.TXT && dns.TXT.answers) || [], DM = (dns.DMARC && dns.DMARC.answers) || [];
    var CAA = (dns.CAA && dns.CAA.answers) || [];
    var dnsFailed = !dns.A || dns.A.error;

    if (dnsFailed) add('na', 'Phân giải DNS', 15, 'Không truy vấn được DoH');
    else add(A.length || AAAA.length ? 'ok' : 'bad', 'Domain phân giải ra IP', 15, A.length || AAAA.length ? (A.length + ' A, ' + AAAA.length + ' AAAA') : 'Không có bản ghi A/AAAA');

    // A failed check from the visitor's browser can be the site or the visitor's own network/extensions,
    // so it is a warning, not a hard fail.
    if (r.https) add(r.https.ok ? 'ok' : 'warn', 'Website phản hồi qua HTTPS', 15, r.https.ok ? r.https.ms + ' ms' : 'Trình duyệt của bạn ' + r.https.error + '. Có thể site lỗi, hoặc mạng/firewall/extension phía bạn chặn.');
    else add('na', 'Website phản hồi qua HTTPS', 15);

    if (r.ct && r.ct.certs) {
      var c = r.ct.certs[0];
      if (!c) add('bad', 'Có chứng chỉ SSL còn hạn (CT log)', 15, 'Không tìm thấy cert còn hạn cho host này');
      else {
        var left = U.daysBetween(new Date(), new Date(c.notAfter));
        add(left > 14 ? 'ok' : 'warn', 'Có chứng chỉ SSL còn hạn (CT log)', 15, 'Còn ' + left + ' ngày');
      }
    } else add('na', 'Có chứng chỉ SSL còn hạn (CT log)', 15, r.ctError || '');

    if (r.rdap && r.rdap.registered === false) {
      add('bad', 'Domain còn hạn trên 30 ngày', 10, 'Registry báo domain chưa đăng ký');
    } else if (r.rdap && r.rdap.expires) {
      var d = U.daysBetween(new Date(), new Date(r.rdap.expires));
      add(d > 30 ? 'ok' : (d > 0 ? 'warn' : 'bad'), 'Domain còn hạn trên 30 ngày', 10, d > 0 ? 'Còn ' + d + ' ngày' : 'Đã hết hạn');
    } else add('na', 'Domain còn hạn trên 30 ngày', 10, 'Không có dữ liệu RDAP');

    if (!dnsFailed) {
      add(NS.length >= 2 ? 'ok' : 'warn', 'Có từ 2 nameserver trở lên', 10, NS.length + ' NS');
      var spf = TXT.some(function (t) { return /v=spf1/i.test(t.data); });
      var dmarc = DM.some(function (t) { return /v=DMARC1/i.test(t.data); });
      if (MX.length) {
        add(spf ? 'ok' : 'warn', 'Có bản ghi SPF', 8, spf ? '' : 'Có MX nhưng thiếu SPF');
        add(dmarc ? 'ok' : 'warn', 'Có bản ghi DMARC', 8, dmarc ? (dns.DMARC.inherited ? 'Kế thừa từ ' + dns.DMARC.from : '') : 'Có MX nhưng thiếu _dmarc');
      } else {
        add(spf ? 'ok' : 'na', 'Có bản ghi SPF', 8, 'Domain không có MX');
        add(dmarc ? 'ok' : 'na', 'Có bản ghi DMARC', 8, 'Domain không có MX');
      }
      add(AAAA.length ? 'ok' : 'warn', 'Hỗ trợ IPv6 (AAAA)', 6);
      add(CAA.length ? 'ok' : 'warn', 'Có bản ghi CAA', 5);
      var signed = (r.rdap && r.rdap.dnssec) || (dns.A && dns.A.ad);
      add(signed ? 'ok' : 'warn', 'DNSSEC', 8, signed ? 'Đã ký' : 'Chưa bật hoặc không xác minh được');
    }

    var got = 0, total = 0;
    items.forEach(function (i) {
      if (i.state === 'na') return;
      total += i.pts;
      if (i.state === 'ok') got += i.pts;
      else if (i.state === 'warn') got += i.pts * 0.4;
    });
    // Too little data to score honestly (e.g. DNS and RDAP both unreachable)
    return { items: items, value: total >= 40 ? Math.round(got / total * 100) : null, counted: total };
  }

  // ---------- orchestrator ----------
  // onStep(key, state) where state in 'run' | 'done' | 'fail'
  function analyze(domain, onStep, opts) {
    var step = onStep || function () {};
    var result = { domain: domain, at: new Date().toISOString() };

    step('dns', 'run');
    var pDns = dnsAll(domain).then(function (d) { result.dns = d; step('dns', d.A && !d.A.error ? 'done' : 'fail'); }, function (e) { result.dnsError = e.message; step('dns', 'fail'); });

    step('rdap', 'run');
    var pRdap = rdap(domain, opts).then(function (d) { result.rdap = d; step('rdap', 'done'); }, function (e) { result.rdapError = e.message; step('rdap', 'fail'); });

    step('ssl', 'run');
    var pHttps = httpsReach(domain).then(function (h) { result.https = h; });
    var pCt = ct(domain).then(function (c) { result.ct = c; }, function (e) { result.ctError = e.message; });
    var pSsl = Promise.all([pHttps, pCt]).then(function () { step('ssl', result.ct || (result.https && result.https.ok) ? 'done' : 'fail'); });

    step('ip', 'run');
    var pIp = pDns.then(function () {
      var a = result.dns && result.dns.A && result.dns.A.answers && result.dns.A.answers[0];
      var a6 = result.dns && result.dns.AAAA && result.dns.AAAA.answers && result.dns.AAAA.answers[0];
      var ip = a ? a.data : (a6 ? a6.data : null);
      if (!ip) { result.ipError = 'Không có IP để tra'; step('ip', 'fail'); return; }
      return ipInfo(ip).then(function (i) { result.ip = i; step('ip', 'done'); }, function (e) { result.ipError = e.message; step('ip', 'fail'); });
    });

    return Promise.all([pDns, pRdap, pSsl, pIp]).then(function () {
      result.score = score(result);
      return result;
    });
  }

  window.Lookup = { normalize: normalize, analyze: analyze, doh: doh };
})();
