# Volta — Server Performance Runbook

Ordered, reversible steps to fix the Core Web Vitals failures on volta-eg.com.
Each step is independent. **Do them one at a time and verify before moving on.**

**Server facts (confirmed):** Apache on RHEL-family VPS · DocumentRoot
`/var/www/volta-app/dist` · `AllowOverride All` is set · `mod_brotli`,
`mod_deflate`, `mod_headers`, `mod_setenvif`, `mod_rewrite` all loaded ·
API DocumentRoot `/var/www/volta-back/public`.

---

## Ground rules

1. **One step at a time.** Verify each before starting the next.
2. **`apachectl configtest` does NOT check `.htaccess`.** A syntax error there
   returns 500 on every request with no warning. Always run the verify commands
   within seconds of writing the file.
3. **Every step has a one-command rollback.** Listed inline and collected at the end.
4. **`.htaccess` needs no Apache reload.** It is read per request, so both the
   change and the rollback are instant.

---

## Step 1 — Enable compression ⭐ biggest win, no code change

Right now every visitor downloads **926 KB of JavaScript and 102 KB of CSS
uncompressed** — there is no `Content-Encoding` header on the site at all.
This step alone removes roughly 750 KB from every first visit.

It writes directly into the live `dist/`. No rebuild, no code deploy.

### 1a. Back up

```bash
cp -a /var/www/volta-app/dist /root/dist-backup-$(date +%F)
```

### 1b. Write the file

Copy this whole block into the terminal at once:

```bash
cat > /var/www/volta-app/dist/.htaccess <<'HTACCESS'
# Compression -----------------------------------------------------------
# Brotli first; mod_deflate passes through untouched when Content-Encoding
# is already set, so the two do not stack. The explicit MIME allowlist keeps
# already-compressed formats (images, woff2) from being re-compressed.

<IfModule mod_brotli.c>
    AddOutputFilterByType BROTLI_COMPRESS text/html text/plain text/css text/xml
    AddOutputFilterByType BROTLI_COMPRESS application/javascript application/json
    AddOutputFilterByType BROTLI_COMPRESS application/xml image/svg+xml
    AddOutputFilterByType BROTLI_COMPRESS application/manifest+json
    # Do NOT add BrotliCompressionQuality here — mod_brotli tuning directives
    # are server-config/vhost context only and 500 the entire site from
    # .htaccess. Default quality 5 is within a couple of percent of 6.
</IfModule>

<IfModule mod_deflate.c>
    AddOutputFilterByType DEFLATE text/html text/plain text/css text/xml
    AddOutputFilterByType DEFLATE application/javascript application/json
    AddOutputFilterByType DEFLATE application/xml image/svg+xml
    AddOutputFilterByType DEFLATE application/manifest+json
</IfModule>

# Caching ---------------------------------------------------------------
# mod_expires is deliberately unused; it would emit a competing max-age.

<IfModule mod_setenvif.c>
    SetEnvIf Request_URI "^/assets/" VITE_HASHED_ASSET
</IfModule>

<IfModule mod_headers.c>
    Header set Cache-Control "public, max-age=31536000, immutable" env=VITE_HASHED_ASSET

    <FilesMatch "\.(png|jpe?g|gif|svg|ico|webp|avif)$">
        Header set Cache-Control "public, max-age=604800" env=!VITE_HASHED_ASSET
    </FilesMatch>

    <FilesMatch "\.html$">
        Header set Cache-Control "no-cache, must-revalidate"
    </FilesMatch>
</IfModule>
HTACCESS

chown apache:apache /var/www/volta-app/dist/.htaccess
chmod 644 /var/www/volta-app/dist/.htaccess
```

> **Why there is no `RewriteEngine` line here — do not add one.**
> Your React Router fallback lives in the vhost `<Directory>` block, and
> mod_rewrite rulesets are **not inherited** into `.htaccess`. Declaring
> `RewriteEngine On` in this file would disable that fallback and 404 every
> deep route (`/about-us`, `/product/12`).

