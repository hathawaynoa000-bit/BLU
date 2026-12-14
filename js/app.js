'use strict';

/* =========================================================
   app.js: screen flow and the photo session.
   host   : shoots 9 poses, each one sits on the left of a pair
   partner: opens the link, shoots 9 poses on the right
   ========================================================= */

const els = {
  screens: Array.from(document.querySelectorAll('.screen')),
  // home
  resumeBox: document.getElementById('resume-box'),
  btnResume: document.getElementById('btn-resume'),
  btnDiscard: document.getElementById('btn-discard'),
  form: document.getElementById('start-form'),
  inpHost: document.getElementById('inp-host'),
  inpPartner: document.getElementById('inp-partner'),
  errHost: document.getElementById('err-host'),
  brand: document.getElementById('brand-home'),
  // capture
  capRole: document.getElementById('cap-role'),
  capTitle: document.getElementById('cap-title'),
  capHint: document.getElementById('cap-hint'),
  capMap: document.getElementById('cap-map'),
  btnCapture: document.getElementById('btn-capture'),
  btnCaptureLabel: document.getElementById('btn-capture-label'),
  btnRetakeLast: document.getElementById('btn-retake-last'),
  btnStop: document.getElementById('btn-stop'),
  cam: document.getElementById('cam'),
  camGuide: document.getElementById('cam-guide'),
  countdown: document.getElementById('countdown'),
  flash: document.getElementById('flash'),
  camLoading: document.getElementById('cam-loading'),
  camError: document.getElementById('cam-error'),
  camErrorMsg: document.getElementById('cam-error-msg'),
  btnCamRetry: document.getElementById('btn-cam-retry'),
  // share
  shareTitle: document.getElementById('share-title'),
  shareSub: document.getElementById('share-sub'),
  shareStrip: document.getElementById('share-strip'),
  themePicker: document.getElementById('theme-picker'),
  shareActions: document.getElementById('share-actions'),
  shareLinkbox: document.getElementById('share-linkbox'),
  shareLink: document.getElementById('share-link'),
  btnCopy: document.getElementById('btn-copy'),
  copyFeedback: document.getElementById('copy-feedback'),
  shareNote: document.getElementById('share-note'),
  // error
  errTitle: document.getElementById('err-title'),
  errMsg: document.getElementById('err-msg'),
  errActions: document.getElementById('err-actions'),
  siteCredit: document.getElementById('site-credit'),
  sitePrivacy: document.getElementById('site-privacy'),
};

let state = null;
let session = null;   // { side, index, retake, returnPhase }
let camRun = 0;       // camera round marker, so a countdown can be cancelled
let camReady = false;
let feedbackTimer = null;

/* ---------- screen helpers ---------- */
function show(id) {
  els.screens.forEach((s) => { s.hidden = s.id !== id; });
  window.scrollTo({ top: 0, behavior: 'auto' });
  const heading = document.getElementById(id).querySelector('h1, h2');
  if (heading) heading.focus({ preventScroll: true });
}

function hasAny(arr) {
  return arr.some((x) => !!x);
}

function localSide() {
  const d = loadDraft();
  if (!d) return null;
  if (d.hostPhotos[0] && d.hostPhotos[0] === state.hostPhotos[0]) return 'host';
  if (d.partnerPhotos[0] && d.partnerPhotos[0] === state.partnerPhotos[0]) return 'partner';
  return null;
}

/* ---------- camera ---------- */
async function startCamera() {
  const run = ++camRun;
  camReady = false;
  els.camError.hidden = true;
  els.camLoading.hidden = false;
  els.cam.hidden = false;
  try {
    await Camera.start(els.cam);
    if (run !== camRun) { Camera.stop(); return; }
    els.camLoading.hidden = true;
    camReady = true;
  } catch (e) {
    if (run !== camRun) return;
    els.camLoading.hidden = true;
    els.cam.hidden = true;
    els.camErrorMsg.textContent =
      e && e.name === 'NotAllowedError'
        ? 'Camera permission was denied. Allow camera access in your browser settings, then press Try Again.'
        : 'The camera will not open. Try again, or open this page over HTTPS on your phone.';
    els.camError.hidden = false;
  }
}

