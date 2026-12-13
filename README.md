# Love Strip

A love-shaped photo strip for long-distance couples. 18 frames, 9 pairs:
you shoot the left half, your partner shoots the right half from a link.
A single heart silhouette crosses all the frames as a pose guide, so both
halves line up into one whole heart.

Static site: plain HTML, CSS, and JavaScript. No build step, no framework,
no npm install.

## Run locally

```sh
cd love-strip
python3 -m http.server 8613
```

Open http://localhost:8613/. The camera needs `localhost` or HTTPS.

## Two ways to store the photos

The app picks one automatically at runtime.

| | Photos inside the link | Photos in Supabase |
|---|---|---|
| Config | `SUPABASE_URL` / `SUPABASE_ANON_KEY` empty | both filled |
| Link | `…/#d=z7L3H…` (18k–24k characters) | `…/?r=8fq2k1da` (33 characters) |
| Photo size | shrunk in steps to fit the URL | original, 420×525 |
| Needs | nothing | a Supabase project |

Both paths stay in the code. If storage is unreachable, the app falls back to
the long link on its own and says so on the share screen.

## Deploy on Vercel

1. Push this folder to a GitHub repo.
2. Vercel: **Add New… → Project → Import Git Repository**, pick the repo.
3. Framework preset **Other**, root directory `./`, build command empty,
   output directory `.`.
4. Deploy. Every push to `main` redeploys.

`vercel.json` sets the security headers and a week-long cache for `/css`
and `/js`; assets are versioned with `?v=N` in `index.html`, so raise `N`
after changing a file.

## Setting up Supabase (short links)

1. https://supabase.com → **New project** (pick the region closest to you).
2. **SQL Editor → New query** → paste `supabase/schema.sql` → **Run**.
   That creates the `rooms` table and the `strip-photos` bucket.
3. **Project Settings → API**: copy `Project URL` and the `anon public` key.
4. Paste both into `js/config.js`:

```js
const SUPABASE_URL = 'https://abcdefghijkl.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOi…';
```

5. Commit and push. Links become `…/?r=8fq2k1da`.

The anon key is designed to be public — it ships to the browser either way.
Never put the `service_role` key here.

### How access works

A room is protected by its code alone: 8 characters from a 32-letter alphabet,
about 10^12 combinations, generated in the browser. Anyone holding the link can
open the strip, and there is no account. Do not post such a link publicly.

### Where the code lives

- `js/store.js` — room create / sync / load, uploads, REST calls
- `js/config.js` — the only file with credentials
- `supabase/schema.sql` — table, policies, storage bucket

## Files

```
index.html            screens: home, capture, share, error
css/style.css         design system (paper, ink, denim, kraft)
js/config.js          watermark + Supabase credentials
js/data.js            state, link encode/decode, shrinking, draft
js/store.js           Supabase rooms
js/camera.js          getUserMedia + capture
js/strip.js           strip render, heart slices, PNG export
js/app.js             screen flow and events
```

## Export

Downloaded PNG is 2236×1668 at 2× density, four themes
(Paper Blue, Album Cream, Night City, Mono Film), dated in the footer.
