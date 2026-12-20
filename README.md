# Kaveri Living Interiors: multi-customer interior design website

A premium, mobile-first interior design website for Indian businesses. It is built with plain HTML5, CSS3 and vanilla JavaScript, with no frameworks and no build step, and runs free on GitHub Pages. One codebase serves **many customers**: each customer gets their own link, business details, colours, fonts, visible pages and published edits.

"Kaveri Living Interiors" and all contact details are **dummy placeholders**.

---

## 1. What's inside

| | |
|---|---|
| Pages | **70 content pages** + 404 + admin editor (75 HTML files including demo links) |
| Menu | Home · About Us (Team, Process, Pricing, Testimonials, FAQ, Journal, Service Areas) · Home Interior (15) · Office Interior (13) · Commercial Interior (13) · Projects (6) · Gallery · Contact Us (Privacy, Terms, Cookies, Disclaimer, Refund, Sitemap) |
| Reference pages covered | About, Services, Service details, Projects, Project details, Team, Blog, Blog details, Contact |
| Photos | 98 Unsplash photographs stored locally, each in 5 versions (640/1280 px + laptop/tablet/mobile banner crops) |
| Video | Self-hosted 10-second silent showreel in 3 shapes: 16:9 laptop, 3:4 tablet, 9:16 mobile (0.6–0.8 MB each) |
| Fonts | Oswald + Poppins (the reference site's fonts), self-hosted, plus 8 more pairs for the theme editor |

### Folder structure
```
index.html                 Home page
about/ team/ process/ pricing/ testimonials/ faq/ service-areas/
home-interior-design/      Hub + 14 service pages
office-interior/           Hub + 13 service pages
commercial-interior/       Hub + 13 service pages
projects/  gallery/  blog/  contact/
privacy-policy/ terms-and-conditions/ cookie-policy/ disclaimer/ refund-and-return-policy/ sitemap/
admin/                     Visual website editor (noindex)
c/<customer>/              Short demo links, generated from tenants.xlsx
assets/css/                styles.css, responsive.css
assets/js/                 site-config.js (central config), tenant.js, navigation.js, gallery.js, main.js, protect.js
assets/images/  assets/media/  assets/fonts/  assets/patterns/
data/tenants.js            Customer data (generated from tenants.xlsx)
data/overrides/<slug>.json Each customer's published edits (written by the admin editor)
data/services.json  data/image-manifest.json  data/pages.json
tenants.xlsx               ← You manage customers here
tools/                     Generator and helper scripts (Python), QA tests
404.html  robots.txt  sitemap.xml  .nojekyll
.github/workflows/tenants.yml   Converts tenants.xlsx automatically on GitHub
```

## 2. Put it on GitHub Pages

1. Create a repository, for example `kaveri-interiors`, and upload **the contents of this folder**, including `.nojekyll` and `.github/`.
2. Go to **Settings > Pages**, set Source to "Deploy from a branch", choose `main` and `/ (root)`, then save.
3. Your site is at `https://<username>.github.io/kaveri-interiors/`. It works in a sub-folder because every link is relative.
4. Optional but recommended: `python3 tools/set_base_url.py https://<username>.github.io/kaveri-interiors/` sets canonical URLs, the sitemap and robots.txt. Commit the changes.
5. Go to **Settings > Actions > General > Workflow permissions** and choose "Read and write", so the Excel converter can commit.

To preview locally, double-click `index.html`, or run `python3 -m http.server` in this folder and open http://localhost:8000.

## 3. Customers and demo links (multi-tenancy)

Everything about a customer lives in **`tenants.xlsx` > Customers** sheet, one row per customer.

| Column | Meaning |
|---|---|
| `slug` | Their ID and link: `…/c/<slug>/` (lowercase letters, digits, hyphens) |
| `status`, `expires` | `disabled` hides the site. A date (YYYY-MM-DD) makes the demo expire. |
| business columns | name, initials, tagline, phone, WhatsApp, email, address, city, hours, areas served, map search text, Google Maps link, Facebook, Instagram, YouTube, Pinterest, LinkedIn |
| `theme_preset`, `color_*`, `font_*` | Colours and fonts (drop-down lists in the sheet) |
| `visible_pages` | **Choose which pages appear for the demo.** A comma list from the *Pages* sheet, for example `about, home-interior-design, home-interior-design/*, projects, contact`. Home is always shown. Blank means all pages. |
| `hidden_pages`, `hidden_sections` | Hide specific pages (`blog, blog/*`) or sections (`home.pricing`) |
| `extra_images`, `extra_videos`, `extra_storage_gb` | Paid extra media allowance on top of 200 images / 30 videos / 1 GB |
| `admin_password_hash` | The customer's editor password, as a hash. Generate it in Admin > Owner tools. |

**Update flow:** edit the Excel file, commit it to GitHub, and the Action rebuilds `data/tenants.js` and the `/c/<slug>/` links in about a minute. To do it locally: `pip install openpyxl && python3 tools/excel_to_json.py`.

Sample customers: `demo` (Chennai, all pages), `noyyal-studio` (Coimbatore, 9 pages, pricing hidden, sage theme) and `vaigai-interiors` (Madurai, terracotta theme, blog hidden).

## 4. Admin editor (`/admin/`)

Sign in with the website ID and password. The demo password is `demo@123`, and the owner password is `change-me-now`. **Change both.**

- **Edit (visual, Elementor-style):** the real page loads in the editor at mobile, tablet or laptop width. Click any outlined text and type straight onto the page. Click an image or video to replace it.
- **Separate media per device:** banners and the hero have different laptop (1920×800), tablet (1200×800) and mobile (800×1000) files. The editor shows the exact size each slot needs.
- **Wrong-size uploads:** the editor explains what is wrong ("yours is 2400×1266, this slot needs 3:2") and offers **Auto-fix** (crop and resize in the browser). It also gives step-by-step advice for Squoosh, Canva and Windows Photos, plus a ready HandBrake/ffmpeg command for videos.
- **Sections:** switch any section on or off. **Undo and redo up to 3 steps, separately for every section**, and for Business, Theme and Pages.
- **Business:** contact details, address, map, social links (validated).
- **Theme:** 5 colour presets or custom colours, 10 fonts, live preview, and a readability (contrast) check.
- **Media:** usage bars for 200 images / 30 videos / 1 GB, which block uploads past the limit with a "billed extra" message.
- **Pages:** open any of the 70 pages. As owner, switch pages on or off for that customer's demo.
- **Publish:** uploads new media to `media/<slug>/` and saves `data/overrides/<slug>.json` through the GitHub API, and the live site updates in about a minute. Needs a GitHub token (see the security checklist). **Download/Import .json** gives a backup.

Drafts are saved automatically on the device until they are published.

## 5. Contact form

GitHub Pages can't send email, so the form **does not pretend to**. It checks the input and opens **WhatsApp** with the enquiry filled in. To also receive enquiries by email, set `formEndpoint` in `assets/js/site-config.js` to a free Formspree (`https://formspree.io/f/xxxx`) or Web3Forms endpoint. Call, WhatsApp, email and map buttons work straight away.

## 6. Changing the built-in text and pages

Most text can be edited in the admin editor. To change default text for **every** customer, or to add pages, edit `tools/content.py` (services, projects, FAQs, pricing), `tools/legal.json` or `tools/site.json`, then run `python3 tools/build.py`. Images are listed in `tools/image_list.py` (`python3 tools/images.py` rebuilds the variants).

## 7. Choices made where the brief conflicted

- **Images:** no personal image website was supplied, so all photos are freely licensed Unsplash images stored locally. `data/image-manifest.json` maps them to services and flags the closest matches (fire safety, pooja units, wardrobes).
- **Loading:** the detailed spec forbids lazy loading, so all images use `loading="eager"` with responsive `srcset`/`sizes`. The hero is `fetchpriority="high"` to protect mobile load speed. No IntersectionObserver is used; scroll reveals use CSS scroll-timelines.
- **Hero video vs "avoid large autoplay":** a small (0.6–0.8 MB) silent loop, a different shape per device, with a poster image shown first. It is skipped for Data Saver and reduced-motion users.
- **Integrity:** testimonials are clearly marked placeholders. Demo projects, stats and prices are labelled as demo content. There are no invented awards or ratings.
- **ZIP name:** the brief's template said "petclinic". It is named for the business instead.

## 8. Quality checks performed

- 72 HTML files scanned: 0 broken links, 0 missing images, 0 external image domains, 0 lazy images, 1 `<h1>` per page, no skipped heading levels, unique titles and descriptions, and valid JSON-LD (LocalBusiness + ProfessionalService, BreadcrumbList, and FAQPage where FAQs are shown).
- All 70 pages tested in Chrome at 390, 820 and 1366 px, and 5 key pages at all 14 widths (320–1920): **no horizontal scroll, no console errors**.
- 48 interaction and security tests passed (`tools/qa/last-run-results.txt`): mobile drawer, accordions, focus trap, scroll restore, mega-menu keyboard/Escape/click-outside, gallery filter, lightbox, form, multi-customer switching, XSS, URL tampering, CSS injection, framing, CSP and file:// opening.

To re-run: `python3 -m http.server 8080 --bind 127.0.0.1`, then `npm i puppeteer-core` and `node tools/qa/crawl.js all`, `node tools/qa/interact.js` and `python3 tools/qa/static_check.py .`.

See **SECURITY-CHECKLIST.md** for the threat list, protection limits and the go-live checklist.
