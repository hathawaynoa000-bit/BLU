'use strict';

/* =========================================================
   data.js: love strip constants, state, and link exchange.

   Photos are stored as small JPEG dataURLs, compressed
   (deflate), then embedded in the URL hash when the link is
   shared. When this moves to Supabase + Vercel later, only
   buildLink/parseLink need to change to save/load a room in
   the cloud; rendering and the camera flow stay untouched.
   ========================================================= */

const TOTAL_PAIRS = 9;      // 9 pairs of frames
const TOTAL_FRAMES = 18;    // 18 frames shaped like a heart
const PHOTO_W = 420;
const PHOTO_H = 525;        // 4:5 ratio
const LS_KEY = 'lovestrip.draft.v1';

/*
  Strip layout: 6 columns x 3 rows, 3 pairs per row.
  Each pair takes 2 frames side by side (host left, partner right).
  Pair order: left to right, top to bottom,
  so frames 1-2 always sit next to each other.
*/
const FRAME_POS = [];
for (let p = 0; p < TOTAL_PAIRS; p++) {
  const r = Math.floor(p / 3);
  const c = (p % 3) * 2;
  FRAME_POS[2 * p] = { r, c };            // left side (host)
  FRAME_POS[2 * p + 1] = { r, c: c + 1 }; // right side (partner)
}

/* Free pose frames, no love silhouette (0-based):
   the two middle frames of the middle row, the bottom left corner,
   and the bottom right corner */
const FREE_FRAMES = new Set([8, 9, 12, 17]);

/* One big love silhouette crossing the whole strip.
   Coordinate space 600 x 375, one frame = 100 x 125 (4:5 ratio),
   so each slice renders per frame without distortion. */
const HEART_VIEWBOX = '0 0 600 375';
const HEART_PATH_D = [
  'M 300 95',
  'C 272 40, 225 12, 170 12',
  'C 105 12, 58 62, 58 140',
  'C 80 235, 190 280, 300 360',
  'C 410 280, 520 235, 542 140',
  'C 542 62, 495 12, 430 12',
  'C 375 12, 328 40, 300 95',
  'Z',
].join(' ');

/* The area of one frame inside the silhouette coordinate space */
function frameRect(frame) {
  const { r, c } = FRAME_POS[frame];
  return { x: c * 100, y: r * 125, w: 100, h: 125 };
}

/* Pair i occupies frame 2i (left) and 2i+1 (right) */
function leftFrameOf(pair)  { return pair * 2; }
function rightFrameOf(pair) { return pair * 2 + 1; }
function pairOfFrame(frame) { return Math.floor(frame / 2); }
function sideOfFrame(frame) { return frame % 2 === 0 ? 'host' : 'partner'; }

function todayStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())}`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

/* "2026/12/13" -> "13 December 2026" for the strip footer */
function longDate(stamp) {
  const m = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(String(stamp || ''));
  if (!m) return String(stamp || '');
  const month = MONTHS[Number(m[2]) - 1] || '';
  return Number(m[3]) + ' ' + month + ' ' + m[1];
}

/* ---- download themes ----
   One theme = one palette + a name. The decorations (paper pins and
   the connecting thread) are drawn from the theme colours, so every
   theme stays consistent. */
const STRIP_THEMES = [
  {
    id: 'paper',
    name: 'Paper Blue',
    bg: '#E9F1F5',
    card: '#FBFAF6',
    ink: '#2E4A5C',
    inkSoft: '#52697A',
    accent: '#44718F',
    tape: 'rgba(227, 207, 168, 0.92)',
    pin: '#44718F',
    pinTip: '#FFFFFF',
    string: 'rgba(68, 113, 143, 0.38)',
    slot: '#D8E5ED',
    slotLine: '#B9CEDA',
    heartFill: 'rgba(68, 113, 143, 0.10)',
    heartStroke: 'rgba(68, 113, 143, 0.78)',
  },
  {
    id: 'cream',
    name: 'Album Cream',
    bg: '#F4EADA',
    card: '#FFFBF3',
    ink: '#4B3B2A',
    inkSoft: '#7A6550',
    accent: '#B4753F',
    tape: 'rgba(216, 196, 158, 0.95)',
    pin: '#B4753F',
    pinTip: '#FFF7EA',
    string: 'rgba(180, 117, 63, 0.38)',
    slot: '#E7DAC4',
    slotLine: '#CBB99C',
    heartFill: 'rgba(180, 117, 63, 0.10)',
    heartStroke: 'rgba(160, 104, 55, 0.8)',
  },
  {
    id: 'night',
    name: 'Night City',
    bg: '#1D2937',
    card: '#27374A',
    ink: '#F1E6D6',
    inkSoft: '#BFB4A6',
    accent: '#E0B267',
    tape: 'rgba(224, 178, 103, 0.55)',
    pin: '#E0B267',
    pinTip: '#1D2937',
    string: 'rgba(224, 178, 103, 0.42)',
    slot: '#34465C',
    slotLine: '#4C6480',
    heartFill: 'rgba(224, 178, 103, 0.10)',
    heartStroke: 'rgba(224, 178, 103, 0.8)',
  },
  {
    id: 'mono',
    name: 'Mono Film',
    bg: '#E3E1DA',
    card: '#F7F6F1',
    ink: '#232323',
    inkSoft: '#5B5B57',
    accent: '#6B6B66',
    tape: 'rgba(200, 197, 187, 0.95)',
    pin: '#5B5B57',
    pinTip: '#F7F6F1',
    string: 'rgba(70, 70, 66, 0.35)',
    slot: '#D3D1C9',
    slotLine: '#B9B7AE',
    heartFill: 'rgba(35, 35, 35, 0.08)',
    heartStroke: 'rgba(35, 35, 35, 0.7)',
  },
];

function themeById(id) {
  return STRIP_THEMES.find((t) => t.id === id) || STRIP_THEMES[0];
}

function blankPhotos() {
  return Array(TOTAL_PAIRS).fill(null);
}

function emptyState(hostName, partnerName) {
  return {
    v: 1,
    hostName: hostName || '',
    partnerName: partnerName || '',
    hostPhotos: blankPhotos(),
    partnerPhotos: blankPhotos(),
    created: todayStamp(),
  };
}

/* ---- base64url ---- */
function bytesToB64url(bytes) {
  let bin = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlToBytes(str) {
  let s = str.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/* ---- pack / unpack the payload (deflate, with an uncompressed fallback) ---- */
async function deflateToPayload(text) {
  if ('CompressionStream' in window) {
    try {
      const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'));
      const buf = await new Response(stream).arrayBuffer();
      return 'z' + bytesToB64url(new Uint8Array(buf));
    } catch (e) { /* fall through to the uncompressed route */ }
  }
  return 'r' + bytesToB64url(new TextEncoder().encode(text));
}

async function inflateFromPayload(payload) {
  if (payload[0] === 'z') {
    const stream = new Blob([b64urlToBytes(payload.slice(1))]).stream()
      .pipeThrough(new DecompressionStream('deflate-raw'));
    return await new Response(stream).text();
  }
  return new TextDecoder().decode(b64urlToBytes(payload.slice(1)));
}

/* ---- state that travels in the link: core data only, no UI position ---- */
function coreOf(state) {
  return {
    v: state.v,
    hostName: state.hostName,
    partnerName: state.partnerName,
    hostPhotos: state.hostPhotos,
    partnerPhotos: state.partnerPhotos,
    created: state.created,
  };
}

async function decodeState(payload) {
  let obj;
  try {
    obj = JSON.parse(await inflateFromPayload(payload));
  } catch (e) {
    return null;
  }
  if (!obj || obj.v !== 1 || !Array.isArray(obj.hostPhotos)) return null;
  const st = emptyState(obj.hostName, obj.partnerName);
  st.created = obj.created || todayStamp();
  st.hostPhotos = obj.hostPhotos.slice(0, TOTAL_PAIRS);
  st.partnerPhotos = Array.isArray(obj.partnerPhotos)
    ? obj.partnerPhotos.slice(0, TOTAL_PAIRS)
    : blankPhotos();
  while (st.hostPhotos.length < TOTAL_PAIRS) st.hostPhotos.push(null);
  while (st.partnerPhotos.length < TOTAL_PAIRS) st.partnerPhotos.push(null);
  return st;
}

/* ---- link ----
   Full-size photos stay big on screen, but the photos carried in the link
   have to fit in a chat message. So the link tries full size first; when
   it gets too long, the photos are shrunk in steps.
   Every step encodes to WebP where the browser supports it, which carries
   the same picture in roughly half the bytes of JPEG. */
const LINK_BUDGET = 24000;            // longest URL we still call safe
const LINK_STEPS = [
  null,                               // original photos
  { w: 320, h: 400, q: 0.62 },
  { w: 260, h: 325, q: 0.60 },
  { w: 210, h: 262, q: 0.58 },
  { w: 175, h: 219, q: 0.55 },
  { w: 150, h: 188, q: 0.52 },
  { w: 122, h: 152, q: 0.48 },        // floor: the link still works, photos get soft
];
let LINK_META = { scaled: false, length: 0, step: 0 };
function lastLinkMeta() { return LINK_META; }

/* The link base, without whatever is already in the address bar:
   a room query or a payload hash must not be nested into the next link. */
function baseUrl() {
  return location.origin + location.pathname;
}

function loadImageEl(src) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = reject;
    im.src = src;
  });
}

async function shrinkPhoto(dataUrl, w, h, q) {
  if (!dataUrl) return dataUrl;
  try {
    const im = await loadImageEl(dataUrl);
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d');
    /* keep 4:5: crop the centre first, then scale */
    const targetRatio = w / h;
    const srcRatio = im.width / im.height;
    let sx = 0, sy = 0, sw = im.width, sh = im.height;
    if (srcRatio > targetRatio) { sw = im.height * targetRatio; sx = (im.width - sw) / 2; }
    else { sh = im.width / targetRatio; sy = (im.height - sh) / 2; }
    ctx.drawImage(im, sx, sy, sw, sh, 0, 0, w, h);
    return encodeCanvas(cv, q);
  } catch (e) {
    return dataUrl;
  }
}

/* WebP carries the same picture in about half the bytes, and bytes are
   exactly what makes the link long. Fall back to JPEG where it is missing. */
let WEBP_OK = null;
function encodeCanvas(cv, q) {
  if (WEBP_OK === null) {
    const probe = cv.toDataURL('image/webp', 0.8);
    WEBP_OK = probe.startsWith('data:image/webp');
  }
  if (WEBP_OK) {
    const webp = cv.toDataURL('image/webp', q);
    if (webp.startsWith('data:image/webp')) return webp;
  }
  return cv.toDataURL('image/jpeg', q);
}

async function scaledCore(state, step) {
  const core = coreOf(state);
  if (!step) return core;
  const shrinkAll = (arr) => Promise.all(arr.map((p) => shrinkPhoto(p, step.w, step.h, step.q)));
  core.hostPhotos = await shrinkAll(core.hostPhotos);
  core.partnerPhotos = await shrinkAll(core.partnerPhotos);
  return core;
}

async function buildLinkDetailed(state) {
  let url = '';
  for (let i = 0; i < LINK_STEPS.length; i++) {
    const core = await scaledCore(state, LINK_STEPS[i]);
    url = baseUrl() + '#d=' + await deflateToPayload(JSON.stringify(core));
    if (url.length <= LINK_BUDGET) {
      LINK_META = { scaled: i > 0, length: url.length, step: i };
      return url;
    }
  }
  LINK_META = { scaled: true, length: url.length, step: LINK_STEPS.length - 1 };
  return url;
}

async function buildLink(state) {
  return buildLinkDetailed(state);
}

/* ---- draft on this device (so a refresh does not lose progress) ---- */
function saveDraft(state) {
  try {
    const core = coreOf(state);
    /* the room code belongs to this device's draft, not to the link payload */
    if (state.roomCode) core.roomCode = state.roomCode;
    localStorage.setItem(LS_KEY, JSON.stringify(core));
  } catch (e) { /* storage full / private mode: ignore */ }
}

function loadDraft() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    if (!obj || obj.v !== 1) return null;
    const st = emptyState(obj.hostName, obj.partnerName);
    st.created = obj.created || todayStamp();
    st.hostPhotos = obj.hostPhotos || blankPhotos();
    st.partnerPhotos = obj.partnerPhotos || blankPhotos();
    if (obj.roomCode) {
      st.roomCode = obj.roomCode;
      st.hostUrls = st.hostPhotos.slice();
      st.partnerUrls = st.partnerPhotos.slice();
    }
    return st;
  } catch (e) {
    return null;
  }
}

function clearDraft() {
  try { localStorage.removeItem(LS_KEY); } catch (e) { /* ignore */ }
}