function runCountdown(n) {
  return new Promise((resolve) => {
    const run = camRun;
    let k = n;
    const tick = () => {
      if (run !== camRun) return resolve(false);
      if (k === 0) {
        els.countdown.innerHTML = '';
        doFlash();
        return resolve(true);
      }
      els.countdown.innerHTML = '<span>' + k + '</span>';
      k--;
      setTimeout(tick, 800);
    };
    tick();
  });
}

function doFlash() {
  els.flash.classList.remove('on');
  void els.flash.offsetWidth; /* force the animation to restart */
  els.flash.classList.add('on');
}

/* ---------- photo session ---------- */
function startCapture(side, index, retake, returnPhase) {
  session = { side, index, retake: !!retake, returnPhase: returnPhase || null };
  show('screen-capture');
  updateCaptureUI();
  startCamera();
}

function updateCaptureUI() {
  const { side, index, retake } = session;
  const name = sideName(state, side);
  const frameNo = (side === 'host' ? leftFrameOf(index) : rightFrameOf(index)) + 1;
  const pos = FRAME_POS[frameNo - 1];

  els.capRole.textContent = retake
    ? 'retaking one photo'
    : (side === 'host' ? 'you go first, starting top left' : name + "'s turn");

  els.capTitle.textContent = retake
    ? 'Retake frame ' + frameNo
    : 'Photo ' + (index + 1) + ' of 9';

  const isFree = FREE_FRAMES.has(frameNo - 1);
  if (isFree) {
    els.camGuide.classList.add('is-off');
    els.capHint.textContent = retake
      ? 'The new photo replaces the old one in frame ' + frameNo + '. Free pose frame: the love line does not pass through here.'
      : 'Free pose frame: the love line does not pass through here, pose however you like. This photo sits ' + (side === 'host'
        ? 'on the left of its pair.'
        : 'on the right of ' + (state.hostName || 'your partner') + "'s photo.");
  } else {
    const rect = frameRect(frameNo - 1);
    els.camGuide.classList.remove('is-off');
    els.camGuide.setAttribute('viewBox', rect.x + ' ' + rect.y + ' ' + rect.w + ' ' + rect.h);
    els.capHint.textContent = retake
      ? 'The new photo replaces the old one in frame ' + frameNo + '. Keep your hands on the love line in the preview.'
      : (side === 'host'
        ? 'Your photo lands in frame ' + frameNo + ' (row ' + (pos.r + 1) + '), left side. Follow the slice of the love line in the camera preview with your hands.'
        : 'Your photo appears in frame ' + frameNo + ' (row ' + (pos.r + 1) + '), right of ' + (state.hostName || 'your partner') + "'s photo. Follow the same love line with your hands.");
  }

  els.btnCaptureLabel.textContent = retake ? 'Retake' : 'Take Photo';
  els.btnCapture.setAttribute('aria-label',
    (retake ? 'Retake' : 'Take') + ' photo for frame ' + frameNo + ', photo ' + (index + 1) + ' of 9');
  els.btnRetakeLast.disabled = retake || index === 0;

  renderMiniMap(els.capMap, state, side, index);
}

async function doCapture() {
  if (!camReady || !session) return;
  els.btnCapture.disabled = true;
  const ok = await runCountdown(3);
  if (!ok) { els.btnCapture.disabled = false; return; }
  const photo = Camera.capture(els.cam);
  els.btnCapture.disabled = false;
  if (!photo) {
    els.camErrorMsg.textContent = 'That capture failed, take it once more.';
    els.camError.hidden = false;
    return;
  }
  storePhoto(session.side, session.index, photo);
}

