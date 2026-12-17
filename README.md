# dailoc.dev

Trang tra cứu domain (DNS, RDAP/WHOIS, SSL qua CT log, IP/hosting) và bộ công cụ dev chạy trên trình duyệt.
Static hoàn toàn, chạy trên GitHub Pages, không cần build.

## Cấu trúc

- `index.html` — shell, router dạng hash (`#/`, `#/domain/<tên>`, `#/tools`, `#/tools/<id>`, `#/about`)
- `assets/js/lookup.js` — gọi DoH (Cloudflare/Google), rdap.org, crt.sh/Cert Spotter, ipwho.is
- `assets/js/tools.js` — các công cụ (JSON, YAML, Base64, JWT, hash, QR, regex, diff, subnet, ...)
- `assets/vendor/` — qrcode-generator 2.0.4 (MIT), js-yaml 5.6.0 (MIT)
- `404.html` — chuyển `/github.com` hoặc `/tools/json` về route hash tương ứng

## Chạy local

```bash
python3 -m http.server 8000
```

## Domain

File `CNAME` trỏ `dailoc.dev`. Cần bật GitHub Pages cho branch chứa code và cấu hình DNS của dailoc.dev về GitHub Pages.