### 1c. Verify — run all four

```bash
JS=$(grep -o '/assets/index-[^"]*\.js' /var/www/volta-app/dist/index.html)

# 1. exactly ONE content-encoding line, saying br
curl -sSI -H "Accept-Encoding: gzip, br" "https://www.volta-eg.com$JS" | grep -i content-encoding

# 2. bytes on the wire — expect ~260000, was 926632
curl -sS -o /dev/null -w "bytes=%{size_download}\n" -H "Accept-Encoding: gzip, br" "https://www.volta-eg.com$JS"

# 3. caching headers
curl -sSI "https://www.volta-eg.com$JS" | grep -i cache-control
curl -sSI https://www.volta-eg.com/    | grep -i cache-control

# 4. CRITICAL — deep routes must still work
curl -sS -o /dev/null -w "about-us=%{http_code}\n" https://www.volta-eg.com/about-us
curl -sS -o /dev/null -w "home=%{http_code}\n"     https://www.volta-eg.com/
```

**Pass criteria**

| Check | Expected |
|---|---|
| 1 | one line, `content-encoding: br` |
| 2 | roughly `250000`–`290000` |
| 3 | `immutable` on the JS, `no-cache` on `/` |
| 4 | both `200` |

If check 1 shows **two** encodings or `br, gzip`, the filters stacked — stop and report it.
If check 4 is not `200`, roll back immediately.

### 1d. Rollback

```bash
rm /var/www/volta-app/dist/.htaccess
```

---

## Step 2 — Serve WebP images

Category images are **~1 MB PNGs, 14 of them**. They are referenced by filename
in the database, so converting them in place would break every row. Instead we
generate `foo.png.webp` **siblings** and let Apache serve those only to browsers
that accept WebP. Originals stay as the fallback. **The database is never touched.**

### 2a. Back up and check space

```bash
cp /var/www/volta-back/public/.htaccess /root/laravel-htaccess-backup-$(date +%F)
df -h /var/www          # siblings add roughly 10% on top of current usage
```

### 2b. Add the rewrite

Edit `/var/www/volta-back/public/.htaccess`, insert these four lines
**immediately after the existing `RewriteEngine On`**:

```apache
    # Serve pre-generated .webp siblings to browsers that accept them.
    RewriteCond %{HTTP_ACCEPT} image/webp
    RewriteCond %{REQUEST_FILENAME} \.(jpe?g|png)$ [NC]
    RewriteCond %{REQUEST_FILENAME}\.webp -f
    RewriteRule ^(.+)$ $1.webp [T=image/webp,END]
```

Then append at the end of the same file:

```apache
<IfModule mod_headers.c>
    <FilesMatch "\.(jpe?g|png|webp|gif|svg|ico|avif)$">
        Header append Vary Accept
        Header set Cache-Control "public, max-age=31536000, immutable"
    </FilesMatch>
</IfModule>
```

`Vary: Accept` is required — without it a proxy could hand a WebP to a client
that cannot read it.

A full year is safe here because Laravel generates a random filename for every
upload, so a replaced image is a new URL. The one caveat: re-running the
optimizer with a different `QUALITY` rewrites a `.webp` **at the same URL**, and
already-cached clients keep the old one until it expires. If you ever need to
force that, change the quality and delete + regenerate under new names.

### 2c. Verify the API did not break — before anything else

```bash
curl -sS -o /dev/null -w "api=%{http_code}\n" https://api.volta-eg.com/api/categories
```

Must be `200`. If not, restore immediately:

```bash
cp /root/laravel-htaccess-backup-* /var/www/volta-back/public/.htaccess
```

The rewrite is inert until `.webp` files exist, so it is safe to leave in place
while you continue.

### 2d. Generate the images

