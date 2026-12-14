'use strict';

/* =========================================================
   store.js: Supabase-backed rooms.

   Without Supabase the photos travel inside the URL hash, which
   makes the link tens of thousands of characters long and forces
   the photos to be shrunk. With Supabase the photos go to storage
   and the link only carries a room code:

     https://love-strip.vercel.app/?r=8fq2k1da

   Everything here is plain fetch against the Supabase REST and
   Storage APIs, so there is still no build step and no SDK.

   The only file with credentials is config.js. If both values are
   empty, Room.enabled() is false and the app never calls any of
   this, so the hash-link flow stays the fallback.
   ========================================================= */

const ROOM_CODE_ALPHABET = 'abcdefghkmnpqrstuvwxyz23456789'; // no look-alike letters
const ROOM_CODE_LEN = 8;

function newRoomCode() {
  const bytes = new Uint8Array(ROOM_CODE_LEN);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  return out;
}

function dataUrlToBlob(dataUrl) {
  const comma = dataUrl.indexOf(',');
  const head = dataUrl.slice(0, comma);
  const body = dataUrl.slice(comma + 1);
  const mime = (/data:([^;]+)/.exec(head) || [null, 'image/jpeg'])[1];
  const bin = atob(body);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

/* "2026/12/13" <-> "2026-12-13": the URL uses slashes, Postgres a date */
function stampToDate(stamp) {
  const m = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(String(stamp || ''));
  return m ? m[1] + '-' + m[2] + '-' + m[3] : new Date().toISOString().slice(0, 10);
}

function dateToStamp(date) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date || ''));
  return m ? m[1] + '/' + m[2] + '/' + m[3] : todayStamp();
}

const Room = {
  enabled() {
    return !!(SUPABASE_URL && SUPABASE_ANON_KEY);
  },

  url() { return SUPABASE_URL.replace(/\/+$/, ''); },
  bucket() { return SUPABASE_BUCKET || 'strip-photos'; },

  headers(extra) {
    return Object.assign({
      apikey: SUPABASE_ANON_KEY,
      Authorization: 'Bearer ' + SUPABASE_ANON_KEY,
    }, extra || {});
  },

  /* Where a stored object is served from. Kept as a method so tests can
     stand in for it without touching the upload path. */
  publicUrl(path) {
    return this.url() + '/storage/v1/object/public/' + this.bucket() + '/' + path;
  },

  /* Upload one photo and return its public URL. Each upload gets its own
     object name, so a retake never fights the browser cache. */
  async upload(code, side, index, photo) {
    const ext = /^data:image\/(\w+)/.exec(photo);
    const path = code + '/' + side + '-' + index + '-' + Date.now().toString(36)
      + '.' + (ext ? ext[1].replace('jpeg', 'jpg') : 'jpg');

    const res = await fetch(this.url() + '/storage/v1/object/' + this.bucket() + '/' + path, {
      method: 'POST',
      headers: this.headers({ 'Content-Type': dataUrlToBlob(photo).type, 'x-upsert': 'true' }),
      body: dataUrlToBlob(photo),
    });
    if (!res.ok) throw new Error('UPLOAD_' + res.status);
    return this.publicUrl(path);
  },

  /* Upload every photo on one side, keeping the order of the frames.
     A position counts as already stored when the photo on screen IS the
     stored URL, so a second sync uploads nothing and a retake uploads one
     frame instead of the whole side. */
  async uploadSide(code, state, side, prev, onStep) {
    const photos = state[side + 'Photos'];
    const out = [];
    for (let i = 0; i < photos.length; i++) {
      const photo = photos[i];
      if (!photo) { out.push(null); continue; }
      if (prev[i] && prev[i] === photo) { out.push(prev[i]); continue; }
      out.push(await this.upload(code, side, i, photo));
      if (onStep) onStep(i + 1);
    }
    return out;
  },

  /* After a successful upload the frame shows the stored image instead of
     the local copy: no second upload, and the saved draft stops carrying
     base64 photos around. */
  adoptStored(state, side, urls) {
    state[side + 'Urls'] = urls;
    state[side + 'Photos'] = urls.map((u, i) => u || state[side + 'Photos'][i] || null);
  },

  async insert(row) {
    const res = await fetch(this.url() + '/rest/v1/rooms', {
      method: 'POST',
      headers: this.headers({
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      }),
      body: JSON.stringify(row),
    });
    if (!res.ok) throw new Error('INSERT_' + res.status);
    return (await res.json())[0];
  },

  async patch(code, fields) {
    const res = await fetch(this.url() + '/rest/v1/rooms?code=eq.' + encodeURIComponent(code), {
      method: 'PATCH',
      headers: this.headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(fields),
    });
    if (!res.ok) throw new Error('PATCH_' + res.status);
  },

  async select(code) {
    const res = await fetch(
      this.url() + '/rest/v1/rooms?code=eq.' + encodeURIComponent(code) + '&select=*',
      { headers: this.headers() });
    if (!res.ok) throw new Error('SELECT_' + res.status);
    const rows = await res.json();
    return rows[0] || null;
  },

  /* First time: make the room and put the host photos in storage */
  async create(state, onStep) {
    const code = newRoomCode();
    const hostPhotos = await this.uploadSide(code, state, 'host', state.hostUrls || [], onStep);
    const row = await this.insert({
      code,
      host_name: state.hostName || '',
      partner_name: state.partnerName || '',
      host_photos: hostPhotos.map((x) => x || ''),
      partner_photos: [],
      taken_on: stampToDate(state.created),
    });
    state.roomCode = row.code;
    this.adoptStored(state, 'host', hostPhotos);
    return row.code;
  },

  /* Later: only push the side that is not in storage yet */
  async sync(state, onStep) {
    if (!state.roomCode) return null;
    const hostUrls = await this.uploadSide(state.roomCode, state, 'host', state.hostUrls || [], onStep);
    const partnerUrls = await this.uploadSide(state.roomCode, state, 'partner', state.partnerUrls || [], onStep);
    this.adoptStored(state, 'host', hostUrls);
    this.adoptStored(state, 'partner', partnerUrls);
    await this.patch(state.roomCode, {
      host_name: state.hostName || '',
      partner_name: state.partnerName || '',
      host_photos: hostUrls.map((x) => x || ''),
      partner_photos: partnerUrls.map((x) => x || ''),
    });
    return state.roomCode;
  },

  /* Open a room and rebuild a state from it */
  async load(code) {
    const row = await this.select(code);
    if (!row) return null;
    const st = emptyState(row.host_name, row.partner_name);
    st.created = dateToStamp(row.taken_on);
    st.roomCode = row.code;
    const fill = (list) => {
      const out = blankPhotos();
      (list || []).forEach((url, i) => { if (i < TOTAL_PAIRS && url) out[i] = url; });
      return out;
    };
    st.hostPhotos = fill(row.host_photos);
    st.partnerPhotos = fill(row.partner_photos);
    st.hostUrls = st.hostPhotos.slice();
    st.partnerUrls = st.partnerPhotos.slice();
    return st;
  },

  /* Delete a room row from Supabase */
  async remove(code) {
    if (!this.enabled() || !code) return;
    await fetch(`${this.url()}/rest/v1/rooms?code=eq.${encodeURIComponent(code)}`, {
      method: 'DELETE',
      headers: this.headers(),
    }).catch(() => {});
  },
};