function storePhoto(side, index, photo) {
  state[side + 'Photos'][index] = photo;
  saveDraft(state);
  writeHash();

  if (session.retake) {
    const back = session.returnPhase || (side === 'host' ? 'host-share' : 'final');
    session = null;
    Camera.stop();
    showShare(back);
    return;
  }
  if (index < TOTAL_PAIRS - 1) {
    session.index++;
    updateCaptureUI();
  } else {
    finishSide(side);
  }
}

function finishSide(side) {
  Camera.stop();
  session = null;
  if (side === 'host') showShare('host-share');
  else showShare('final');
}

/* ---------- room vs link: where the photos actually get stored ---------- */

/* With Supabase configured, the link shrinks to a room code and the photos
   stay full size in storage. Without it, everything stays inside the URL. */
async function prepareRoom() {
  if (!Room.enabled() || !state) return false;
  if (!hasAny(state.hostPhotos)) return false;
  try {
    if (state.roomCode) await Room.sync(state);
    else await Room.create(state);
    state.roomError = false;
    saveDraft(state);
    return true;
  } catch (e) {
    state.roomError = true;
    return false;
  }
}

function roomLink(code) {
  return baseUrl() + '?r=' + code;
}

/* ---------- keep the URL carrying the latest data ---------- */
let hashWriteSeq = 0;
async function writeHash() {
  const seq = ++hashWriteSeq;
  if (state.roomCode) {
    const link = roomLink(state.roomCode);
    if (seq === hashWriteSeq) history.replaceState(null, '', '?r=' + state.roomCode);
    return link;
  }
  const link = await buildLink(state);
  if (seq === hashWriteSeq) {
    history.replaceState(null, '', '#d=' + link.split('#d=')[1]);
  }
  return link;
}

/* ---------- theme picker for the downloaded result ---------- */
let activeTheme = (function () {
  try { return localStorage.getItem('lovestrip.theme') || 'paper'; } catch (e) { return 'paper'; }
})();

function renderThemePicker() {
  els.themePicker.innerHTML = '';
  const label = document.createElement('p');
  label.className = 'theme-label';
  label.textContent = 'Result theme';
  els.themePicker.appendChild(label);

  const row = document.createElement('div');
  row.className = 'theme-row';
  STRIP_THEMES.forEach((t) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'theme-chip' + (t.id === activeTheme ? ' is-active' : '');
    b.setAttribute('aria-pressed', String(t.id === activeTheme));
    b.dataset.theme = t.id;

    const dot = document.createElement('span');
    dot.className = 'theme-dot';
    dot.style.background = 'linear-gradient(135deg, ' + t.bg + ' 0 48%, ' + t.accent + ' 48% 100%)';
    dot.setAttribute('aria-hidden', 'true');

    const name = document.createElement('span');
    name.textContent = t.name;

    b.appendChild(dot);
    b.appendChild(name);
    b.addEventListener('click', () => {
      activeTheme = t.id;
      try { localStorage.setItem('lovestrip.theme', t.id); } catch (e) { /* private mode */ }
      [...row.children].forEach((c) => {
        const on = c.dataset.theme === activeTheme;
        c.classList.toggle('is-active', on);
        c.setAttribute('aria-pressed', String(on));
      });
      applyThemePreview();
    });
    row.appendChild(b);
  });
  els.themePicker.appendChild(row);
  applyThemePreview();
}

/* The theme also tints the on-screen preview, not just the download */
function applyThemePreview() {
  const t = themeById(activeTheme);
  const s = els.shareStrip.style;
  s.background = t.bg;
  s.borderRadius = '14px';
  s.padding = '0.9rem 0.7rem';
  s.setProperty('--card', t.card);
  s.setProperty('--wash', t.slot);
  s.setProperty('--wash-line', t.slotLine);
  s.setProperty('--ink-soft', t.inkSoft);
  s.setProperty('--denim', t.accent);
  s.setProperty('--paper', t.bg);
}

function clearThemePreview() {
  els.shareStrip.removeAttribute('style');
}