```bash
dnf install -y ImageMagick libwebp-tools

# preview — writes nothing at all
sudo DRY_RUN=1 bash /var/www/volta-app/scripts/optimize-storage-images.sh

# one folder first, so you see real numbers before committing to everything
sudo nice -n 10 STORAGE_ROOT=/var/www/volta-back/storage/app/public/uploads/categories \
    bash /var/www/volta-app/scripts/optimize-storage-images.sh

# then all of it
sudo nice -n 10 bash /var/www/volta-app/scripts/optimize-storage-images.sh
```

`nice` matters — ImageMagick over hundreds of 1.5 MB PNGs will otherwise pin the
CPU while the site is serving live traffic.

**What the script does to your data:** writes new `.webp` files. It never
modifies or deletes an original. Deleting orphaned siblings is opt-in
(`PRUNE=1`) and off by default.

### 2e. Verify negotiation

```bash
IMG=/storage/uploads/categories/whLvRoWePV1OQ4f1HghSlJps5MQ9AfoqUTDwB1DL.png

# WebP-capable client — expect image/webp, ~40-80 KB
curl -sSI -H "Accept: image/webp" https://api.volta-eg.com$IMG | grep -iE "content-type|content-length|vary"

# old client — must still get the original PNG at 942 KB
curl -sSI https://api.volta-eg.com$IMG | grep -iE "content-type|content-length"
```

If the first still says `png`, the rewrite is not firing — most likely
`AllowOverride` on the api vhost.

### 2f. Rollback

```bash
cp /root/laravel-htaccess-backup-* /var/www/volta-back/public/.htaccess
find /var/www/volta-back/storage/app/public/uploads -name '*.png.webp' -delete
find /var/www/volta-back/storage/app/public/uploads -name '*.jpg.webp' -delete
```

---

## Step 3 — Deploy the frontend code changes

Lazy-loading for the category carousel, `fetchpriority` on the LCP banner.
Currently **all 14 category images (~9 MB) download on page load** while only
about 4 are visible, starving the banner that is your LCP element.

### 3a. Check what you would actually be shipping

Your `dist/` was built **April 8**. A `git pull` deploys every commit since
then, not only the performance changes.

```bash
cd /var/www/volta-app
git log -1 --oneline
git status
git log --oneline HEAD..origin/main     # read this list before pulling
```

**If that list contains work you were not planning to ship, stop.**
Deploy the performance work on its own branch instead.

### 3b. Deploy

```bash
cd /var/www/volta-app
git pull
npm run build
```

`npm run build` runs `vite build` and then `node scripts/seo/build.mjs` (step 5c).
`vite build` empties `dist/` and regenerates it — including `.htaccess`, which
now comes from `public/.htaccess` in the repo. The hand-written copy from Step 1
is replaced by an identical tracked one.

### 3c. Verify

```bash
test -f /var/www/volta-app/dist/.htaccess && echo "htaccess survived build" || echo "MISSING - re-run step 1b"
curl -sS -o /dev/null -w "home=%{http_code}\n"     https://www.volta-eg.com/
curl -sS -o /dev/null -w "about-us=%{http_code}\n" https://www.volta-eg.com/about-us
```

### 3d. Rollback

```bash
rm -rf /var/www/volta-app/dist
cp -a /root/dist-backup-$(date +%F) /var/www/volta-app/dist
```

---

## Step 4 — Automate for future uploads (only after Step 2 ran cleanly by hand)

New admin uploads arrive as unoptimized PNGs. They still work — Apache falls
back to the original — they are just slow until converted.

```bash
sudo cp /var/www/volta-app/scripts/volta-image-optimizer.cron \
        /etc/cron.d/volta-image-optimizer

# watch one cycle before walking away
tail -f /var/log/volta-image-optimizer.log
```

Runs every 10 minutes. Idempotent — it only touches images whose `.webp` is
missing or stale, so a pass over already-converted files is just a stat sweep.

Add a logrotate entry for `/var/log/volta-image-optimizer.log` eventually.

**Rollback:** `rm /etc/cron.d/volta-image-optimizer`

