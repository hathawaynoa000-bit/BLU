'use strict';

/* =========================================================
   strip.js: draws the love strip on screen (DOM) and
   exports it as a PNG through canvas.
   ========================================================= */

/* Position of each pair (0-based) on the 6 x 3 grid:
   3 pairs per row, each pair 2 frames side by side
   (host left, partner right) */
const PAIR_POS = [];
for (let p = 0; p < TOTAL_PAIRS; p++) {
  PAIR_POS.push({ r: Math.floor(p / 3), c: (p % 3) * 2 });
}

/* Map of position -> frame number, used by the mini map */
const POS_TO_FRAME = {};
FRAME_POS.forEach((p, f) => { POS_TO_FRAME[p.r + '-' + p.c] = f; });

const HEART_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 20.5C7 16.6 3.5 13.4 3.5 9.9 3.5 7.2 5.6 5.5 7.9 5.5c1.6 0 3.1.8 4.1 2.2 1-1.4 2.5-2.2 4.1-2.2 2.3 0 4.4 1.7 4.4 4.4 0 3.5-3.5 6.7-8.5 10.6z"/></svg>';

function sideName(state, side) {
  return side === 'host'
    ? (state.hostName || 'You')
    : (state.partnerName || 'Your partner');
}

/* ---------- slice of the love silhouette for one frame ----------
   The same SVG (global path) is viewed through a viewBox the size
   of one frame, so the slices join up across frames */
function guideSvg(frame, cls) {
  const rect = frameRect(frame);
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', cls);
  svg.setAttribute('viewBox', rect.x + ' ' + rect.y + ' ' + rect.w + ' ' + rect.h);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', HEART_PATH_D);
  svg.appendChild(path);
  return svg;
}

/* ---------- main strip ---------- */
function renderStrip(el, state, opts = {}) {
  el.innerHTML = '';
  const grid = document.createElement('div');
  grid.className = 'strip-grid';

  for (let p = 0; p < TOTAL_PAIRS; p++) {
    const pos = PAIR_POS[p];
    const box = document.createElement('div');
    box.className = 'pair';
    box.style.gridRow = String(pos.r + 1);
    box.style.gridColumn = (pos.c + 1) + ' / span 2';

    const tape = document.createElement('span');
    tape.className = 'tape';
    tape.setAttribute('aria-hidden', 'true');
    box.appendChild(tape);

    box.appendChild(buildFrame(state, 'host', p, opts));
    box.appendChild(buildFrame(state, 'partner', p, opts));
    grid.appendChild(box);
  }

  el.appendChild(grid);
}

function buildFrame(state, side, pair, opts) {
  const frameIdx = side === 'host' ? leftFrameOf(pair) : rightFrameOf(pair);
  const frameNo = frameIdx + 1;
  const name = sideName(state, side);
  const photo = state[side + 'Photos'][pair];
  const isFree = FREE_FRAMES.has(frameIdx);

  const fig = document.createElement('figure');
  fig.className = 'frame' + (isFree ? ' is-free' : '');

  /* A side whose photos are sealed: already filled, but not opened
     until every frame is complete */
  if (photo && opts.hideSides && opts.hideSides.includes(side)) {
    const sealed = document.createElement('div');
    sealed.className = 'frame-sealed';
    const numS = document.createElement('span');
    numS.className = 'fe-num';
    numS.textContent = 'Frame ' + frameNo;
    const whoS = document.createElement('span');
    whoS.className = 'fe-name';
    whoS.textContent = 'saved';
    sealed.appendChild(numS);
    sealed.appendChild(whoS);
    fig.appendChild(sealed);
    if (!isFree) fig.appendChild(guideSvg(frameIdx, 'frame-guide'));
    return fig;
  }

  if (photo) {
    const img = document.createElement('img');
    img.src = photo;
    img.width = PHOTO_W;
    img.height = PHOTO_H;
    img.alt = name + "'s photo, frame " + frameNo + (isFree ? ' (free pose)' : '');

    const canRetake = opts.retakeSide === side && typeof opts.onRetake === 'function';
    if (canRetake) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'frame-btn';
      btn.setAttribute('aria-label', 'Retake ' + name + "'s photo, frame " + frameNo);
      btn.title = 'Retake this photo';
      btn.addEventListener('click', () => opts.onRetake(side, pair));
      btn.appendChild(img);
      fig.appendChild(btn);
    } else {
      fig.appendChild(img);
    }
    if (!isFree) fig.appendChild(guideSvg(frameIdx, 'frame-guide'));
    return fig;
  }

  const empty = document.createElement('div');
  empty.className = 'frame-empty';
  if (!isFree) empty.innerHTML = HEART_SVG;
  const num = document.createElement('span');
  num.className = 'fe-num';
  num.textContent = 'Frame ' + frameNo;
  const who = document.createElement('span');
  who.className = 'fe-name';
  who.textContent = isFree ? 'free pose' : name;
  empty.appendChild(num);
  empty.appendChild(who);
  fig.appendChild(empty);
  if (!isFree) fig.appendChild(guideSvg(frameIdx, 'frame-guide'));
  return fig;
}