/* ---------- share / preview screen ---------- */
async function showShare(mode) {
  state.phase = mode;
  els.shareActions.innerHTML = '';
  els.shareLinkbox.hidden = true;
  els.themePicker.hidden = true;
  clearThemePreview();
  els.copyFeedback.textContent = '';
  els.shareNote.textContent = '';

  const host = state.hostName || 'You';
  const partner = state.partnerName || 'your partner';
  const side = localSide();

  /* Host finished and partner finished are the two moments photos need to
     leave the browser. In room mode that is an upload; otherwise nothing. */
  const roomMode = (mode === 'host-share' || mode === 'final') ? await prepareRoom() : false;

  if (mode === 'host-share') {
    els.shareTitle.textContent = 'Your half is done, ' + host + '!';
    els.shareSub.textContent = 'The left side of every pair is filled. The empty slots on the right are waiting for ' + partner + '.';
    renderStrip(els.shareStrip, state, { retakeSide: 'host', onRetake: retakeFrom });
    els.shareNote.textContent = 'Tap one of your photos to retake it.' + (roomMode
      ? ' The link below opens your strip on ' + partner + "'s phone, and their half lands next to yours."
      : ' The link below carries your photos, so it is long: copy all of it, do not let it get cut.');
    addActionButton('Copy Link for ' + partner, 'btn-primary', copyLink);
    addShareButton();
    addActionButton('Download PNG', 'btn-ghost', downloadPNG);
    els.shareLinkbox.hidden = false;
    els.shareLink.value = await writeHash();
    noteLinkSize(roomMode);
  } else if (mode === 'partner-intro') {
    const inRoom = Room.enabled() && !!state.roomCode;
    els.shareTitle.textContent = 'Hi, ' + host + ' already shot first!';
    els.shareSub.textContent = 'Their photos wait on the left of every pair, still sealed. Yours will appear on the right, side by side frame after frame.';
    renderStrip(els.shareStrip, state, { hideSides: ['host'] });
    els.shareNote.textContent = (inRoom
      ? host + "'s photos sit in storage, sealed, and they open only after your 9 photos are done."
      : 'This session runs without a server: the photos ride inside the link you opened, sealed until your 9 photos are done.')
      + ' Then you see the result together.';
    addActionButton('Ready, My Photos Now', 'btn-primary btn-big', () => startCapture('partner', 0, false, null));
  } else { /* final */
    els.shareTitle.textContent = 'Your love strip is complete!';
    els.shareSub.textContent = host + ' and ' + partner + ' now line up across 9 pairs of frames, 18 photos forming one heart.';
    renderStrip(els.shareStrip, state, { retakeSide: side, onRetake: retakeFrom });
    els.shareNote.textContent = side
      ? 'Tap a photo of ' + (side === 'host' ? host : partner) + ' to retake it. If anything changes, share the new link.'
      : 'Send this full link back to your partner so the whole strip is saved on their side too.';
    addActionButton('Download PNG', 'btn-primary', downloadPNG);
    addActionButton('Copy Full Link', 'btn-ghost', copyLink);
    addShareButton();
    renderThemePicker();
    els.themePicker.hidden = false;
    els.shareLinkbox.hidden = false;
    els.shareLink.value = await writeHash();
    noteLinkSize(roomMode);
  }

  noteRoomMode(roomMode, mode);
  show('screen-share');
}

/* Say where the photos ended up, because it changes what the link means.
   The host screen already says it in its own sentence, so it is skipped. */
function noteRoomMode(roomMode, mode) {
  if (roomMode && mode !== 'host-share') {
    els.shareNote.textContent = (els.shareNote.textContent
      + ' The photos sit in storage, so this link stays short and the photos keep their full size.').trim();
  } else if (Room.enabled() && state.roomError) {
    els.shareNote.textContent = (els.shareNote.textContent
      + ' Storage is not reachable right now, so the photos had to be packed into the link instead.').trim();
  }
}

