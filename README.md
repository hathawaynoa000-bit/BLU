# Love Strip

A love-shaped photo strip for long-distance couples. 18 frames, 9 pairs:
you shoot the left half, your partner shoots the right half from a link.
A single heart silhouette crosses all the frames as a pose guide, so both
halves line up into one whole heart.

Static site: plain HTML, CSS, and JavaScript. No build step, no framework.

## Run locally

```sh
cd love-strip
python3 -m http.server 8613
```

Open http://localhost:8613/. The camera needs `localhost` or HTTPS.

## Deploy (Vercel + GitHub)

1. Create an empty GitHub repo, then push this folder as its content.
2. In Vercel: **Add New… → Project → Import Git Repository**, pick the repo.
3. Framework preset **Other**, root directory `./`, build command empty,
   output directory `.` — Vercel serves the files as they are.
4. Add a custom domain if you want one.

`vercel.json` already sets the security headers and long-lived cache for
`/css` and `/js` (assets are versioned with `?v=N` in `index.html`).

## Where the photos live

By default the photos travel inside the share link itself: compressed with
deflate, then base64url in the URL hash (`#d=...`). Nothing leaves the
browser, and there is no account, no upload, no database.

The cost is link length, so `js/data.js` shrinks photos in steps until the
URL fits in `LINK_BUDGET`. Mobile chat apps drop very long links, so the
photos in a link can end up soft.

For full-quality photos and a short link (`?r=code`), Supabase is the next
step: see `supabase/schema.sql`.