/* ---------- mini map for the capture screen ---------- */
function renderMiniMap(el, state, side, activePair) {
  el.innerHTML = '';
  const photos = state[side + 'Photos'];

  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 6; c++) {
      const cell = document.createElement('span');
      cell.className = 'mini-cell';
      const frame = POS_TO_FRAME[r + '-' + c];
      if (frame === undefined) {
        cell.classList.add('is-void');
      } else {
        if (FREE_FRAMES.has(frame)) cell.classList.add('is-free');
        const pair = pairOfFrame(frame);
        const fside = sideOfFrame(frame);
        if (fside === side && photos[pair]) cell.classList.add('is-filled');
        if (fside === side && pair === activePair) cell.classList.add('is-active');
      }
      el.appendChild(cell);
    }
  }

  /* The whole heart as a reference: the mini map has a 6:3.75 ratio,
     the same as the silhouette coordinate space, so the line sits exactly on it */
  const NS = 'http://www.w3.org/2000/svg';
  const ghost = document.createElementNS(NS, 'svg');
  ghost.setAttribute('class', 'mini-heart');
  ghost.setAttribute('viewBox', HEART_VIEWBOX);
  ghost.setAttribute('aria-hidden', 'true');
  ghost.setAttribute('focusable', 'false');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', HEART_PATH_D);
  ghost.appendChild(path);
  el.appendChild(ghost);
}

/* ---------- PNG export ---------- */
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function heartPath(ctx, cx, cy, s) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + 0.4 * s);
  ctx.bezierCurveTo(cx - 0.6 * s, cy - 0.05 * s, cx - 0.45 * s, cy - 0.45 * s, cx, cy - 0.15 * s);
  ctx.bezierCurveTo(cx + 0.45 * s, cy - 0.45 * s, cx + 0.6 * s, cy - 0.05 * s, cx, cy + 0.4 * s);
  ctx.closePath();
}

/* Love silhouette over one photo: clipped to that frame's area,
   just like on screen, so the line stays continuous between frames */
function drawHeartSlice(ctx, fIdx, px, py, cell, cellH, theme) {
  const rect = frameRect(fIdx);
  ctx.save();
  rr(ctx, px, py, cell, cellH, 5);
  ctx.clip();
  ctx.translate(px - rect.x * (cell / rect.w), py - rect.y * (cellH / rect.h));
  ctx.scale(cell / rect.w, cellH / rect.h);
  const p = new Path2D(HEART_PATH_D);
  ctx.fillStyle = theme.heartFill;
  ctx.fill(p);
  ctx.strokeStyle = theme.heartStroke;
  ctx.lineWidth = 5;
  ctx.setLineDash([16, 12]);
  ctx.stroke(p);
  ctx.setLineDash([]);
  ctx.restore();
}

/* Connecting string: a paper thread that runs behind the photo cards */
function drawString(ctx, x1, x2, y, amp, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  const step = 8;
  for (let x = x1; x <= x2; x += step) {
    const yy = y + Math.sin((x - x1) / 46) * amp;
    if (x === x1) ctx.moveTo(x, yy);
    else ctx.lineTo(x, yy);
  }
  ctx.stroke();
  ctx.restore();
}

/* Paper pin at the head of every card */
function drawPin(ctx, x, y, r, color, tip) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - r * 0.28, y - r * 0.28, r * 0.34, 0, Math.PI * 2);
  ctx.fillStyle = tip;
  ctx.globalAlpha = 0.9;
  ctx.fill();
  ctx.restore();
}

