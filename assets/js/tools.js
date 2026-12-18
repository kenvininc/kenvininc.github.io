/* Client-side tools. Nothing here sends data to a server. */
(function () {
  'use strict';
  var U = window.U, esc = U.esc, $ = U.$;

  var CATS = {
    net: 'Mạng & Web',
    data: 'Dữ liệu & định dạng',
    sec: 'Mã hoá & bảo mật',
    misc: 'Tiện ích'
  };

  function copyBtn(getText, label) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'btn btn-sm'; b.textContent = label || 'Copy';
    b.addEventListener('click', function () { U.copy(getText(), b); });
    return b;
  }

  function setStatus(el, ok, msg) {
    el.className = 'status ' + (ok === true ? 'ok' : ok === false ? 'bad' : '');
    el.textContent = msg || '';
  }

  var TOOLS = [];
  function tool(def) { TOOLS.push(def); }

  // ---------------- JSON formatter ----------------
  tool({
    id: 'json', name: 'JSON Formatter', badge: '{ }', cat: 'data',
    desc: 'Format, minify và kiểm tra JSON, báo đúng vị trí lỗi.',
    render: function (root) {
      root.innerHTML =
        '<div class="field"><label for="j-in">JSON đầu vào</label><textarea id="j-in" spellcheck="false" placeholder=\'{"hello":"world"}\'></textarea></div>' +
        '<div class="row"><button class="btn btn-primary" id="j-fmt">Format</button><button class="btn" id="j-min">Minify</button>' +
        '<select id="j-ind" style="width:auto"><option value="2">2 dấu cách</option><option value="4">4 dấu cách</option><option value="\t">Tab</option></select>' +
        '<label class="check"><input type="checkbox" id="j-sort"> Sắp xếp key</label><span id="j-copy"></span></div>' +
        '<div class="status" id="j-st"></div><div class="field"><label>Kết quả</label><textarea id="j-out" spellcheck="false" readonly></textarea></div>';
      var inp = $('#j-in', root), out = $('#j-out', root), st = $('#j-st', root);
      $('#j-copy', root).appendChild(copyBtn(function () { return out.value; }));
      function sortKeys(v) {
        if (Array.isArray(v)) return v.map(sortKeys);
        if (v && typeof v === 'object') { var o = {}; Object.keys(v).sort().forEach(function (k) { o[k] = sortKeys(v[k]); }); return o; }
        return v;
      }
      function run(min) {
        var txt = inp.value;
        if (!txt.trim()) { setStatus(st, null, ''); out.value = ''; return; }
        try {
          var v = JSON.parse(txt);
          if ($('#j-sort', root).checked) v = sortKeys(v);
          var ind = $('#j-ind', root).value;
          out.value = min ? JSON.stringify(v) : JSON.stringify(v, null, ind === '\t' ? '\t' : Number(ind));
          setStatus(st, true, 'JSON hợp lệ · ' + U.bytes(new Blob([out.value]).size));
        } catch (e) {
          var m = /position (\d+)/.exec(e.message), extra = '';
          if (m && !/line \d+/.test(e.message)) {
            var pos = +m[1], before = txt.slice(0, pos), line = before.split('\n').length, col = pos - before.lastIndexOf('\n');
            extra = ' (dòng ' + line + ', cột ' + col + ')';
          }
          setStatus(st, false, 'Lỗi: ' + e.message + extra);
        }
      }
      $('#j-fmt', root).onclick = function () { run(false); };
      $('#j-min', root).onclick = function () { run(true); };
    }
  });

  // ---------------- JSON -> XML ----------------
  tool({
    id: 'json-xml', name: 'JSON sang XML', badge: '</>', cat: 'data',
    desc: 'Chuyển JSON sang XML, tự xử lý mảng và key không hợp lệ.',
    render: function (root) {
      root.innerHTML =
        '<div class="row"><label>Thẻ gốc</label><input type="text" id="x-root" value="root" style="max-width:180px"></div>' +
        '<div class="cols" style="margin-top:12px"><div class="field"><label>JSON</label><textarea id="x-in" spellcheck="false"></textarea></div>' +
        '<div class="field"><label>XML</label><textarea id="x-out" readonly spellcheck="false"></textarea></div></div>' +
        '<div class="row"><button class="btn btn-primary" id="x-go">Chuyển đổi</button><span id="x-copy"></span></div><div class="status" id="x-st"></div>';
      var st = $('#x-st', root), out = $('#x-out', root);
      $('#x-copy', root).appendChild(copyBtn(function () { return out.value; }));
      function xesc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
      function tag(k) { var t = String(k).replace(/[^A-Za-z0-9_.-]/g, '_'); return /^[A-Za-z_]/.test(t) ? t : '_' + t; }
      function conv(k, v, ind) {
        var pad = '  '.repeat(ind), t = tag(k);
        if (Array.isArray(v)) return v.map(function (x) { return conv(k, x, ind); }).join('');
        if (v === null) return pad + '<' + t + '/>\n';
        if (typeof v === 'object') {
          var inner = Object.keys(v).map(function (kk) { return conv(kk, v[kk], ind + 1); }).join('');
          return pad + '<' + t + '>\n' + inner + pad + '</' + t + '>\n';
        }
        return pad + '<' + t + '>' + xesc(v) + '</' + t + '>\n';
      }
      $('#x-go', root).onclick = function () {
        try {
          var v = JSON.parse($('#x-in', root).value);
          var r = $('#x-root', root).value || 'root';
          var body = (v && typeof v === 'object' && !Array.isArray(v)) ? conv(r, v, 0) : conv(r, { item: v }, 0);
          out.value = '<?xml version="1.0" encoding="UTF-8"?>\n' + body;
          setStatus(st, true, 'Xong');
        } catch (e) { setStatus(st, false, 'JSON lỗi: ' + e.message); }
      };
    }
  });

  // ---------------- YAML <-> JSON ----------------
  tool({
    id: 'yaml-json', name: 'YAML ⇄ JSON', badge: 'YML', cat: 'data',
    desc: 'Chuyển qua lại giữa YAML và JSON (dùng js-yaml).',
    render: function (root) {
      root.innerHTML =
        '<div class="cols"><div class="field"><label>YAML</label><textarea id="y-y" spellcheck="false" placeholder="key: value"></textarea></div>' +
        '<div class="field"><label>JSON</label><textarea id="y-j" spellcheck="false"></textarea></div></div>' +
        '<div class="row"><button class="btn btn-primary" id="y-to-j">YAML → JSON</button><button class="btn" id="y-to-y">JSON → YAML</button></div><div class="status" id="y-st"></div>';
      var st = $('#y-st', root), y = $('#y-y', root), j = $('#y-j', root);
      $('#y-to-j', root).onclick = function () {
        try { var docs = []; window.jsyaml.loadAll(y.value, function (d) { docs.push(d); }); j.value = JSON.stringify(docs.length === 1 ? docs[0] : docs, null, 2); setStatus(st, true, 'Xong'); }
        catch (e) { setStatus(st, false, 'YAML lỗi: ' + e.message); }
      };
      $('#y-to-y', root).onclick = function () {
        try { y.value = window.jsyaml.dump(JSON.parse(j.value), { lineWidth: -1 }); setStatus(st, true, 'Xong'); }
        catch (e) { setStatus(st, false, 'JSON lỗi: ' + e.message); }
      };
    }
  });

  // ---------------- Base64 ----------------
  tool({
    id: 'base64', name: 'Base64', badge: 'b64', cat: 'sec',
    desc: 'Mã hoá / giải mã Base64 (UTF-8), hỗ trợ base64url và file.',
    render: function (root) {
      root.innerHTML =
        '<div class="field"><label for="b-in">Đầu vào</label><textarea id="b-in" spellcheck="false"></textarea></div>' +
        '<div class="row"><button class="btn btn-primary" id="b-enc">Encode</button><button class="btn" id="b-dec">Decode</button>' +
        '<label class="check"><input type="checkbox" id="b-url"> base64url</label>' +
        '<label class="btn btn-ghost" style="cursor:pointer">File → Base64<input type="file" id="b-file" hidden></label><span id="b-copy"></span></div>' +
        '<div class="status" id="b-st"></div><div class="field"><label>Kết quả</label><textarea id="b-out" readonly spellcheck="false"></textarea></div>';
      var inp = $('#b-in', root), out = $('#b-out', root), st = $('#b-st', root);
      $('#b-copy', root).appendChild(copyBtn(function () { return out.value; }));
      $('#b-enc', root).onclick = function () {
        var r = U.b64encode(inp.value);
        if ($('#b-url', root).checked) r = r.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        out.value = r; setStatus(st, true, 'Đã encode');
      };
      $('#b-dec', root).onclick = function () {
        try { out.value = U.b64decode(inp.value); setStatus(st, true, 'Đã decode'); }
        catch (e) { setStatus(st, false, 'Không phải Base64 hợp lệ hoặc dữ liệu không phải text UTF-8'); }
      };
      $('#b-file', root).onchange = function (e) {
        var f = e.target.files[0]; if (!f) return;
        var rd = new FileReader();
        rd.onload = function () { out.value = rd.result; setStatus(st, true, f.name + ' · ' + U.bytes(f.size) + ' → data URL'); };
        rd.readAsDataURL(f);
      };
    }
  });

  // ---------------- URL encode ----------------
  tool({
    id: 'url', name: 'URL Encode / Decode', badge: '%20', cat: 'net',
    desc: 'Encode / decode URL và tách query string thành bảng.',
    render: function (root) {
      root.innerHTML =
        '<div class="field"><label>Đầu vào</label><textarea id="u-in" spellcheck="false" style="min-height:110px"></textarea></div>' +
        '<div class="row"><button class="btn btn-primary" id="u-enc">Encode component</button><button class="btn" id="u-encu">Encode URL</button><button class="btn" id="u-dec">Decode</button><button class="btn" id="u-parse">Tách URL</button><span id="u-copy"></span></div>' +
        '<div class="status" id="u-st"></div><div class="out" id="u-out"></div>';
      var inp = $('#u-in', root), out = $('#u-out', root), st = $('#u-st', root);
      $('#u-copy', root).appendChild(copyBtn(function () { return out.textContent; }));
      $('#u-enc', root).onclick = function () { out.textContent = encodeURIComponent(inp.value); setStatus(st, true, ''); };
      $('#u-encu', root).onclick = function () { out.textContent = encodeURI(inp.value); setStatus(st, true, ''); };
      $('#u-dec', root).onclick = function () {
        try { out.textContent = decodeURIComponent(inp.value.replace(/\+/g, ' ')); setStatus(st, true, ''); }
        catch (e) { setStatus(st, false, 'Chuỗi có ký tự % không hợp lệ'); }
      };
      $('#u-parse', root).onclick = function () {
        try {
          var u = new URL(inp.value.trim());
          var rows = [['protocol', u.protocol], ['host', u.host], ['pathname', u.pathname], ['hash', u.hash]];
          u.searchParams.forEach(function (v, k) { rows.push(['?' + k, v]); });
          out.innerHTML = '<table class="t">' + rows.map(function (r) { return '<tr><th>' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td></tr>'; }).join('') + '</table>';
          setStatus(st, true, '');
        } catch (e) { setStatus(st, false, 'URL không hợp lệ (cần có http:// hoặc https://)'); }
      };
    }
  });

  // ---------------- JWT ----------------
  tool({
    id: 'jwt', name: 'JWT Decoder', badge: 'JWT', cat: 'sec',
    desc: 'Đọc header và payload của JWT, đổi exp/iat sang giờ. Không verify chữ ký.',
    render: function (root) {
      root.innerHTML =
        '<div class="field"><label>Token</label><textarea id="w-in" spellcheck="false" style="min-height:110px" placeholder="eyJhbGciOi..."></textarea></div>' +
        '<div class="status" id="w-st"></div><div class="cols"><div class="field"><label>Header</label><div class="out" id="w-h"></div></div><div class="field"><label>Payload</label><div class="out" id="w-p"></div></div></div>' +
        '<div class="out" id="w-t" style="margin-top:12px"></div><p class="note">Token được decode ngay trên trình duyệt. Tool này không kiểm tra chữ ký.</p>';
      var st = $('#w-st', root);
      function run() {
        var t = $('#w-in', root).value.trim();
        $('#w-h', root).textContent = ''; $('#w-p', root).textContent = ''; $('#w-t', root).textContent = '';
        if (!t) { setStatus(st, null, ''); return; }
        var parts = t.split('.');
        if (parts.length < 2) { setStatus(st, false, 'JWT phải có ít nhất 2 phần ngăn bởi dấu chấm'); return; }
        try {
          var h = JSON.parse(U.b64decode(parts[0])), p = JSON.parse(U.b64decode(parts[1]));
          $('#w-h', root).textContent = JSON.stringify(h, null, 2);
          $('#w-p', root).textContent = JSON.stringify(p, null, 2);
          var lines = [];
          ['iat', 'nbf', 'exp'].forEach(function (k) { if (typeof p[k] === 'number') lines.push(k + ': ' + new Date(p[k] * 1000).toLocaleString('vi-VN')); });
          if (typeof p.exp === 'number') lines.push(p.exp * 1000 < Date.now() ? '→ Token ĐÃ HẾT HẠN' : '→ Token còn hạn');
          $('#w-t', root).textContent = lines.join('\n') || 'Không có claim thời gian (iat/nbf/exp)';
          setStatus(st, true, 'Decode OK · alg: ' + (h.alg || '?'));
        } catch (e) { setStatus(st, false, 'Không decode được: ' + e.message); }
      }
      $('#w-in', root).addEventListener('input', U.debounce(run, 200));
    }
  });

  // ---------------- Hash ----------------
  tool({
    id: 'hash', name: 'Hash SHA', badge: '#', cat: 'sec',
    desc: 'Tính SHA-1, SHA-256, SHA-384, SHA-512 cho text hoặc file (Web Crypto).',
    render: function (root) {
      root.innerHTML =
        '<div class="field"><label>Text</label><textarea id="h-in" spellcheck="false" style="min-height:120px"></textarea></div>' +
        '<div class="row"><label class="btn btn-ghost" style="cursor:pointer">Chọn file để hash<input type="file" id="h-file" hidden></label><span class="small muted" id="h-fn"></span></div>' +
        '<div id="h-out" style="margin-top:14px"></div>';
      var algs = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'];
      function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
      function show(data) {
        Promise.all(algs.map(function (a) { return crypto.subtle.digest(a, data); })).then(function (rs) {
          var box = $('#h-out', root); box.innerHTML = '';
          rs.forEach(function (r, i) {
            var h = hex(r);
            var row = document.createElement('div'); row.className = 'field'; row.style.marginBottom = '10px';
            row.innerHTML = '<label>' + algs[i] + '</label><div class="row" style="flex-wrap:nowrap"><div class="out" style="flex:1">' + h + '</div></div>';
            $('.row', row).appendChild(copyBtn(function () { return h; }));
            box.appendChild(row);
          });
        });
      }
      if (!window.crypto || !crypto.subtle) { $('#h-out', root).innerHTML = '<p class="err">Trình duyệt không hỗ trợ Web Crypto (cần HTTPS).</p>'; return; }
      $('#h-in', root).addEventListener('input', U.debounce(function (e) { $('#h-fn', root).textContent = ''; show(new TextEncoder().encode(e.target.value)); }, 150));
      $('#h-file', root).onchange = function (e) {
        var f = e.target.files[0]; if (!f) return;
        $('#h-fn', root).textContent = f.name + ' · ' + U.bytes(f.size);
        f.arrayBuffer().then(show);
      };
      show(new TextEncoder().encode(''));
    }
  });

  // ---------------- Password ----------------
  tool({
    id: 'password', name: 'Tạo mật khẩu', badge: '***', cat: 'sec',
    desc: 'Sinh mật khẩu ngẫu nhiên bằng crypto.getRandomValues, ước lượng entropy.',
    render: function (root) {
      root.innerHTML =
        '<div class="card card-pad"><div class="row" style="flex-wrap:nowrap"><div class="pw-out" id="p-out" style="flex:1"></div><span id="p-copy"></span></div>' +
        '<div class="meter" style="margin-top:14px"><span id="p-bar"></span></div><div class="small muted" id="p-ent" style="margin-top:6px"></div></div>' +
        '<div class="row" style="margin-top:16px"><label for="p-len">Độ dài</label><input type="range" id="p-len" min="8" max="64" value="20" style="width:200px;accent-color:var(--accent)"><span class="mono" id="p-lv">20</span></div>' +
        '<div class="row"><label class="check"><input type="checkbox" id="p-l" checked> a-z</label><label class="check"><input type="checkbox" id="p-u" checked> A-Z</label>' +
        '<label class="check"><input type="checkbox" id="p-d" checked> 0-9</label><label class="check"><input type="checkbox" id="p-s" checked> Ký tự đặc biệt</label>' +
        '<label class="check"><input type="checkbox" id="p-a"> Bỏ ký tự dễ nhầm (Il1O0)</label></div>' +
        '<div class="row"><button class="btn btn-primary" id="p-gen">Tạo mới</button><button class="btn" id="p-bulk">Tạo 10 cái</button></div><div class="out hidden" id="p-list" style="margin-top:12px"></div>';
      var out = $('#p-out', root);
      $('#p-copy', root).appendChild(copyBtn(function () { return out.textContent; }));
      function pool() {
        var s = '';
        if ($('#p-l', root).checked) s += 'abcdefghijklmnopqrstuvwxyz';
        if ($('#p-u', root).checked) s += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        if ($('#p-d', root).checked) s += '0123456789';
        if ($('#p-s', root).checked) s += '!@#$%^&*()-_=+[]{};:,.<>?/~';
        if ($('#p-a', root).checked) s = s.replace(/[Il1O0o]/g, '');
        return s;
      }
      function rnd(n) { // unbiased
        var lim = Math.floor(0x100000000 / n) * n, b = new Uint32Array(1);
        do { crypto.getRandomValues(b); } while (b[0] >= lim);
        return b[0] % n;
      }
      function one() {
        var p = pool(), len = +$('#p-len', root).value, s = '';
        if (!p) return '';
        for (var i = 0; i < len; i++) s += p[rnd(p.length)];
        return s;
      }
      function gen() {
        var p = pool(), len = +$('#p-len', root).value;
        $('#p-lv', root).textContent = len;
        out.textContent = one() || 'Chọn ít nhất 1 nhóm ký tự';
        var bits = p ? Math.round(len * Math.log2(p.length)) : 0;
        var pct = Math.min(100, bits / 128 * 100);
        var color = bits < 50 ? 'var(--bad)' : bits < 80 ? 'var(--warn)' : 'var(--ok)';
        $('#p-bar', root).style.cssText = 'width:' + pct + '%;background:' + color;
        $('#p-ent', root).textContent = '≈ ' + bits + ' bit entropy · ' + (bits < 50 ? 'yếu' : bits < 80 ? 'tạm được' : 'mạnh');
      }
      U.$$('input', root).forEach(function (i) { i.addEventListener('input', gen); });
      $('#p-gen', root).onclick = gen;
      $('#p-bulk', root).onclick = function () {
        var l = $('#p-list', root), a = [];
        for (var i = 0; i < 10; i++) a.push(one());
        l.textContent = a.join('\n'); l.classList.remove('hidden');
      };
      gen();
    }
  });

  // ---------------- UUID ----------------
  tool({
    id: 'uuid', name: 'UUID Generator', badge: 'ID', cat: 'misc',
    desc: 'Sinh UUID v4 ngẫu nhiên, hàng loạt, có tuỳ chọn viết hoa / bỏ gạch.',
    render: function (root) {
      root.innerHTML =
        '<div class="row"><label>Số lượng</label><input type="number" id="id-n" value="5" min="1" max="1000" style="width:100px">' +
        '<label class="check"><input type="checkbox" id="id-up"> Viết hoa</label><label class="check"><input type="checkbox" id="id-nd"> Bỏ dấu gạch</label>' +
        '<button class="btn btn-primary" id="id-go">Tạo</button><span id="id-copy"></span></div><div class="out" id="id-out" style="margin-top:12px"></div>';
      var out = $('#id-out', root);
      $('#id-copy', root).appendChild(copyBtn(function () { return out.textContent; }));
      function v4() {
        if (crypto.randomUUID) return crypto.randomUUID();
        var b = crypto.getRandomValues(new Uint8Array(16));
        b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
        var h = Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
        return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
      }
      function go() {
        var n = Math.max(1, Math.min(1000, +$('#id-n', root).value || 1)), a = [];
        for (var i = 0; i < n; i++) {
          var u = v4();
          if ($('#id-nd', root).checked) u = u.replace(/-/g, '');
          if ($('#id-up', root).checked) u = u.toUpperCase();
          a.push(u);
        }
        out.textContent = a.join('\n');
      }
      $('#id-go', root).onclick = go; go();
    }
  });

  // ---------------- QR code ----------------
  tool({
    id: 'qr', name: 'Tạo mã QR', badge: 'QR', cat: 'misc',
    desc: 'Tạo QR cho link, văn bản hoặc WiFi. Tải về PNG hoặc SVG.',
    render: function (root) {
      root.innerHTML =
        '<div class="cols"><div>' +
        '<div class="row"><label class="check"><input type="radio" name="qr-m" value="text" checked> Link / văn bản</label><label class="check"><input type="radio" name="qr-m" value="wifi"> WiFi</label></div>' +
        '<div id="qr-text" class="field" style="margin-top:12px"><label>Nội dung</label><textarea id="qr-in" style="min-height:120px;font-family:var(--font)">https://dailoc.dev</textarea></div>' +
        '<div id="qr-wifi" class="hidden" style="margin-top:12px"><div class="field"><label>SSID</label><input type="text" id="qr-ssid"></div>' +
        '<div class="field"><label>Mật khẩu</label><input type="text" id="qr-pass"></div>' +
        '<div class="field"><label>Bảo mật</label><select id="qr-enc"><option value="WPA">WPA/WPA2/WPA3</option><option value="WEP">WEP</option><option value="nopass">Không mật khẩu</option></select></div>' +
        '<label class="check" style="margin-top:8px"><input type="checkbox" id="qr-hid"> Mạng ẩn</label></div>' +
        '<div class="row"><label>Mức sửa lỗi</label><select id="qr-ec" style="width:auto"><option value="L">L 7%</option><option value="M" selected>M 15%</option><option value="Q">Q 25%</option><option value="H">H 30%</option></select>' +
        '<label>Kích thước</label><select id="qr-sz" style="width:auto"><option>6</option><option selected>8</option><option>10</option><option>14</option></select></div>' +
        '<div class="row"><button class="btn btn-primary" id="qr-png">Tải PNG</button><button class="btn" id="qr-svg">Tải SVG</button></div><div class="status" id="qr-st"></div>' +
        '</div><div class="qr-box" id="qr-box"></div></div>';
      var st = $('#qr-st', root), box = $('#qr-box', root), current = null;
      function wifiEsc(s) { return s.replace(/([\\;,:"])/g, '\\$1'); }
      function data() {
        if ($('input[name=qr-m]:checked', root).value === 'wifi') {
          var enc = $('#qr-enc', root).value;
          return 'WIFI:T:' + enc + ';S:' + wifiEsc($('#qr-ssid', root).value) + ';' + (enc !== 'nopass' ? 'P:' + wifiEsc($('#qr-pass', root).value) + ';' : '') + ($('#qr-hid', root).checked ? 'H:true;' : '') + ';';
        }
        return $('#qr-in', root).value;
      }
      function draw() {
        var mode = $('input[name=qr-m]:checked', root).value;
        $('#qr-text', root).classList.toggle('hidden', mode !== 'text');
        $('#qr-wifi', root).classList.toggle('hidden', mode !== 'wifi');
        var d = data();
        if (!d) { box.innerHTML = '<span class="muted">Nhập nội dung</span>'; current = null; return; }
        try {
          window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs['UTF-8'];
          var q = window.qrcode(0, $('#qr-ec', root).value);
          q.addData(d, 'Byte'); q.make();
          current = q;
          box.innerHTML = q.createSvgTag({ cellSize: +$('#qr-sz', root).value, margin: 4, scalable: false });
          setStatus(st, null, 'Kích thước: ' + q.getModuleCount() + '×' + q.getModuleCount() + ' module');
        } catch (e) { current = null; box.innerHTML = ''; setStatus(st, false, 'Nội dung quá dài cho QR: ' + e); }
      }
      U.$$('input,textarea,select', root).forEach(function (i) { i.addEventListener('input', U.debounce(draw, 120)); });
      $('#qr-svg', root).onclick = function () {
        if (!current) return;
        U.download(new Blob([current.createSvgTag({ cellSize: +$('#qr-sz', root).value, margin: 4 })], { type: 'image/svg+xml' }), 'qr.svg');
      };
      $('#qr-png', root).onclick = function () {
        if (!current) return;
        var cell = +$('#qr-sz', root).value, n = current.getModuleCount(), m = 4, size = (n + m * 2) * cell;
        var c = document.createElement('canvas'); c.width = c.height = size;
        var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, size, size); g.fillStyle = '#000';
        for (var r = 0; r < n; r++) for (var col = 0; col < n; col++) if (current.isDark(r, col)) g.fillRect((col + m) * cell, (r + m) * cell, cell, cell);
        c.toBlob(function (b) { U.download(b, 'qr.png'); });
      };
      draw();
    }
  });

  // ---------------- Regex ----------------
  tool({
    id: 'regex', name: 'Regex Tester', badge: '.*', cat: 'data',
    desc: 'Test regex JavaScript, highlight kết quả khớp, xem group và thử replace.',
    render: function (root) {
      root.innerHTML =
        '<div class="row" style="flex-wrap:nowrap"><span class="mono muted">/</span><input type="text" id="r-p" class="mono" placeholder="\\b(\\d{1,3}\\.){3}\\d{1,3}\\b" spellcheck="false"><span class="mono muted">/</span><input type="text" id="r-f" class="mono" value="g" style="width:80px" spellcheck="false"></div>' +
        '<div class="status" id="r-st"></div>' +
        '<div class="cols"><div class="field"><label>Chuỗi test</label><textarea id="r-s" spellcheck="false">Gateway 10.11.22.1, server 10.11.22.241 port 4000</textarea></div>' +
        '<div class="field"><label>Kết quả khớp</label><div class="out" id="r-hl" style="min-height:180px"></div></div></div>' +
        '<div class="field" style="margin-top:12px"><label>Replace với (dùng $1, $2…)</label><input type="text" id="r-rep" class="mono" spellcheck="false"></div>' +
        '<div class="out" id="r-ro" style="margin-top:8px"></div><div class="field" style="margin-top:12px"><label>Chi tiết match</label><div class="out" id="r-g"></div></div>';
      var st = $('#r-st', root);
      function run() {
        var p = $('#r-p', root).value, f = $('#r-f', root).value, s = $('#r-s', root).value;
        var hl = $('#r-hl', root), g = $('#r-g', root), ro = $('#r-ro', root);
        if (!p) { hl.textContent = s; g.textContent = ''; ro.textContent = ''; setStatus(st, null, ''); return; }
        var re;
        try { re = new RegExp(p, f.indexOf('g') === -1 ? f + 'g' : f); } catch (e) { setStatus(st, false, e.message); return; }
        var html = '', last = 0, n = 0, details = [], m;
        while ((m = re.exec(s)) !== null && n < 5000) {
          if (m[0] === '') { re.lastIndex++; if (re.lastIndex > s.length) break; continue; }
          html += esc(s.slice(last, m.index)) + '<mark class="hl">' + esc(m[0]) + '</mark>';
          last = m.index + m[0].length; n++;
          if (details.length < 100) details.push('#' + n + ' @' + m.index + ': ' + JSON.stringify(m[0]) + (m.length > 1 ? '  groups: ' + JSON.stringify(m.slice(1)) : '') + (m.groups ? '  named: ' + JSON.stringify(m.groups) : ''));
          if (f.indexOf('g') === -1) break;
        }
        html += esc(s.slice(last));
        hl.innerHTML = html;
        g.textContent = details.join('\n') || 'Không có kết quả';
        try { ro.textContent = s.replace(new RegExp(p, f), $('#r-rep', root).value); } catch (e) { ro.textContent = ''; }
        setStatus(st, n ? true : null, n + ' kết quả');
      }
      U.$$('input,textarea', root).forEach(function (i) { i.addEventListener('input', U.debounce(run, 120)); });
      run();
    }
  });

  // ---------------- Diff ----------------
  tool({
    id: 'diff', name: 'So sánh văn bản', badge: '±', cat: 'data',
    desc: 'So sánh 2 đoạn text / config theo từng dòng. Tiện để so running-config.',
    render: function (root) {
      root.innerHTML =
        '<div class="cols"><div class="field"><label>Bản gốc</label><textarea id="d-a" spellcheck="false"></textarea></div>' +
        '<div class="field"><label>Bản mới</label><textarea id="d-b" spellcheck="false"></textarea></div></div>' +
        '<div class="row"><button class="btn btn-primary" id="d-go">So sánh</button><label class="check"><input type="checkbox" id="d-ws"> Bỏ qua khoảng trắng đầu/cuối</label><label class="check"><input type="checkbox" id="d-only"> Chỉ hiện dòng khác</label></div>' +
        '<div class="status" id="d-st"></div><div class="diff-out" id="d-out"></div>';
      var st = $('#d-st', root);
      function diff(a, b, norm) {
        var n = a.length, m = b.length;
        if (n * m > 25e6) return null;
        var A = a.map(norm), B = b.map(norm);
        var dp = new Array(n + 1);
        for (var i = 0; i <= n; i++) dp[i] = new Uint32Array(m + 1);
        for (i = n - 1; i >= 0; i--) for (var j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
        var out = []; i = 0; j = 0;
        while (i < n && j < m) {
          if (A[i] === B[j]) { out.push([' ', a[i], i + 1, j + 1]); i++; j++; }
          else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push(['-', a[i], i + 1, null]); i++; }
          else { out.push(['+', b[j], null, j + 1]); j++; }
        }
        while (i < n) { out.push(['-', a[i], i + 1, null]); i++; }
        while (j < m) { out.push(['+', b[j], null, j + 1]); j++; }
        return out;
      }
      $('#d-go', root).onclick = function () {
        var ws = $('#d-ws', root).checked, only = $('#d-only', root).checked;
        var r = diff($('#d-a', root).value.split('\n'), $('#d-b', root).value.split('\n'), ws ? function (s) { return s.trim(); } : function (s) { return s; });
        if (!r) { setStatus(st, false, 'Văn bản quá lớn để so sánh trên trình duyệt'); return; }
        var add = 0, del = 0;
        $('#d-out', root).innerHTML = r.filter(function (x) { if (x[0] === '+') add++; if (x[0] === '-') del++; return !only || x[0] !== ' '; }).map(function (x) {
          var cls = x[0] === '+' ? 'add' : x[0] === '-' ? 'del' : '';
          return '<div class="' + cls + '"><span class="ln">' + (x[2] || '') + '</span><span class="ln">' + (x[3] || '') + '</span>' + x[0] + ' ' + esc(x[1]) + '</div>';
        }).join('');
        setStatus(st, add || del ? null : true, add || del ? '+' + add + ' dòng, −' + del + ' dòng' : 'Hai bản giống nhau');
      };
    }
  });

  // ---------------- Image compressor ----------------
  tool({
    id: 'image', name: 'Nén ảnh', badge: 'IMG', cat: 'misc',
    desc: 'Nén và resize ảnh JPEG / PNG / WebP ngay trên trình duyệt, không upload.',
    render: function (root) {
      root.innerHTML =
        '<div class="drop" id="i-drop">Kéo thả ảnh vào đây hoặc bấm để chọn (nhiều ảnh được)<input type="file" id="i-file" accept="image/*" multiple hidden></div>' +
        '<div class="row" style="margin-top:14px"><label>Định dạng</label><select id="i-fmt" style="width:auto"><option value="image/webp">WebP</option><option value="image/jpeg">JPEG</option><option value="image/png">PNG</option></select>' +
        '<label>Chất lượng</label><input type="range" id="i-q" min="0.3" max="0.95" step="0.05" value="0.75" style="width:140px;accent-color:var(--accent)"><span class="mono" id="i-qv">0.75</span>' +
        '<label>Cạnh dài tối đa</label><input type="number" id="i-max" value="1920" style="width:100px"> px</div>' +
        '<div class="img-results" id="i-res"></div>';
      var drop = $('#i-drop', root), fileIn = $('#i-file', root), files = [];
      drop.onclick = function () { fileIn.click(); };
      drop.ondragover = function (e) { e.preventDefault(); drop.classList.add('over'); };
      drop.ondragleave = function () { drop.classList.remove('over'); };
      drop.ondrop = function (e) { e.preventDefault(); drop.classList.remove('over'); files = Array.prototype.slice.call(e.dataTransfer.files).filter(function (f) { return /^image\//.test(f.type); }); runAll(); };
      fileIn.onchange = function () { files = Array.prototype.slice.call(fileIn.files); runAll(); };
      $('#i-q', root).oninput = function () { $('#i-qv', root).textContent = this.value; };
      U.$$('select,input[type=range],input[type=number]', root).forEach(function (i) { i.addEventListener('change', runAll); });
      function runAll() {
        var res = $('#i-res', root); res.innerHTML = '';
        files.forEach(function (f) { compress(f, res); });
      }
      function compress(f, res) {
        var item = document.createElement('div'); item.className = 'card img-item';
        item.innerHTML = '<div class="spinner"></div><div>' + esc(f.name) + '</div>';
        res.appendChild(item);
        var img = new Image(), url = URL.createObjectURL(f);
        img.onload = function () {
          var max = +$('#i-max', root).value || 0, w = img.naturalWidth, h = img.naturalHeight;
          if (max && Math.max(w, h) > max) { var k = max / Math.max(w, h); w = Math.round(w * k); h = Math.round(h * k); }
          var c = document.createElement('canvas'); c.width = w; c.height = h;
          var g = c.getContext('2d'), fmt = $('#i-fmt', root).value;
          if (fmt === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); }
          g.drawImage(img, 0, 0, w, h);
          c.toBlob(function (b) {
            URL.revokeObjectURL(url);
            if (!b) { item.innerHTML = '<div></div><div class="err">Trình duyệt không hỗ trợ xuất ' + fmt + '</div>'; return; }
            var pct = Math.round((1 - b.size / f.size) * 100), ext = fmt.split('/')[1].replace('jpeg', 'jpg');
            var name = f.name.replace(/\.[^.]+$/, '') + '-min.' + ext, burl = URL.createObjectURL(b);
            item.innerHTML = '<img alt="" src="' + burl + '"><div><div>' + esc(name) + '</div><div class="small muted">' + U.bytes(f.size) + ' → ' + U.bytes(b.size) +
              ' (' + (pct >= 0 ? '−' + pct : '+' + (-pct)) + '%) · ' + w + '×' + h + '</div></div>';
            var btn = document.createElement('button'); btn.className = 'btn btn-sm'; btn.textContent = 'Tải về';
            btn.onclick = function () { U.download(burl, name); };
            item.appendChild(btn);
          }, fmt, +$('#i-q', root).value);
        };
        img.onerror = function () { item.innerHTML = '<div></div><div class="err">Không đọc được ảnh ' + esc(f.name) + '</div>'; };
        img.src = url;
      }
    }
  });

  // ---------------- Timestamp ----------------
  tool({
    id: 'timestamp', name: 'Unix Timestamp', badge: 'T', cat: 'misc',
    desc: 'Đổi Unix timestamp (giây / mili giây) sang ngày giờ và ngược lại.',
    render: function (root) {
      root.innerHTML =
        '<div class="card card-pad"><div class="small muted">Bây giờ</div><div class="pw-out" id="t-now"></div></div>' +
        '<div class="cols" style="margin-top:16px"><div class="field"><label>Timestamp → ngày giờ</label><input type="text" id="t-ts" class="mono" placeholder="1700000000"><div class="out" id="t-o1"></div></div>' +
        '<div class="field"><label>Ngày giờ → timestamp</label><input type="datetime-local" id="t-dt" step="1" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:6px;background:var(--surface);color:var(--ink)"><div class="out" id="t-o2"></div></div></div>';
      var timer = setInterval(function () {
        var el = $('#t-now', root); if (!el) { clearInterval(timer); return; }
        el.textContent = Math.floor(Date.now() / 1000);
      }, 1000);
      $('#t-now', root).textContent = Math.floor(Date.now() / 1000);
      $('#t-ts', root).oninput = function () {
        var v = this.value.trim(), o = $('#t-o1', root);
        if (!/^-?\d+(\.\d+)?$/.test(v)) { o.textContent = v ? 'Không phải số' : ''; return; }
        var n = +v, ms = Math.abs(n) > 1e11 ? n : n * 1000, d = new Date(ms);
        o.textContent = 'Đơn vị: ' + (Math.abs(n) > 1e11 ? 'mili giây' : 'giây') + '\nGiờ máy bạn: ' + d.toLocaleString('vi-VN') + '\nUTC:        ' + d.toISOString() + '\nGiờ VN:     ' + d.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
      };
      $('#t-dt', root).oninput = function () {
        var d = new Date(this.value), o = $('#t-o2', root);
        o.textContent = isNaN(d) ? '' : 'Giây:     ' + Math.floor(d / 1000) + '\nMili giây: ' + d.getTime() + '\n(theo múi giờ trình duyệt)';
      };
    }
  });

  // ---------------- Subnet calculator ----------------
  tool({
    id: 'subnet', name: 'Subnet Calculator', badge: '/24', cat: 'net',
    desc: 'Tính network, broadcast, dải host, wildcard mask cho IPv4/CIDR.',
    render: function (root) {
      root.innerHTML =
        '<div class="row"><input type="text" id="s-in" class="mono" value="10.11.22.241/24" style="max-width:280px" spellcheck="false"><span class="small muted">VD: 192.168.1.10/26 hoặc 192.168.1.10 255.255.255.192</span></div>' +
        '<div class="status" id="s-st"></div><div class="card" style="margin-top:8px"><div class="body" style="padding:6px 18px"><table class="t" id="s-out"></table></div></div>';
      var st = $('#s-st', root);
      function ip2n(s) {
        var p = s.split('.');
        if (p.length !== 4) return null;
        var n = 0;
        for (var i = 0; i < 4; i++) { if (!/^\d{1,3}$/.test(p[i]) || +p[i] > 255) return null; n = n * 256 + (+p[i]); }
        return n;
      }
      function n2ip(n) { return [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.'); }
      function bin(n) { return ('00000000000000000000000000000000' + (n >>> 0).toString(2)).slice(-32).replace(/(.{8})(?!$)/g, '$1.'); }
      function run() {
        var v = $('#s-in', root).value.trim(), m = v.split(/[\s\/]+/), ip = ip2n(m[0] || ''), pre;
        if (ip === null) { setStatus(st, false, 'IP không hợp lệ'); $('#s-out', root).innerHTML = ''; return; }
        if (m[1] === undefined) pre = 32;
        else if (/^\d{1,2}$/.test(m[1])) pre = +m[1];
        else {
          var mk = ip2n(m[1]);
          if (mk === null) { setStatus(st, false, 'Mask không hợp lệ'); return; }
          var b = bin(mk).replace(/\./g, '');
          if (!/^1*0*$/.test(b)) { setStatus(st, false, 'Mask không liên tục'); return; }
          pre = b.indexOf('0') === -1 ? 32 : b.indexOf('0');
        }
        if (pre > 32) { setStatus(st, false, 'Prefix phải từ 0 đến 32'); return; }
        var mask = pre === 0 ? 0 : (0xFFFFFFFF << (32 - pre)) >>> 0;
        var net = (ip & mask) >>> 0, bc = (net | (~mask >>> 0)) >>> 0, total = Math.pow(2, 32 - pre);
        var first = pre >= 31 ? net : net + 1, last = pre >= 31 ? bc : bc - 1;
        var hosts = pre === 32 ? 1 : pre === 31 ? 2 : total - 2;
        var cls = ip < 0x80000000 ? 'A' : ip < 0xC0000000 ? 'B' : ip < 0xE0000000 ? 'C' : ip < 0xF0000000 ? 'D (multicast)' : 'E';
        var priv = (ip >>> 24 === 10) || (ip >>> 20 === 0xAC1) || (ip >>> 16 === 0xC0A8) ? 'Private (RFC 1918)' :
          (ip >>> 22 === 0x191) ? 'CGNAT (RFC 6598)' : (ip >>> 24 === 127) ? 'Loopback' : (ip >>> 16 === 0xA9FE) ? 'Link-local' : 'Public / khác';
        var rows = [
          ['Địa chỉ', n2ip(ip)], ['CIDR', n2ip(net) + '/' + pre], ['Subnet mask', n2ip(mask)], ['Wildcard mask', n2ip(~mask >>> 0)],
          ['Network', n2ip(net)], ['Broadcast', pre >= 31 ? '— (không có)' : n2ip(bc)], ['Host đầu', n2ip(first)], ['Host cuối', n2ip(last)],
          ['Số host dùng được', hosts.toLocaleString('vi-VN')], ['Tổng địa chỉ', total.toLocaleString('vi-VN')],
          ['Lớp / loại', cls + ' · ' + priv], ['Mask nhị phân', bin(mask)], ['IP nhị phân', bin(ip)]
        ];
        $('#s-out', root).innerHTML = rows.map(function (r) { return '<tr><th>' + r[0] + '</th><td>' + esc(r[1]) + '</td></tr>'; }).join('');
        setStatus(st, null, '');
      }
      $('#s-in', root).addEventListener('input', run);
      run();
    }
  });

  // ---------------- Meta tag analyzer ----------------
  tool({
    id: 'meta', name: 'Phân tích Meta Tag', badge: 'SEO', cat: 'net',
    desc: 'Dán mã HTML của trang để kiểm tra title, description, Open Graph, Twitter Card, heading.',
    render: function (root) {
      root.innerHTML =
        '<p class="note" style="margin:0 0 14px">Trình duyệt không cho trang web đọc HTML của domain khác (CORS), nên bạn mở trang cần kiểm tra, bấm <span class="mono">Ctrl+U</span> (View source), copy toàn bộ rồi dán vào đây.</p>' +
        '<div class="field"><label>HTML</label><textarea id="m-in" spellcheck="false" placeholder="<!DOCTYPE html>..."></textarea></div>' +
        '<div class="row"><button class="btn btn-primary" id="m-go">Phân tích</button></div><div id="m-out" style="margin-top:16px"></div>';
      $('#m-go', root).onclick = function () {
        var doc = new DOMParser().parseFromString($('#m-in', root).value, 'text/html');
        function meta(sel) { var e = doc.querySelector(sel); return e ? (e.getAttribute('content') || '').trim() : ''; }
        var title = (doc.querySelector('title') || {}).textContent || '';
        title = title.trim();
        var desc = meta('meta[name="description" i]');
        var checks = [];
        function chk(state, label, val) { checks.push({ s: state, l: label, v: val }); }
        chk(!title ? 'bad' : (title.length > 65 || title.length < 15 ? 'warn' : 'ok'), 'Title (' + title.length + ' ký tự, nên 15–65)', title || '(thiếu)');
        chk(!desc ? 'bad' : (desc.length > 160 || desc.length < 50 ? 'warn' : 'ok'), 'Meta description (' + desc.length + ' ký tự, nên 50–160)', desc || '(thiếu)');
        var h1 = doc.querySelectorAll('h1');
        chk(h1.length === 1 ? 'ok' : h1.length ? 'warn' : 'bad', 'Thẻ H1 (' + h1.length + ', nên có đúng 1)', Array.prototype.map.call(h1, function (h) { return h.textContent.trim(); }).join(' | ') || '(không có)');
        var canon = doc.querySelector('link[rel="canonical" i]');
        chk(canon ? 'ok' : 'warn', 'Canonical', canon ? canon.getAttribute('href') : '(không có)');
        var vp = meta('meta[name="viewport" i]');
        chk(vp ? 'ok' : 'bad', 'Viewport (mobile)', vp || '(không có)');
        var lang = doc.documentElement.getAttribute('lang');
        chk(lang ? 'ok' : 'warn', 'Thuộc tính lang', lang || '(không có)');
        var robots = meta('meta[name="robots" i]');
        chk(/noindex/i.test(robots) ? 'warn' : 'ok', 'Meta robots', robots || '(không có — mặc định index)');
        var imgs = doc.querySelectorAll('img'), noAlt = Array.prototype.filter.call(imgs, function (i) { return !i.hasAttribute('alt'); }).length;
        chk(noAlt ? 'warn' : 'ok', 'Ảnh thiếu alt', noAlt + ' / ' + imgs.length);
        var og = ['og:title', 'og:description', 'og:image', 'og:url', 'og:type'].map(function (k) { return [k, meta('meta[property="' + k + '"]')]; });
        var tw = ['twitter:card', 'twitter:title', 'twitter:description', 'twitter:image'].map(function (k) { return [k, meta('meta[name="' + k + '"]') || meta('meta[property="' + k + '"]')]; });
        var hs = [];
        U.$$('h1,h2,h3', doc.body || doc).slice(0, 40).forEach(function (h) { hs.push(h.tagName + '  ' + h.textContent.trim().slice(0, 100)); });
        var mark = { ok: '✓', warn: '!', bad: '×' };
        var ogImg = meta('meta[property="og:image"]');
        $('#m-out', root).innerHTML =
          '<div class="card"><h3 style="padding:14px 18px;margin:0;border-bottom:1px solid var(--line)">Kiểm tra cơ bản</h3><div class="body" style="padding:6px 18px"><ul class="checks">' +
          checks.map(function (c) { return '<li><span class="dot ' + c.s + '">' + mark[c.s] + '</span><div><div>' + esc(c.l) + '</div><div class="small muted mono" style="word-break:break-all">' + esc(c.v) + '</div></div></li>'; }).join('') +
          '</ul></div></div><div class="panels"><div class="card panel"><h3>Open Graph</h3><div class="body"><table class="t">' +
          og.map(function (r) { return '<tr><th>' + r[0] + '</th><td>' + (r[1] ? esc(r[1]) : '<span class="muted">—</span>') + '</td></tr>'; }).join('') +
          '</table>' + (ogImg && /^https?:/.test(ogImg) ? '<img alt="og:image" src="' + esc(ogImg) + '" style="max-width:100%;margin-top:10px;border-radius:6px" referrerpolicy="no-referrer">' : '') +
          '</div></div><div class="card panel"><h3>Twitter Card</h3><div class="body"><table class="t">' +
          tw.map(function (r) { return '<tr><th>' + r[0] + '</th><td>' + (r[1] ? esc(r[1]) : '<span class="muted">—</span>') + '</td></tr>'; }).join('') +
          '</table></div></div><div class="card panel full"><h3>Cấu trúc heading</h3><div class="body"><div class="out">' + esc(hs.join('\n') || '(không có heading)') + '</div></div></div></div>';
      };
    }
  });

  // ---------------- DNS lookup (single record) ----------------
  tool({
    id: 'dns', name: 'DNS Lookup', badge: 'DNS', cat: 'net',
    desc: 'Truy vấn một loại bản ghi DNS qua DNS-over-HTTPS (Cloudflare, dự phòng Google).',
    render: function (root) {
      root.innerHTML =
        '<form class="row" id="dn-f"><input type="text" id="dn-n" class="mono" placeholder="example.com" style="max-width:320px" spellcheck="false" autocapitalize="off">' +
        '<select id="dn-t" style="width:auto">' + ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT', 'SOA', 'CAA', 'SRV', 'PTR'].map(function (t) { return '<option>' + t + '</option>'; }).join('') + '</select>' +
        '<button class="btn btn-primary">Tra</button></form><div class="status" id="dn-st"></div><div class="out" id="dn-o"></div>' +
        '<p class="note">PTR: nhập IP (VD 8.8.8.8), tool tự đổi sang dạng in-addr.arpa.</p>';
      var st = $('#dn-st', root);
      $('#dn-f', root).onsubmit = function (e) {
        e.preventDefault();
        var n = $('#dn-n', root).value.trim(), t = $('#dn-t', root).value;
        if (!n) return;
        if (t === 'PTR' && /^\d+\.\d+\.\d+\.\d+$/.test(n)) n = n.split('.').reverse().join('.') + '.in-addr.arpa';
        setStatus(st, null, 'Đang truy vấn…');
        var code = { A: 1, AAAA: 28, CNAME: 5, MX: 15, NS: 2, TXT: 16, SOA: 6, CAA: 257, SRV: 33, PTR: 12 }[t];
        var q = 'name=' + encodeURIComponent(n) + '&type=' + t;
        U.fetchJSON('https://cloudflare-dns.com/dns-query?' + q, { headers: { accept: 'application/dns-json' } }, 8000)
          .catch(function () { return U.fetchJSON('https://dns.google/resolve?' + q, {}, 8000); })
          .then(function (j) {
            var rc = ['NOERROR', 'FORMERR', 'SERVFAIL', 'NXDOMAIN', 'NOTIMP', 'REFUSED'][j.Status] || j.Status;
            var ans = (j.Answer || []).map(function (a) { return (a.type === code ? '' : '[type ' + a.type + '] ') + a.name + '  TTL ' + a.TTL + '  ' + a.data; });
            $('#dn-o', root).textContent = ans.join('\n') || '(không có bản ghi ' + t + ')';
            setStatus(st, j.Status === 0, 'Status: ' + rc + (j.AD ? ' · DNSSEC validated' : ''));
          }, function (e) { setStatus(st, false, 'Không truy vấn được DoH: ' + e.message); });
      };
    }
  });

  window.Tools = { list: TOOLS, cats: CATS, get: function (id) { return TOOLS.filter(function (t) { return t.id === id; })[0]; } };
})();
