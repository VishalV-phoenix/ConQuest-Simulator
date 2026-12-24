# ConQuest Simulator Deployment Checklist

Complete these steps once you have your production domain (replace `<SITE_URL>` with your full origin, e.g. `https://example.com`, with no trailing slash).

---

## 1. Add Canonical, `og:url`, `og:image`, and `twitter:image` Tags

### `index.html` (inside `<head>`)
```html
<link rel="canonical" href="<SITE_URL>/" />
<meta property="og:url" content="<SITE_URL>/" />
<meta property="og:image" content="<SITE_URL>/assets/hero/og.png" />
<meta name="twitter:image" content="<SITE_URL>/assets/hero/og.png" />
```

### `simulators/system-design/index.html` (inside `<head>`)
```html
<link rel="canonical" href="<SITE_URL>/simulators/system-design/" />
<meta property="og:url" content="<SITE_URL>/simulators/system-design/" />
<meta property="og:image" content="<SITE_URL>/assets/hero/og.png" />
<meta name="twitter:image" content="<SITE_URL>/assets/hero/og.png" />
```

### `simulators/ai-system-design/index.html` (inside `<head>`)
```html
<link rel="canonical" href="<SITE_URL>/simulators/ai-system-design/" />
<meta property="og:url" content="<SITE_URL>/simulators/ai-system-design/" />
<meta property="og:image" content="<SITE_URL>/assets/hero/og.png" />
<meta name="twitter:image" content="<SITE_URL>/assets/hero/og.png" />
```

### `simulators/dbms/index.html` (inside `<head>`)
```html
<link rel="canonical" href="<SITE_URL>/simulators/dbms/" />
<meta property="og:url" content="<SITE_URL>/simulators/dbms/" />
<meta property="og:image" content="<SITE_URL>/assets/hero/og.png" />
<meta name="twitter:image" content="<SITE_URL>/assets/hero/og.png" />
```

*(Note: Keep `404.html` with `<meta name="robots" content="noindex" />` and **no** canonical tag.)*

---

## 2. Create `robots.txt` at Project Root (`/robots.txt`)

```txt
User-agent: *
Allow: /

Sitemap: <SITE_URL>/sitemap.xml
```

---

## 3. Create `sitemap.xml` at Project Root (`/sitemap.xml`)

List only the real, indexable pages (do not include `404.html`):

```xml
<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc><SITE_URL>/</loc>
  </url>
  <url>
    <loc><SITE_URL>/simulators/system-design/</loc>
  </url>
  <url>
    <loc><SITE_URL>/simulators/ai-system-design/</loc>
  </url>
  <url>
    <loc><SITE_URL>/simulators/dbms/</loc>
  </url>
</urlset>
```

---

## 4. Post-Deploy Verification

- Verify `<SITE_URL>/robots.txt` and `<SITE_URL>/sitemap.xml` return HTTP `200`.
- Verify `<SITE_URL>/assets/hero/og.png` (`1200x630`) loads and test link previews on Open Graph / social card validators.
- Verify a non-existent path returns HTTP `404` serving `404.html` with `<meta name="robots" content="noindex" />` and working root-absolute navigation links.