---

## Step 5 — Serve prerendered pages (SEO)

Without this step every URL returns the same empty `index.html`. Google renders the JavaScript
eventually, but Facebook/WhatsApp link previews, Bing and AI crawlers do not run it: they see the home page
title on every product and no text at all.

`node scripts/seo/build.mjs` (run after `vite build`) writes, from the live API:

- `dist/sitemap.xml` with every product, category, article and static page;
- `dist/_seo/<path>.html` for each of those URLs: a copy of `index.html` with that page's own title,
  description, canonical, Open Graph tags and JSON-LD, plus its text as plain HTML inside `#root`. React
  replaces that text on load, so visitors see exactly the same app as before.

Apache then serves `_seo/<path>.html` for a URL that has one, and the normal `index.html` for everything else.

**Order:** deploy the backend first (`php artisan migrate`, which adds the slug and meta columns). The
frontend works against the old API too, but product URLs only get their slug (`/product/12-voltafy-…`) once
the API returns one.

**Applied on 2026-12-08.** The two vhost files below are what the server runs now. Use this section to
check them, to rebuild a server, or to roll back.

### 5a. One address for the whole site: `https://www.volta-eg.com`

Before this step the site answered on four addresses (`http://` and `https://`, with and without `www`),
all with `200` and no redirect, so Google saw four copies of every page and visitors could stay on plain
http. The certbot redirect in the :80 vhost never ran: it had no `RewriteEngine On` at vhost level, and it
only matched `volta-eg.com` without `www`. The :443 file also held the same vhost twice.

Now every other address answers with a `301` to `https://www.volta-eg.com` plus the same path and query,
which is also the canonical address in the pages (`SITE_URL` in `src/lib/seo.js`).