/* The link carries the photos, so its length is capped: say so when photos had to shrink */
function noteLinkSize(roomMode) {
  if (roomMode) return;                 // nothing was packed into the link
  const meta = lastLinkMeta();
  if (!meta.scaled) return;
  els.shareNote.textContent = (els.shareNote.textContent + ' The photos inside the link were shrunk automatically so the link still fits in a chat.')
    .trim();
}

function addActionButton(label, cls, fn, target) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn ' + cls;
  b.textContent = label;
  b.addEventListener('click', fn);
  (target || els.shareActions).appendChild(b);
  return b;
}

function addShareButton() {
  if (!navigator.share) return;
  const b = addActionButton('Share', 'btn-ghost', async () => {
    try {
      await navigator.share({
        title: 'Our Love Strip',
        text: 'Our love photo strip',
        url: els.shareLink.value || await buildLink(state),
      });
    } catch (e) { /* the user cancelled the share sheet */ }
  });
  return b;
}

function retakeFrom(side, pair) {
  startCapture(side, pair, true, state.phase);
}

/* ---------- copy & download ---------- */
async function copyLink() {
  const link = els.shareLink.value || await buildLink(state);
  let ok = false;
  try {
    await navigator.clipboard.writeText(link);
    ok = true;
  } catch (e) {
    els.shareLink.focus();
    els.shareLink.select();
    try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
  }
  els.copyFeedback.textContent = ok
    ? 'Copied! Just paste it into your partner\'s chat.'
    : 'Automatic copy failed. Copy it by hand from the box above.';
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => { els.copyFeedback.textContent = ''; }, 5000);
}

