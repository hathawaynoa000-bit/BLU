'use strict';

/* =========================================================
   camera.js: turn the camera on, run the countdown, capture a 4:5 photo.
   ========================================================= */

const Camera = {
  stream: null,

  async start(videoEl) {
    this.stop();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('NO_CAMERA');
    }
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 960 } },
      audio: false,
    });
    videoEl.srcObject = this.stream;
    // Wait for the first frame so the capture is not black
    await new Promise((resolve) => {
      if (videoEl.readyState >= 2) return resolve();
      videoEl.onloadeddata = () => resolve();
    });
    await videoEl.play().catch(() => { /* some browsers already auto-play */ });
  },

  stop() {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
  },

  /* Crop the middle of the video to 4:5, then mirror it
     so it matches what the preview shows */
  capture(videoEl) {
    const vw = videoEl.videoWidth;
    const vh = videoEl.videoHeight;
    if (!vw || !vh) return null;

    const targetAR = PHOTO_W / PHOTO_H;
    let sw, sh;
    if (vw / vh > targetAR) { sh = vh; sw = vh * targetAR; }
    else { sw = vw; sh = vw / targetAR; }
    const sx = (vw - sw) / 2;
    const sy = (vh - sh) / 2;

    const c = document.createElement('canvas');
    c.width = PHOTO_W;
    c.height = PHOTO_H;
    const ctx = c.getContext('2d');
    ctx.translate(PHOTO_W, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, PHOTO_W, PHOTO_H);
    return c.toDataURL('image/jpeg', 0.62);
  },
};

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
