# Security checklist and test report

This website is a **static site** (HTML, CSS and JavaScript on GitHub Pages). It has **no server and no database**. That removes whole classes of attack, such as SQL injection, server takeover and database leaks. The remaining risks are in the browser, and they are covered below.

Automated test run: **48 of 48 security and behaviour checks passed**, plus a static scan of all 72 HTML files (0 errors). The test scripts are in `tools/qa/`.

## 1. Threats and what protects against them

| # | Threat | Protection | Tested |
|---|---|---|---|
| 1 | **SQL injection / database attacks** | There is no database or server-side code. Customer data is static JSON. | N/A (nothing to attack) |
| 2 | **Cross-site scripting (XSS) through customer data** (Excel, admin edits, overrides JSON) | All text is written with `textContent`, never `innerHTML`. HTML typed into any field shows as plain text. | ✅ `<img onerror>` in business name, `<script>` in headline: shown as text, not run |
| 3 | **Injected scripts** (a browser extension, a compromised CDN, a pasted snippet) | Content-Security-Policy on every page: `script-src 'self'`, no inline scripts, no third-party scripts, `object-src 'none'`, `base-uri 'self'` | ✅ An injected inline `<script>` is blocked |
| 4 | **CSS injection** (malicious theme values) | Colours must match `#rrggbb`. Fonts must come from a fixed list. Anything else is ignored. | ✅ `red;background:url(evil)` rejected |
| 5 | **URL poisoning in links** (`javascript:` links, phishing links in social icons) | Social links must be `https://` and on the platform's own domain, such as facebook.com. Map links must be on Google. Phone and WhatsApp keep digits only. Email is format-checked. | ✅ `javascript:` rejected, off-domain Instagram hidden, phone injection stripped |
| 6 | **URL manipulation** (`?c=../../`, `?c=<script>`, unknown customer, `?edit=1`) | The customer ID must match `^[a-z0-9-]{2,40}$` and exist in the customer list. Edit mode only works inside the admin frame on the same origin. | ✅ 5 manipulated URLs fall back safely |
| 7 | **Path traversal / external media** in image settings | Media paths must match `media/…` or `assets/…` with safe characters and no `..`. External URLs are rejected. | ✅ `../../etc/passwd`, `https://evil…` and `javascript:` rejected |
| 8 | **Prototype pollution** through JSON | The merge function skips `__proto__`, `constructor` and `prototype`. | ✅ |
| 9 | **Clickjacking / framing on another site** | The site refuses to render inside a frame from another origin. GitHub Pages cannot send `X-Frame-Options` headers, so this check runs in JavaScript. | ✅ Shows "not licensed" inside a foreign frame |
| 10 | **Changing content in Chrome DevTools** | DevTools edits only change that visitor's own screen. Nothing is saved, and no other visitor sees them. The only way to change the live site is a commit to the GitHub repository. | ✅ By design |
| 11 | **Unauthorised publishing** | Publishing needs a GitHub token with write access to the repository. Without one, the editor can only save drafts on the user's own device. | ✅ Token format checked; GitHub enforces access |
| 12 | **Admin password guessing** | Passwords are stored only as SHA-256 hashes. The editor locks after 5 failed attempts per tab. See the limits below. | ✅ Wrong password rejected |
| 13 | **Form abuse / spam** | The form doesn't send anything to a server. It opens WhatsApp with the text filled in. Inputs are length-limited and validated. | ✅ Empty and invalid submissions blocked |
| 14 | **Referrer leaks / tracking** | `strict-origin-when-cross-origin` referrer policy, no analytics, and YouTube loads in privacy-enhanced mode (`youtube-nocookie.com`). | ✅ |
| 15 | **Demo links reused after a deal ends** | Set `expires` or `status = disabled` in tenants.xlsx. | ✅ Implemented |

## 2. Copy-protection deterrents (what they do and don't do)

| Measure | Effect |
|---|---|
| Domain lock (`SITE.protect.allowedHosts`) | Copies opened on any other domain, or saved to disk once `allowFile` is false, show "This copy of the website is not licensed" and the content is removed. |
| JavaScript-gated rendering | Without the licence check, nothing becomes visible. A mirrored copy without working scripts shows a blank page. |
| Right-click, drag, Ctrl+S, Ctrl+U, Ctrl+P and DevTools shortcuts blocked | Stops casual "Save image as" and "Save page as". |
| Videos: `controlslist="nodownload"`, picture-in-picture disabled | Hides the browser's download button. |
| Lightbox watermark with the business name | Screenshots of enlarged photos carry the brand. |
| `robots.txt` blocks AI crawlers (GPTBot, ClaudeBot, CCBot, Google-Extended, Bytespider, PerplexityBot and others) and copier tools (HTTrack, wget, WebCopier). `noai, noimageai` meta tags. | Well-behaved bots stop. Badly behaved bots ignore it. |
| Long text copies get a source line added | Discourages copy-and-paste of whole pages. |

**What no website can prevent.** A browser has to download every file to show it. Someone who knows how can still take screenshots, use DevTools' Network panel, or run a headless browser on the real domain. The measures above stop casual copying and make copies break. They can't make copying impossible, and no static or dynamic website can promise that. Real protection for your work comes from copyright notices, your terms, and watermarking original photography.

## 3. Known limits of a free static setup (read before selling)

1. **Admin login is a deterrent, not real security.** A static site has no server to check passwords privately, so a technical person could bypass the login screen. They still can't publish without a GitHub token. **The GitHub token is the real lock.**
2. **One repository holds all customers.** A token that can publish one customer's changes can technically change any customer's files in the same repository. For paying customers who edit their own sites, give **each customer their own repository** (copy this one and keep only their row in tenants.xlsx). Or add a small backend later, such as Supabase or a Cloudflare Worker, which can issue per-customer access.
3. **GitHub Pages storage limits.** A Pages site is limited to 1 GB in total and 100 MB per file, with a soft limit of 100 GB of bandwidth a month. "1 GB per customer" therefore only works with **one repository per customer**, or with media moved to external storage such as Cloudflare R2 (10 GB free).
4. **Security headers.** GitHub Pages can't send custom HTTP headers, so the CSP is set with a `<meta>` tag, and framing protection runs in JavaScript. Putting Cloudflare (free) in front of the site lets you add real `Content-Security-Policy`, `X-Frame-Options` and `Strict-Transport-Security` headers.

## 4. Go-live checklist

- [ ] Change the owner password: Admin > Owner tools, website ID `owner`, then paste the hash into `ownerHash` in `assets/js/site-config.js`.
- [ ] Replace the demo customer passwords (`demo@123`) in tenants.xlsx with new hashes.
- [ ] Set `allowFile: false` in `assets/js/site-config.js` after deploying.
- [ ] Add your custom domain to `allowedHosts` if you use one.
- [ ] Run `python3 tools/set_base_url.py https://<you>.github.io/<repo>/` to set canonical URLs, the sitemap and robots.txt.
- [ ] In GitHub repository settings, turn on **Enforce HTTPS** for Pages.
- [ ] Create **fine-grained** GitHub tokens: only this repository, only "Contents: Read and write", with an expiry date. Never share a classic token.
- [ ] Turn on branch protection or required reviews if staff other than you publish.
- [ ] Replace placeholder testimonials, demo project names, stats and prices with real, approved information.
- [ ] Have the legal pages reviewed for your business.
- [ ] Re-run `node tools/qa/interact.js` and `python3 tools/qa/static_check.py .` after big changes.