The React Router fallback lives in the vhost, not in `.htaccess`, so the prerender rules go there too
(rules in `.htaccess` would switch the vhost's rules off, see Step 1).

### 5b. The vhost files

Back up first, one copy per file:

```bash
cp /etc/httpd/conf.d/volta-eg.com.conf        /root/vhost-backup-80.conf
cp /etc/httpd/conf.d/volta-eg.com-le-ssl.conf /root/vhost-backup-ssl.conf
```

`/etc/httpd/conf.d/volta-eg.com.conf`: plain http only redirects (Let's Encrypt's checks excepted):

```apache
<VirtualHost *:80>
    ServerName volta-eg.com
    ServerAlias www.volta-eg.com
    DocumentRoot /var/www/volta-app/dist

    # Every http address moves for good to the one real address: https://www.volta-eg.com
    # (except Let's Encrypt's renewal check)
    RewriteEngine On
    RewriteCond %{REQUEST_URI} !^/\.well-known/acme-challenge/
    RewriteRule ^ https://www.volta-eg.com%{REQUEST_URI} [END,NE,R=301]

    ErrorLog /var/log/httpd/volta-eg.com-error.log
    CustomLog /var/log/httpd/volta-eg-access.log combined
</VirtualHost>
```

`/etc/httpd/conf.d/volta-eg.com-le-ssl.conf`: `https://volta-eg.com` redirects, `https://www` serves the
site:

```apache
<IfModule mod_ssl.c>

# https://volta-eg.com (without www) -> https://www.volta-eg.com
<VirtualHost *:443>
    ServerName volta-eg.com

    RewriteEngine On
    RewriteRule ^ https://www.volta-eg.com%{REQUEST_URI} [END,NE,R=301]

    ErrorLog /var/log/httpd/volta-eg.com-error.log
    CustomLog /var/log/httpd/volta-eg-access.log combined

    Include /etc/letsencrypt/options-ssl-apache.conf
    SSLCertificateFile /etc/letsencrypt/live/volta-eg.com-0001/fullchain.pem
    SSLCertificateKeyFile /etc/letsencrypt/live/volta-eg.com-0001/privkey.pem
</VirtualHost>

# The site: https://www.volta-eg.com
<VirtualHost *:443>
    ServerName www.volta-eg.com
    DocumentRoot /var/www/volta-app/dist

    <Directory /var/www/volta-app/dist>
        Options -Indexes +FollowSymLinks
        AllowOverride All
        Require all granted

        RewriteEngine On
        RewriteBase /

        # Prerendered pages (scripts/seo/build.mjs, docs/SERVER-RUNBOOK.md step 5)
        RewriteRule ^_seo(/|$) - [R=404,L]

        RewriteCond %{REQUEST_FILENAME} -f
        RewriteRule ^ - [L]

        RewriteCond %{DOCUMENT_ROOT}/_seo/index.html -f
        RewriteRule ^$ /_seo/index.html [END]
        RewriteCond %{DOCUMENT_ROOT}/_seo%{REQUEST_URI}.html -f
        RewriteRule ^ /_seo%{REQUEST_URI}.html [END]

        # React Router support
        RewriteCond %{REQUEST_FILENAME} !-f
        RewriteCond %{REQUEST_FILENAME} !-d
        RewriteRule ^ index.html [L]
    </Directory>

    ErrorLog /var/log/httpd/volta-eg.com-error.log
    CustomLog /var/log/httpd/volta-eg-access.log combined

    Include /etc/letsencrypt/options-ssl-apache.conf
    SSLCertificateFile /etc/letsencrypt/live/volta-eg.com-0001/fullchain.pem
    SSLCertificateKeyFile /etc/letsencrypt/live/volta-eg.com-0001/privkey.pem
</VirtualHost>

</IfModule>
```

How the site vhost's rules work, top to bottom:

1. `/_seo/...` typed directly is a 404, so the prerendered files only exist under the page's own URL.
2. Real files (assets, images, `robots.txt`, `sitemap.xml`) are served as they are.
3. `/` and any page with a prerendered copy get that copy. `[END]` stops the rewritten request from going
   through the rules again, so rule 1 never hits it.
4. Everything else gets `index.html` (React Router).

Every prerender rule checks that its file exists, so with no `_seo/` folder (right after `vite build`, or if
the script never ran) the site behaves exactly as before. The certificate `volta-eg.com-0001` covers both
`volta-eg.com` and `www.volta-eg.com`.

```bash
apachectl configtest && systemctl reload httpd
```

### 5c. Build the pages

This is also the normal frontend deploy from now on:

```bash
cd /var/www/volta-app
git pull origin main
npm ci                      # only needed when package-lock.json changed
npm run build               # = npx vite build && node scripts/seo/build.mjs
```

Node must be 20.10+ (or 18.20+): `vite.config.js` imports JSON with `with { type: 'json' }`. The server
runs `/usr/bin/node`.

The script prints how many pages and sitemap URLs it wrote. If the API cannot be read it writes nothing
and exits non-zero, so `npm run build` fails: the app itself is already built and works, but there is no
`sitemap.xml` and no prerendered copies until the script succeeds. Fix the API and run
`node scripts/seo/build.mjs` (or wait for the cron, step 5d).

**Always run the two together** (`npm run build` does). `vite build` empties `dist/`, `_seo/` and
`sitemap.xml` included. There is no committed fallback sitemap any more: the old `public/sitemap.xml` was a
frozen list that every `vite build` put back, which is how new articles went missing until the next cron run.

### 5d. Keep it fresh

New products and articles appear on the next run. Install the hourly cron:

```bash
command -v node                                   # must match the path in the cron file
sudo cp /var/www/volta-app/scripts/volta-seo.cron /etc/cron.d/volta-seo
```

### 5e. Verify

```bash
UA="facebookexternalhit/1.1"

# 0. every other address is a 301 to https://www.volta-eg.com, keeping the path and query
curl -sI http://volta-eg.com/about-us        | grep -iE '^HTTP|^location'
curl -sI http://www.volta-eg.com/            | grep -iE '^HTTP|^location'
curl -sI "https://volta-eg.com/products?x=1" | grep -iE '^HTTP|^location'

# 1. each page has its own title (not the home page title)
curl -sS -A "$UA" https://www.volta-eg.com/products | grep -o '<title>[^<]*'
curl -sS -A "$UA" https://www.volta-eg.com/blog     | grep -o '<title>[^<]*'

# 2. a product: its title, canonical with the slug, Product JSON-LD and the text in the body
P=$(grep -o 'https://www.volta-eg.com/product/[^<]*' /var/www/volta-app/dist/sitemap.xml | head -1)
curl -sS -A "$UA" "$P" | grep -oE '<title>[^<]*|rel="canonical" href="[^"]*"|"@type":"Product"|class="seo-fallback"'

# 3. the old id-only address still answers with the same page
curl -sS "$(echo "$P" | sed -E 's#(/product/[0-9]+)-.*#\1#')" | grep -o 'rel="canonical" href="[^"]*"'

# 4. unchanged: real files, routes without a copy, and /_seo itself hidden
curl -sS -o /dev/null -w "robots=%{http_code}\n"  https://www.volta-eg.com/robots.txt
curl -sS -o /dev/null -w "cart=%{http_code}\n"    https://www.volta-eg.com/cart
curl -sS -o /dev/null -w "_seo=%{http_code}\n"    https://www.volta-eg.com/_seo/index.html
```

**Pass criteria:** 0 shows `301` and a `location` on `https://www.volta-eg.com/...`; 1 and 2 show the
page's own texts; 3 shows the same canonical as 2; 4 prints `200`, `200`, `404`. (`grep -c seo-fallback`
on a page prints `2`: one in a comment of the HTML, one the content itself.) Then paste a product URL into the
[Rich Results Test](https://search.google.com/test/rich-results) (expect *Product* and *Breadcrumbs*) and
into Facebook's [Sharing Debugger](https://developers.facebook.com/tools/debug/) (expect the product
image and name), and submit `https://www.volta-eg.com/sitemap.xml` in Google Search Console.