async function exportPNG(state, themeId) {
  try { await document.fonts.ready; } catch (e) { /* fall back to system fonts */ }

  const T = themeById(themeId);
  const S = 2; // draw at 2x so it stays sharp
  const cell = 150;
  const cellH = Math.round(cell * 1.25);
  const gap = 26;                      // gap between cards: room for the decorative thread
  const pad = 44;
  const headerH = 132;
  const footerH = 86;
  const innerPad = 8;
  const innerGap = 8;

  const W = pad * 2 + 6 * cell + 5 * gap;
  const H = headerH + 3 * cellH + 2 * gap + footerH;

  const cv = document.createElement('canvas');
  cv.width = W * S;
  cv.height = H * S;
  const ctx = cv.getContext('2d');
  ctx.scale(S, S);

  /* paper background */
  ctx.fillStyle = T.bg;
  ctx.fillRect(0, 0, W, H);

  /* title */
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = T.ink;
  ctx.font = 'italic 650 46px "Fraunces", Georgia, serif';
  const title = sideName(state, 'host') + ' & ' + sideName(state, 'partner');
  ctx.fillText(title, W / 2, 84);
  ctx.fillStyle = T.inkSoft;
  ctx.font = '600 26px "Caveat", cursive';
  ctx.fillText('a photo strip made by the two of us', W / 2, 116);

  const gridTop = headerH;
  const gridLeft = pad;

  /* one connecting thread per row: it crosses right above the card heads,
     so it reads fully and the pins hold the cards to it */
  for (let r = 0; r < 3; r++) {
    const y = gridTop + r * (cellH + gap) - 6;
    drawString(ctx, gridLeft - 16, W - pad + 16, y, 4, T.string);
  }

  for (let p = 0; p < TOTAL_PAIRS; p++) {
    const pos = PAIR_POS[p];
    const boxW = 2 * cell + innerGap + innerPad * 2;
    const boxH = cellH + innerPad * 2;
    const bx = gridLeft + pos.c * (cell + gap);
    const by = gridTop + pos.r * (cellH + gap);
    const cx = bx + boxW / 2;
    const cy = by + boxH / 2;
    const angle = [(-0.019), (0.016), (0.028)][p % 3] * (p % 2 === 0 ? 1 : -1);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    /* photo card */
    ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = T.card;
    rr(ctx, -boxW / 2, -boxH / 2, boxW, boxH, 8);
    ctx.fill();
    ctx.shadowColor = 'transparent';

    /* kraft tape */
    ctx.save();
    ctx.rotate(0.05);
    ctx.fillStyle = T.tape;
    ctx.fillRect(-26, -boxH / 2 - 9, 52, 18);
    ctx.restore();

    /* the two photos side by side */
    const slots = [
      { side: 'host', x: -boxW / 2 + innerPad },
      { side: 'partner', x: -boxW / 2 + innerPad + cell + innerGap },
    ];
    for (const slot of slots) {
      const fIdx = slot.side === 'host' ? leftFrameOf(p) : rightFrameOf(p);
      const isFree = FREE_FRAMES.has(fIdx);
      const photo = state[slot.side + 'Photos'][p];
      const px = slot.x;
      const py = -boxH / 2 + innerPad;
      if (photo) {
        const im = new Image();
        /* photos from storage are cross-origin: without this the canvas
           would be tainted and toDataURL() would throw */
        if (!String(photo).startsWith('data:')) im.crossOrigin = 'anonymous';
        im.src = photo;
        try { await im.decode(); } catch (e) { /* carry on even if decoding fails */ }
        try { ctx.filter = 'sepia(0.12) saturate(0.85) contrast(0.97)'; } catch (e) {}
        ctx.drawImage(im, px, py, cell, cellH);
        ctx.filter = 'none';
      } else {
        ctx.fillStyle = T.slot;
        rr(ctx, px, py, cell, cellH, 5);
        ctx.fill();
        ctx.strokeStyle = T.slotLine;
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 2;
        rr(ctx, px + 6, py + 6, cell - 12, cellH - 12, 4);
        ctx.stroke();
        ctx.setLineDash([]);
        if (isFree) {
          ctx.fillStyle = T.inkSoft;
          ctx.font = '600 22px "Caveat", cursive';
          ctx.fillText('free pose', px + cell / 2, py + cellH / 2 + 8);
        } else {
          heartPath(ctx, px + cell / 2, py + cellH / 2 - 8, 26);
          ctx.strokeStyle = T.slotLine;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = T.inkSoft;
          ctx.font = '700 13px "Karla", sans-serif';
          ctx.fillText('frame ' + (fIdx + 1), px + cell / 2, py + cellH / 2 + 28);
        }
      }
      if (!isFree) drawHeartSlice(ctx, fIdx, px, py, cell, cellH, T);
    }

    /* paper pin holding the card to the thread */
    drawPin(ctx, 0, -boxH / 2 + 2, 7.5, T.pin, T.pinTip);

    ctx.restore();
  }

  /* strip footer: the date, nothing else */
  ctx.textAlign = 'center';
  ctx.fillStyle = T.inkSoft;
  ctx.font = '700 20px "Karla", sans-serif';
  ctx.fillText(longDate(state.created), W / 2, H - 38);

  return cv.toDataURL('image/png');
}