async function downloadPNG() {
  const dataUrl = await exportPNG(state, activeTheme);
  const a = document.createElement('a');
  const slug = ((state.hostName || 'me') + '-' + (state.partnerName || 'you'))
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  a.href = dataUrl;
  a.download = 'lovestrip-' + slug + '-' + state.created.replace(/\//g, '') + '-' + activeTheme + '.png';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/* ---------- error screen ---------- */
function showError(kind) {
  els.errActions.innerHTML = '';
  if (kind === 'missing') {
    els.errMsg.textContent = 'That strip does not exist. The link may have a typo, or the strip was removed.';
    addActionButton('Start Over', 'btn-primary', goHomeFresh, els.errActions);
  } else if (kind === 'link') {
    els.errMsg.textContent = 'This link cannot be read. It may have been cut while sending, or its format has changed.';
    addActionButton('Start Over', 'btn-primary', goHomeFresh, els.errActions);
  } else {
    els.errMsg.textContent = 'Something unexpected went wrong.';
    addActionButton('Back to Start', 'btn-primary', goHomeFresh, els.errActions);
  }
  show('screen-error');
}

function goHomeFresh() {
  history.replaceState(null, '', location.pathname);
  state = null;
  session = null;
  show('screen-home');
}

/* ---------- init ---------- */
function goHome() {
  history.replaceState(null, '', location.pathname);
  if (state && (hasAny(state.hostPhotos) || hasAny(state.partnerPhotos))) saveDraft(state);
  session = null;
  Camera.stop();
  camRun++;
  show('screen-home');
}

function tryResume() {
  const hp = state.hostPhotos.findIndex((x) => !x);
  if (hp !== -1) { startCapture('host', hp, false, null); return; }
  showShare('host-share');
}

function onSubmit(ev) {
  ev.preventDefault();
  const host = els.inpHost.value.trim();
  const partner = els.inpPartner.value.trim();
  if (!host) {
    els.errHost.hidden = false;
    els.errHost.textContent = 'Fill in your name first.';
    els.inpHost.focus();
    return;
  }
  els.errHost.hidden = true;
  state = emptyState(host, partner);
  saveDraft(state);
  startCapture('host', 0, false, null);
}

function onStop() {
  if (!confirm('Stop the photo session? Photos you already took are kept.')) return;
  camRun++;
  els.countdown.innerHTML = '';
  Camera.stop();
  els.btnCapture.disabled = false;
  const { side } = session || {};
  session = null;
  if (side === 'host' && hasAny(state.hostPhotos)) showShare('host-share');
  else if (side === 'partner' && hasAny(state.partnerPhotos)) showShare('partner-intro');
  else show('screen-home');
}

function init() {
  if (typeof SITE_CREDIT === 'string') els.siteCredit.textContent = SITE_CREDIT;
  /* The footer has to tell the truth about where photos go, and that
     depends on whether storage is configured. */
  els.sitePrivacy.textContent = Room.enabled()
    ? 'Love Strip does not store any data permanently; your session is cleared when you refresh or discard.'
    : 'Love Strip runs without a server: your photos live inside the link you share, they are not sent anywhere else.';
  els.brand.addEventListener('click', (ev) => { ev.preventDefault(); goHome(); });
  els.form.addEventListener('submit', onSubmit);
  els.inpHost.addEventListener('input', () => { els.errHost.hidden = true; });
  els.btnResume.addEventListener('click', tryResume);
  els.btnDiscard.addEventListener('click', () => {
    if (!confirm('Discard the previous session?')) return;
    const draft = state || (typeof loadDraft === 'function' ? loadDraft() : null);
    if (draft && draft.roomCode) Room.remove(draft.roomCode);
    clearDraft();
    state = null;
    els.resumeBox.hidden = true;
  });
  els.btnCapture.addEventListener('click', doCapture);
  els.btnRetakeLast.addEventListener('click', () => {
    if (session && session.index > 0 && !session.retake) {
      session.index--;
      updateCaptureUI();
    }
  });
  els.btnStop.addEventListener('click', onStop);
  els.btnCamRetry.addEventListener('click', startCamera);
  els.btnCopy.addEventListener('click', copyLink);
  els.camGuide.querySelector('path').setAttribute('d', HEART_PATH_D);

  /* Opened through a room link? */
  const roomCode = (location.search.match(/[?&]r=([A-Za-z0-9]+)/) || [])[1];
  if (roomCode) {
    if (!Room.enabled()) { showError('missing'); return; }
    Room.load(roomCode)
      .then((st) => {
        if (!st) return showError('missing');
        state = st;
        if (hasAny(state.partnerPhotos)) showShare('final');
        else if (localSide() === 'host') showShare('host-share');
        else showShare('partner-intro');
      })
      .catch(() => showError('missing'));
    return;
  }

  /* Opened through a link? */
  const payload = location.hash.match(/[#&]d=(.+)/);
  if (payload) {
    decodeState(payload[1])
      .then((st) => {
        if (!st) return showError('link');
        state = st;
        const complete = hasAny(state.partnerPhotos);
        if (complete) {
          showShare('final');
        } else if (localSide() === 'host') {
          showShare('host-share');
        } else {
          showShare('partner-intro');
        }
      })
      .catch(() => showError('link'));
    return;
  }

  /* An unfinished draft on this device? */
  const draft = loadDraft();
  if (draft && (hasAny(draft.hostPhotos) || hasAny(draft.partnerPhotos))) {
    state = draft;
    els.resumeBox.hidden = false;
  }
  show('screen-home');
}

/* ---- tiny debug hook for testing without a camera ---- */
function dummyPhoto(label, hue) {
  const c = document.createElement('canvas');
  c.width = PHOTO_W; c.height = PHOTO_H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = hue;
  ctx.fillRect(0, 0, PHOTO_W, PHOTO_H);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 48px Karla, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, PHOTO_W / 2, PHOTO_H / 2);
  return c.toDataURL('image/jpeg', 0.6);
}

window.__loveStrip = {
  get state() { return state; },
  fillDummy(side) {
    if (!state) return 'no state';
    for (let p = 0; p < TOTAL_PAIRS; p++) {
      state[side + 'Photos'][p] = dummyPhoto(side + ' ' + (p + 1), side === 'host' ? '#44718F' : '#8FAE8B');
    }
    saveDraft(state);
    return 'ok';
  },
  goto(mode) { showShare(mode); return 'ok'; },
};

init();