### 5f. Rollback

```bash
cp /root/vhost-backup-80.conf  /etc/httpd/conf.d/volta-eg.com.conf
cp /root/vhost-backup-ssl.conf /etc/httpd/conf.d/volta-eg.com-le-ssl.conf
systemctl reload httpd
rm -f /etc/cron.d/volta-seo
```

That also brings back the four addresses without redirects. To drop only the prerendered pages and keep
the redirects: `rm -rf /var/www/volta-app/dist/_seo /etc/cron.d/volta-seo` (every rule checks the file
exists, so the site goes straight back to plain `index.html`).

---

## Step 6 — HTTPS certificates renew themselves

**Applied on 2026-12-08.** Nothing was renewing the certificates: `certbot-renew.timer` was **masked**
(switched off for good), so they would have expired on 2027-01-09 and the site, API and admin would have
stopped working over https.

What was done:

- An old, broken certificate named `volta-eg.com` was deleted. It covered `mail.` and `autoconfig.` too, used
  a webroot from an earlier hosting (`/home/volta-eg/public_html`) and failed every renewal; nothing in
  `/etc` or `/usr/local` pointed at it. A backup of all certificates is in
  `/root/letsencrypt-backup-<date>.tgz`.
- The timer was unmasked and enabled; it checks twice a day and renews 30 days before expiry.
- A deploy hook reloads Apache after a renewal, so the new certificate is used straight away.

```bash
systemctl unmask certbot-renew.timer
systemctl enable --now certbot-renew.timer

mkdir -p /etc/letsencrypt/renewal-hooks/deploy
printf '#!/bin/sh\nsystemctl reload httpd\n' > /etc/letsencrypt/renewal-hooks/deploy/reload-httpd.sh
chmod +x /etc/letsencrypt/renewal-hooks/deploy/reload-httpd.sh
```

Certificates in use:

