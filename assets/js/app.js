/* Router, pages, theme, command palette */
(function () {
  'use strict';
  var U = window.U, esc = U.esc, $ = U.$, $$ = U.$$;
  var app = $('#app');
  var HIST_KEY = 'dl-history', RECENT_TOOLS = 'dl-recent-tools';
  var POPULAR = ['json', 'subnet', 'dns', 'qr', 'base64', 'regex', 'diff', 'password'];
  var EXAMPLES = ['github.com', 'cloudflare.com', 'vnexpress.net'];

  // ---------- theme ----------
  function applyThemeIcon() {
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    $('.i-sun').classList.toggle('hidden', dark);
    $('.i-moon').classList.toggle('hidden', !dark);
  }
  $('#theme-toggle').addEventListener('click', function () {
    var t = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', t);
    localStorage.setItem('dl-theme', t);
    applyThemeIcon();
  });
  applyThemeIcon();
  $('#year').textContent = new Date().getFullYear();

  // ---------- history ----------
  function getHistory() { return U.store.get(HIST_KEY, []); }
  function pushHistory(d) {
    var h = getHistory().filter(function (x) { return x !== d; });
    h.unshift(d); U.store.set(HIST_KEY, h.slice(0, 12));
  }

  // ---------- shared fragments ----------
  function toolCard(t) {
    return '<a class="tool-card" href="#/tools/' + t.id + '"><span class="tool-badge">' + esc(t.badge) + '</span><div><h3>' + esc(t.name) + '</h3><p>' + esc(t.desc) + '</p></div></a>';
  }

  function lookupForm(value) {
    return '<form class="lookup-form" id="lookup-form" autocomplete="off">' +
      '<span class="prefix">https://</span>' +
      '<input type="text" id="lookup-input" name="d" placeholder="nhập domain, VD: example.com" value="' + esc(value || '') + '" spellcheck="false" autocapitalize="off" aria-label="Domain cần tra">' +
      '<button class="btn btn-primary" type="submit">Phân tích</button></form>' +
      '<div class="suggest">Thử: ' + EXAMPLES.map(function (e) { return '<button type="button" class="chip" data-ex="' + e + '">' + e + '</button>'; }).join('') + '</div>' +
      '<div class="err hidden" id="lookup-err" style="margin-top:8px"></div>';
  }

  function bindLookupForm() {
    var f = $('#lookup-form');
    if (!f) return;
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var d = window.Lookup.normalize($('#lookup-input').value);
      var err = $('#lookup-err');
      if (!d) { err.textContent = 'Domain không hợp lệ. Nhập dạng example.com hoặc dán cả URL.'; err.classList.remove('hidden'); return; }
      err.classList.add('hidden');
      if (location.hash === '#/domain/' + d) route(); else location.hash = '#/domain/' + d;
    });
    $$('[data-ex]').forEach(function (b) {
      b.addEventListener('click', function () { $('#lookup-input').value = b.getAttribute('data-ex'); f.requestSubmit ? f.requestSubmit() : f.dispatchEvent(new Event('submit')); });
    });
  }

  function historyBlock() {
    var h = getHistory();
    return '<section class="block" style="padding-top:8px"><div class="section-head"><h2 style="font-size:17px;margin:0">Tra cứu gần đây</h2>' +
      (h.length ? '<button class="btn btn-sm btn-ghost" id="clear-hist">Xoá lịch sử</button>' : '') + '</div>' +
      (h.length ? '<div class="history">' + h.map(function (d) { return '<a href="#/domain/' + esc(d) + '">' + esc(d) + '</a>'; }).join('') + '</div>'
        : '<p class="muted small">Chưa có. Lịch sử chỉ lưu trong trình duyệt của bạn (localStorage).</p>') + '</section>';
  }

  // ---------- pages ----------
  function pageHome() {
    document.title = 'dailoc.dev — Tra cứu domain, DNS, WHOIS, SSL & công cụ dev';
    var pop = POPULAR.map(window.Tools.get).filter(Boolean);
    app.innerHTML =
      '<div class="wrap"><section class="hero"><h1>Tra cứu domain, DNS, WHOIS và SSL trong vài giây</h1>' +
      '<p class="lead">Nhập domain để xem bản ghi DNS, thông tin đăng ký (RDAP), chứng chỉ SSL, IP và nơi đặt server. Kèm bộ công cụ dev chạy ngay trên trình duyệt.</p>' +
      lookupForm('') + '</section>' + historyBlock() +
      '<section class="block"><div class="section-head"><div><h2>Công cụ hay dùng</h2><p>Chạy hoàn toàn trên trình duyệt, không gửi dữ liệu đi đâu.</p></div><a class="btn btn-sm" href="#/tools">Tất cả ' + window.Tools.list.length + ' công cụ</a></div>' +
      '<div class="tool-grid">' + pop.map(toolCard).join('') + '</div></section>' +
      '<section class="block faq"><h2>Câu hỏi thường gặp</h2>' +
      faq('Dữ liệu tra cứu lấy từ đâu?', 'DNS qua DNS-over-HTTPS của Cloudflare (dự phòng Google). Thông tin đăng ký domain qua RDAP, hỏi thẳng server của registry theo danh sách IANA (data.iana.org). Chứng chỉ SSL lấy từ Certificate Transparency log (Cert Spotter, dự phòng crt.sh). Vị trí IP và nhà mạng từ ipwho.is. Tất cả được gọi trực tiếp từ trình duyệt của bạn lúc bấm Phân tích.') +
      faq('Sao domain .vn không có thông tin WHOIS?', 'VNNIC chưa cung cấp RDAP công khai cho .vn, và WHOIS cổng 43 thì trình duyệt không gọi được. Với .vn, DNS, SSL và IP vẫn tra bình thường; phần đăng ký bạn xem trên trang WHOIS của VNNIC.') +
      faq('Thông tin SSL có phải cert đang chạy trên server không?', 'Không hẳn. Trình duyệt không cho JavaScript đọc chứng chỉ của trang khác, nên trang này hiển thị cert mới nhất còn hạn được ghi trong CT log cho đúng host đó, cộng với việc kiểm tra server có phản hồi qua HTTPS hay không. Thường khớp với cert đang dùng, nhưng có thể lệch nếu server chưa cài cert mới.') +
      faq('Điểm cấu hình được tính thế nào?', 'Là tổng của các mục kiểm tra kỹ thuật hiển thị ngay trong báo cáo (phân giải DNS, HTTPS, SSL còn hạn, domain còn hạn, số nameserver, SPF, DMARC, IPv6, CAA, DNSSEC). Mục nào không lấy được dữ liệu thì không tính vào điểm. Đây là điểm về cấu hình, không đánh giá độ uy tín hay giá trị của website.') +
      faq('Các công cụ có gửi dữ liệu của tôi lên server không?', 'Không. JSON, Base64, JWT, hash, mật khẩu, QR, nén ảnh, diff… đều chạy bằng JavaScript trên máy bạn. Chỉ phần tra cứu domain và DNS Lookup gọi ra các API public kể trên.') +
      '</section></div>';
    bindLookupForm();
    bindClearHist();
  }

  function faq(q, a) { return '<details><summary>' + esc(q) + '</summary><p>' + esc(a) + '</p></details>'; }

  function bindClearHist() {
    var b = $('#clear-hist');
    if (b) b.onclick = function () { U.store.set(HIST_KEY, []); route(); };
  }

  // ---------- domain report ----------
  var runId = 0;
  function pageDomain(domain, force) {
    var d = window.Lookup.normalize(domain);
    if (!d) { pageHome(); return; }
    document.title = d + ' — báo cáo domain | dailoc.dev';
    var my = ++runId;
    app.innerHTML =
      '<div class="wrap"><section class="hero" style="padding-bottom:0">' + lookupForm(d) + '</section>' +
      '<div class="result" id="result"><div class="card card-pad"><h3>Đang phân tích ' + esc(d) + '</h3>' +
      '<ul class="steps" id="steps">' +
      step('dns', 'Truy vấn DNS (A, AAAA, NS, MX, TXT, CAA, SOA, DMARC)') +
      step('rdap', 'Lấy thông tin đăng ký qua RDAP') +
      step('ssl', 'Kiểm tra HTTPS và chứng chỉ trong CT log') +
      step('ip', 'Tra vị trí IP và nhà mạng') +
      '</ul></div></div></div>';
    bindLookupForm();
    window.Lookup.analyze(d, function (k, s) {
      if (my !== runId) return;
      var li = $('#step-' + k); if (!li) return;
      li.className = s === 'done' ? 'done' : s === 'fail' ? 'fail' : '';
      $('.ic', li).outerHTML = s === 'run' ? '<span class="spinner ic"></span>' : '<span class="dot ic ' + (s === 'done' ? 'ok' : 'bad') + '">' + (s === 'done' ? '✓' : '×') + '</span>';
    }, { force: !!force }).then(function (r) {
      if (my !== runId) return;
      pushHistory(d);
      renderReport(r);
    });
  }

  function step(k, label) { return '<li id="step-' + k + '"><span class="spinner ic"></span>' + esc(label) + '</li>'; }

  function recs(dns, t) { return (dns && dns[t] && dns[t].answers) || []; }

  function renderReport(r) {
    var dns = r.dns || {}, rd = r.rdap, ip = r.ip, sc = r.score;
    var A = recs(dns, 'A'), AAAA = recs(dns, 'AAAA');
    var cert = r.ct && r.ct.certs && r.ct.certs[0];
    var na = '<span class="muted">—</span>';

    function kv(k, v, sub) { return '<div class="kv"><div class="kv-k">' + k + '</div><div class="kv-v">' + v + (sub ? '<span class="sub">' + sub + '</span>' : '') + '</div></div>'; }

    var expDays = rd && rd.expires ? U.daysBetween(new Date(), new Date(rd.expires)) : null;
    var certDays = cert ? U.daysBetween(new Date(), new Date(cert.notAfter)) : null;
    var tld = r.domain.split('.').pop();

    var rdapNote = !r.rdapError ? '' : tld === 'vn'
      ? 'Đuôi .vn không có RDAP công khai. Xem thông tin đăng ký tại <a href="https://vnnic.vn" target="_blank" rel="noopener">vnnic.vn</a>.'
      : /không có RDAP/.test(r.rdapError) ? 'Đuôi .' + esc(tld) + ' chưa có RDAP công khai.'
      : 'Không lấy được RDAP (' + esc(r.rdapError) + '). Bấm Chạy lại để thử lần nữa.';

    var kvs =
      (rd && rd.registered === false
        ? kv('Tuổi domain', '<span class="tag ok">Chưa đăng ký</span>', 'Registry trả HTTP ' + esc(rd.http_code))
        : kv('Tuổi domain', rd && rd.created ? esc(U.humanAge(rd.created)) : na, rd && rd.created ? 'Đăng ký ' + U.fmtDate(rd.created) : (r.rdapError ? 'Không có RDAP' : ''))) +
      kv('Hết hạn', rd && rd.expires ? U.fmtDate(rd.expires) : na, expDays != null ? (expDays > 0 ? 'Còn ' + expDays + ' ngày' : 'Đã quá hạn') : '') +
      kv('Nhà đăng ký', rd && rd.registrar ? esc(rd.registrar) : na, rd && rd.registrarIana ? 'IANA ID ' + esc(rd.registrarIana) : '') +
      kv('SSL (CT log)', cert ? esc(cert.issuer.split(' (')[0]) : (r.ct ? '<span class="err">Không thấy cert còn hạn</span>' : na), certDays != null ? 'Còn ' + certDays + ' ngày · hết ' + U.fmtDate(cert.notAfter) : '') +
      kv('HTTPS', r.https ? (r.https.ok ? '<span class="tag ok">Phản hồi</span>' : '<span class="tag warn">Không kết nối được</span>') : na, r.https && r.https.ok ? r.https.ms + ' ms (từ trình duyệt bạn)' : (r.https ? esc(r.https.error) : '')) +
      kv('Server / IP', ip ? esc(ip.ip) : (A[0] ? esc(A[0].data) : na), ip ? esc([ip.flag, ip.city, ip.country].filter(Boolean).join(' ')) + (ip.org || ip.isp ? ' · ' + esc(ip.org || ip.isp) : '') + (ip.asn ? ' · AS' + esc(ip.asn) : '') : (r.ipError ? esc(r.ipError) : ''));

    var mark = { ok: '✓', warn: '!', bad: '×', na: '–' };
    var checksHtml = '<ul class="checks">' + sc.items.map(function (i) {
      return '<li><span class="dot ' + i.state + '">' + mark[i.state] + '</span><div><div>' + esc(i.label) + '</div>' + (i.detail ? '<div class="small muted">' + esc(i.detail) + '</div>' : '') + '</div><span class="pts">' + (i.state === 'na' ? 'không tính' : i.pts + 'đ') + '</span></li>';
    }).join('') + '</ul>';

    function recTable(types) {
      var rows = '';
      types.forEach(function (t) {
        var x = dns[t];
        var label = t === 'DMARC' ? (x && x.inherited ? '_dmarc.' + esc(x.from) : '_dmarc TXT') : t;
        if (!x) return;
        if (x.error) { rows += '<tr><th>' + label + '</th><td class="err">lỗi truy vấn</td></tr>'; return; }
        var v = x.answers.map(function (a) { return esc(a.data); }).join('<br>');
        rows += '<tr><th>' + label + (x.answers.length ? ' <span class="muted">TTL ' + x.answers[0].ttl + '</span>' : '') + '</th><td>' + (v || '<span class="muted">—</span>') + '</td></tr>';
      });
      return '<table class="t">' + rows + '</table>';
    }

    function row(k, v) { return v ? '<tr><th>' + k + '</th><td>' + v + '</td></tr>' : ''; }
    var rdapSrc = rd ? '<p class="note">' + (rd.cached ? 'Cache local (15 phút)' : 'RDAP live') + ' · nguồn: ' + esc(rd.bootstrap_source) +
      ' · <a href="' + esc(rd.source_url) + '" target="_blank" rel="noopener">' + esc(rd.rdap_base_url) + '</a></p>' +
      '<details style="margin-top:8px"><summary class="small muted" style="cursor:pointer">Raw RDAP JSON</summary><pre class="out" style="max-height:320px;overflow:auto">' +
      esc(typeof rd.raw === 'string' ? rd.raw : JSON.stringify(rd.raw, null, 2)) + '</pre></details>' : '';
    var whoisHtml = !rd ? '<p class="muted">' + (rdapNote || 'Không có dữ liệu.') + '</p>'
      : rd.registered === false ? '<p>Registry báo <span class="mono">' + esc(rd.ldhName) + '</span> <b>chưa đăng ký</b> (HTTP ' + esc(rd.http_code) + ').</p>' + rdapSrc
      : '<table class="t">' +
      row('Domain', esc(rd.ldhName)) +
      row('Handle', rd.handle ? esc(rd.handle) : '') +
      row('Nhà đăng ký', rd.registrar ? esc(rd.registrar) + (rd.registrarIana ? ' <span class="muted">(IANA ' + esc(rd.registrarIana) + ')</span>' : '') : '—') +
      row('Email registrar', rd.registrarEmail ? esc(rd.registrarEmail) : '') +
      row('Phone registrar', rd.registrarPhone ? esc(rd.registrarPhone) : '') +
      row('Chủ thể', rd.registrant ? esc(rd.registrant) : '') +
      row('Ngày đăng ký', U.fmtDate(rd.created)) +
      row('Ngày hết hạn', U.fmtDate(rd.expires)) +
      row('Cập nhật', U.fmtDate(rd.updated)) +
      row('RDAP DB cập nhật', rd.rdapDbUpdated ? U.fmtDate(rd.rdapDbUpdated) : '') +
      row('Trạng thái', rd.status.map(function (s) { return '<span class="tag">' + esc(s) + '</span>'; }).join('') || '—') +
      row('Nameserver', rd.nameservers.map(esc).join('<br>') || '—') +
      row('DNSSEC', rd.dnssec == null ? '—' : rd.dnssec ? 'signedDelegation' : 'unsigned') +
      '</table>' + (rd.queried !== r.domain ? '<p class="note">RDAP tra theo domain gốc ' + esc(rd.queried) + '.</p>' : '') +
      (!rd.registrant ? '<p class="note">Thông tin chủ thể thường bị ẩn (GDPR / privacy) trong RDAP.</p>' : '') + rdapSrc;

    var sslHtml = r.ct ? (cert ? '<table class="t">' +
      '<tr><th>Tổ chức cấp</th><td>' + esc(cert.issuer) + '</td></tr>' +
      '<tr><th>Hiệu lực từ</th><td>' + U.fmtDate(cert.notBefore) + '</td></tr>' +
      '<tr><th>Hết hạn</th><td>' + U.fmtDate(cert.notAfter) + ' (' + certDays + ' ngày)</td></tr>' +
      '<tr><th>Tên trong cert</th><td>' + cert.names.slice(0, 12).map(esc).join('<br>') + (cert.names.length > 12 ? '<br>… +' + (cert.names.length - 12) : '') + '</td></tr>' +
      '<tr><th>Cert còn hạn trong log</th><td>' + r.ct.certs.length + (cert.link ? ' · <a href="' + esc(cert.link) + '" target="_blank" rel="noopener">xem trên crt.sh</a>' : '') + '</td></tr>' +
      '</table>' : '<p>Không tìm thấy chứng chỉ còn hạn cho đúng host <span class="mono">' + esc(r.domain) + '</span> trong CT log.</p>') +
      '<p class="note">Nguồn: ' + esc(r.ct.source) + '. Đây là cert ghi trong Certificate Transparency log, không phải đọc trực tiếp từ server.</p>'
      : '<p class="muted">Không truy vấn được CT log' + (r.ctError ? ' (' + esc(r.ctError) + ')' : '') + '. Các dịch vụ CT log có giới hạn lượt gọi, thử lại sau ít phút.</p>';

    var ipHtml = ip ? '<table class="t">' +
      '<tr><th>IP</th><td>' + esc(ip.ip) + '</td></tr>' +
      '<tr><th>Vị trí</th><td>' + esc([ip.city, ip.region, ip.country].filter(Boolean).join(', ')) + '</td></tr>' +
      '<tr><th>Tổ chức</th><td>' + esc(ip.org || '—') + '</td></tr>' +
      '<tr><th>ISP</th><td>' + esc(ip.isp || '—') + '</td></tr>' +
      '<tr><th>ASN</th><td>' + (ip.asn ? 'AS' + esc(ip.asn) : '—') + '</td></tr></table>' +
      '<p class="note">Vị trí theo cơ sở dữ liệu GeoIP của ipwho.is, có thể là vị trí CDN (Cloudflare, Akamai…) chứ không phải server gốc.</p>'
      : '<p class="muted">' + esc(r.ipError || 'Không có dữ liệu') + '</p>';

    $('#result').innerHTML =
      '<div class="result-head"><h2>' + esc(r.domain) + '</h2><div class="row">' +
      '<button class="btn btn-sm" id="copy-link">Copy link báo cáo</button><button class="btn btn-sm" id="rerun">Chạy lại</button>' +
      '<a class="btn btn-sm" href="https://' + esc(r.domain) + '" target="_blank" rel="noopener nofollow">Mở website ↗</a></div></div>' +
      '<div class="card score-wrap"><div class="score-box"><div class="score-num">' + (sc.value == null ? '--' : sc.value) + '<small>/100</small></div>' +
      '<div class="score-label">' + (sc.value == null ? 'Không đủ dữ liệu để chấm điểm' : 'Điểm cấu hình kỹ thuật') + '</div><div class="score-bar"><span style="width:0" data-w="' + (sc.value || 0) + '"></span></div></div>' +
      '<div class="kv-grid">' + kvs + '</div></div>' +
      '<div class="panels">' +
      '<div class="card panel"><h3>Các mục kiểm tra <span class="src">mục “không tính” không ảnh hưởng điểm</span></h3><div class="body">' + checksHtml + '</div></div>' +
      '<div class="card panel"><h3>Đăng ký domain <span class="src">RDAP</span></h3><div class="body">' + whoisHtml + '</div></div>' +
      '<div class="card panel"><h3>Chứng chỉ SSL <span class="src">Certificate Transparency</span></h3><div class="body">' + sslHtml + '</div></div>' +
      '<div class="card panel"><h3>Server / IP <span class="src">ipwho.is</span></h3><div class="body">' + ipHtml + '</div></div>' +
      '<div class="card panel full"><h3>Bản ghi DNS <span class="src">DNS-over-HTTPS' + (dns.A && dns.A.ad ? ' · DNSSEC validated' : '') + '</span></h3><div class="body">' +
      (r.dnsError ? '<p class="err">' + esc(r.dnsError) + '</p>' : recTable(['A', 'AAAA', 'CNAME', 'NS', 'MX', 'TXT', 'DMARC', 'CAA', 'SOA'])) + '</div></div>' +
      '</div><p class="note" style="margin-top:16px">Tra lúc ' + new Date(r.at).toLocaleString('vi-VN') + '. Báo cáo là kết quả kiểm tra kỹ thuật tự động, không phải đánh giá độ tin cậy của website.</p>';

    requestAnimationFrame(function () { var b = $('.score-bar span'); if (b) b.style.width = b.getAttribute('data-w') + '%'; });
    $('#copy-link').onclick = function () { U.copy(location.href, this); };
    $('#rerun').onclick = function () { pageDomain(r.domain, true); };
  }

  // ---------- tools ----------
  function pageTools() {
    document.title = 'Công cụ dev miễn phí | dailoc.dev';
    var T = window.Tools;
    app.innerHTML = '<div class="wrap tool-page"><h1>Công cụ</h1><p class="tool-desc">' + T.list.length + ' công cụ chạy trên trình duyệt. Dữ liệu bạn nhập không rời khỏi máy.</p>' +
      '<input type="search" class="filter-input" id="tool-filter" placeholder="Lọc công cụ…" aria-label="Lọc công cụ"><div id="tool-cats"></div></div>';
    function draw(q) {
      q = (q || '').toLowerCase();
      var html = '';
      Object.keys(T.cats).forEach(function (c) {
        var items = T.list.filter(function (t) { return t.cat === c && (!q || (t.name + ' ' + t.desc + ' ' + t.id).toLowerCase().indexOf(q) !== -1); });
        if (items.length) html += '<div class="cat-title">' + esc(T.cats[c]) + '</div><div class="tool-grid">' + items.map(toolCard).join('') + '</div>';
      });
      $('#tool-cats').innerHTML = html || '<p class="muted">Không tìm thấy công cụ nào.</p>';
    }
    $('#tool-filter').addEventListener('input', function () { draw(this.value); });
    draw('');
  }

  function pageTool(id) {
    var t = window.Tools.get(id);
    if (!t) { pageTools(); return; }
    document.title = t.name + ' | dailoc.dev';
    var rec = U.store.get(RECENT_TOOLS, []).filter(function (x) { return x !== id; });
    rec.unshift(id); U.store.set(RECENT_TOOLS, rec.slice(0, 8));
    var related = window.Tools.list.filter(function (x) { return x.cat === t.cat && x.id !== t.id; }).slice(0, 4);
    app.innerHTML = '<div class="wrap tool-page"><div class="crumbs"><a href="#/tools">Công cụ</a> / ' + esc(window.Tools.cats[t.cat]) + '</div>' +
      '<div class="tool-head"><span class="tool-badge">' + esc(t.badge) + '</span><h1>' + esc(t.name) + '</h1></div>' +
      '<p class="tool-desc">' + esc(t.desc) + '</p><div id="tool-root"></div>' +
      (related.length ? '<section class="block"><h2 style="font-size:17px">Công cụ liên quan</h2><div class="tool-grid">' + related.map(toolCard).join('') + '</div></section>' : '') + '</div>';
    try { t.render($('#tool-root')); }
    catch (e) { $('#tool-root').innerHTML = '<p class="err">Lỗi khi tải công cụ: ' + esc(e.message) + '</p>'; }
  }

  function pageAbout() {
    document.title = 'Giới thiệu | dailoc.dev';
    app.innerHTML = '<div class="wrap tool-page prose"><h1>Giới thiệu</h1>' +
      '<p>dailoc.dev là trang tra cứu domain và bộ công cụ nhỏ cho dân IT, chạy hoàn toàn dạng static. Không có tài khoản, không quảng cáo, không lưu dữ liệu tra cứu trên server.</p>' +
      '<h2>Nguồn dữ liệu</h2><ul>' +
      '<li><b>DNS</b>: DNS-over-HTTPS của <span class="mono">cloudflare-dns.com</span>, dự phòng <span class="mono">dns.google</span>.</li>' +
      '<li><b>Đăng ký domain</b>: RDAP hỏi thẳng server của registry, địa chỉ lấy từ IANA bootstrap (<span class="mono">data.iana.org</span>, cache 24h), dự phòng bằng bảng có sẵn cho .com/.net/.org/.info/.biz/.pro/.io/.ai. Kết quả cache 15 phút trong trình duyệt. Một số đuôi, trong đó có .vn, chưa có RDAP công khai.</li>' +
      '<li><b>SSL</b>: Certificate Transparency log qua <span class="mono">api.certspotter.com</span>, dự phòng <span class="mono">crt.sh</span>. Trạng thái HTTPS kiểm tra bằng một request từ chính trình duyệt của bạn.</li>' +
      '<li><b>IP</b>: <span class="mono">ipwho.is</span> cho vị trí, ISP và ASN.</li></ul>' +
      '<h2>Giới hạn</h2><ul>' +
      '<li>Trình duyệt không đọc được chứng chỉ TLS hay header HTTP của domain khác, nên SSL dựa trên CT log.</li>' +
      '<li>WHOIS cổng 43 không gọi được từ trình duyệt, nên chỉ dùng RDAP.</li>' +
      '<li>Các API public đều có giới hạn số lượt gọi. Nếu một nguồn lỗi, báo cáo sẽ ghi rõ là không lấy được thay vì đoán.</li></ul>' +
      '<h2>Quyền riêng tư</h2><p>Lịch sử tra cứu chỉ lưu trong localStorage của trình duyệt bạn. Khi bạn tra một domain, tên domain đó được gửi tới các dịch vụ nêu trên.</p></div>';
  }

  // ---------- palette ----------
  function openPalette() {
    if ($('.palette-bg')) return;
    var bg = document.createElement('div'); bg.className = 'palette-bg';
    bg.innerHTML = '<div class="palette" role="dialog" aria-label="Tìm công cụ"><input type="text" placeholder="Tìm công cụ hoặc gõ domain rồi Enter…" aria-label="Tìm"><ul></ul></div>';
    document.body.appendChild(bg);
    var inp = $('input', bg), ul = $('ul', bg), sel = 0, items = [];
    function draw() {
      var q = inp.value.trim().toLowerCase();
      items = window.Tools.list.filter(function (t) { return !q || (t.name + ' ' + t.desc + ' ' + t.id).toLowerCase().indexOf(q) !== -1; })
        .map(function (t) { return { href: '#/tools/' + t.id, badge: t.badge, label: t.name }; });
      var d = window.Lookup.normalize(q);
      if (d && q.indexOf('.') !== -1) items.unshift({ href: '#/domain/' + d, badge: 'www', label: 'Phân tích ' + d });
      sel = Math.min(sel, Math.max(0, items.length - 1));
      ul.innerHTML = items.map(function (it, i) { return '<li><a href="' + it.href + '" class="' + (i === sel ? 'sel' : '') + '"><span class="tool-badge">' + esc(it.badge) + '</span>' + esc(it.label) + '</a></li>'; }).join('') || '<li class="muted" style="padding:10px">Không có kết quả</li>';
    }
    function close() { bg.remove(); }
    inp.addEventListener('input', function () { sel = 0; draw(); });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, items.length - 1); draw(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); draw(); e.preventDefault(); }
      else if (e.key === 'Enter' && items[sel]) { location.hash = items[sel].href; close(); }
      else if (e.key === 'Escape') close();
    });
    bg.addEventListener('click', function (e) { if (e.target === bg || e.target.closest('a')) close(); });
    draw(); inp.focus();
  }
  $('#open-palette').addEventListener('click', openPalette);
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); }
  });

  // ---------- router ----------
  function route() {
    var h = location.hash.replace(/^#\/?/, '');
    var parts = h.split('/').map(function (p) { try { return decodeURIComponent(p); } catch (e) { return p; } });
    var nav = 'home';
    if (parts[0] === 'domain' && parts[1]) pageDomain(parts.slice(1).join('/'));
    else if (parts[0] === 'tools' && parts[1]) { nav = 'tools'; pageTool(parts[1]); }
    else if (parts[0] === 'tools') { nav = 'tools'; pageTools(); }
    else if (parts[0] === 'about') { nav = 'about'; pageAbout(); }
    else pageHome();
    $$('[data-nav]').forEach(function (a) { a.classList.toggle('active', a.getAttribute('data-nav') === nav); });
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);

  // Support pretty links like dailoc.dev/?d=example.com or /domain/example.com redirected from 404.html
  (function () {
    var qs = new URLSearchParams(location.search);
    var d = qs.get('d') || qs.get('domain');
    var p = qs.get('p');
    if (d || p) {
      history.replaceState(null, '', location.pathname + (d ? '#/domain/' + encodeURIComponent(d) : '#' + p));
    }
  })();
  route();
})();