| Name | Domains | Used by |
|---|---|---|
| `volta-eg.com-0001` | volta-eg.com, www.volta-eg.com | the storefront vhosts (Step 5) |
| `api.volta-eg.com` | api.volta-eg.com | the API |
| `admin.volta-eg.com` | volta-eg.com, admin, api, www | the admin vhost (`grep -rl "live/admin.volta-eg.com" /etc/httpd` to confirm) |

**Check any time:**

```bash
systemctl list-timers | grep -i certbot     # must show certbot-renew.timer with a NEXT time
certbot certificates                         # expiry dates, no "invalid" section
certbot renew --dry-run                      # must end with "all simulated renewals succeeded"
```

**Do not mask the timer again.** If renewals ever need to stop for a while, use
`systemctl stop certbot-renew.timer` and start it again afterwards.

---

## Rollback cheat sheet

| Step | Undo |
|---|---|
| 1 | `rm /var/www/volta-app/dist/.htaccess` |
| 2 | restore `/root/laravel-htaccess-backup-*`, then `find .../uploads -name '*.png.webp' -delete` |
| 3 | `rm -rf dist && cp -a /root/dist-backup-* /var/www/volta-app/dist` |
| 4 | `rm /etc/cron.d/volta-image-optimizer` |
| 5 | restore `/root/vhost-backup-80.conf` and `-ssl.conf` and reload, `rm /etc/cron.d/volta-seo` (or only `rm -rf dist/_seo` + the cron, keeping the redirects) |
| 6 | not meant to be undone; the old certificate is in `/root/letsencrypt-backup-<date>.tgz` |

---

## Verified vs. unverified

**Verified locally:** the frontend builds clean; Vite copies `.htaccess` from
`public/` into `dist/`; both scripts pass `bash -n`; the live site currently
serves zero compression and no cache headers (measured with curl).

**Not verified — must be tested on the server:** the image encoding (no
ImageMagick available on the dev machine), the WebP rewrite, and the compression
config against your specific Apache build. That is exactly why each step is
isolated and carries its own rollback.

---

## Still outstanding after this runbook

Done in code (ships with the next `git pull` + `npm run build`):

- CLS skeletons for the header nav, category carousel and banner
- Route-level code splitting — homepage JS+CSS 1029 KB → 740 KB raw
  (302 KB → 227 KB gzip)
- `getCategories()` deduplicated into a shared store
- Banner waterfall removed; two dead product requests deleted
- Homepage API requests: 6 → 3

Still outstanding:

- **Locale files** — `ar.json` (33 KB) and `en.json` (26 KB) are both bundled into
  the entry, but a visitor only ever uses one.
- **Upload size cap** — the admin panel still accepts 1.5 MB PNGs.
- **Dead files** — `components/example.jsx` and `components/component-example.jsx`
  are unreferenced.

---

## Online payment (Paymob)

Backend `.env` (never the frontend): the `PAYMOB_*` keys from `.env.example`, plus correct `APP_URL`
(`https://api.volta-eg.com`, where Paymob sends its callback) and `FRONTEND_URL` (`https://www.volta-eg.com`, where
customers return). Test keys take no real money; live needs the live keys **and** the live integration IDs.

1. Deploy the backend with `PAYMOB_ENABLED=false`, run `php artisan migrate --force`, then `php artisan config:cache`
   if the config is cached.
2. Unpaid orders are cancelled by Laravel's scheduler, which needs this cron (as the user that runs PHP):

   ```
   * * * * * cd /var/www/volta-back && php artisan schedule:run >> /dev/null 2>&1
   ```

   Check it with `php artisan schedule:list`. Without it, unpaid orders keep their stock.
3. Deploy the frontend.
4. Set `PAYMOB_ENABLED=true`, buy something cheap with a real card, see the order become "مدفوع" in the admin, then
   refund it in Paymob's dashboard.

**Turn it off:** `PAYMOB_ENABLED=false`. Checkout goes back to cash only; payments already started are still recorded.
