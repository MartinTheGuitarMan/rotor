/* Reads a QR code with the camera. The picture never leaves the phone, and is not saved. */
let reader;
const loadReader = () =>
  (reader ||= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'vendor/jsqr.js';
    s.onload = () => ok();
    s.onerror = () => {
      reader = null;
      s.remove();
      no(Error('Could not load the QR reader. Try again with a network.'));
    };
    document.head.append(s);
  }));

/* Resolves with the text in the code, or null if it was cancelled */
async function scanQR(video, signal) {
  if (!navigator.mediaDevices?.getUserMedia)
    throw Error('The camera is not available here. Open this page in Safari or Chrome.');
  let st;
  try {
    st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    await loadReader();
    if (signal.aborted) return null;
    video.srcObject = st;
    await video.play();
    const c = document.createElement('canvas'),
      g = c.getContext('2d', { willReadFrequently: true });
    while (!signal.aborted) {
      const k = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
      if (video.videoWidth) {
        c.width = Math.round(video.videoWidth * k);
        c.height = Math.round(video.videoHeight * k);
        g.drawImage(video, 0, 0, c.width, c.height);
        const text = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data?.trim();
        if (text) return text;
      }
      await new Promise((r) => setTimeout(r, 120));
    }
    return null;
  } catch (e) {
    if (signal.aborted) return null;
    if (e.name === 'NotAllowedError')
      throw Error('The camera is blocked. Allow it for this page, or type the name instead.');
    if (e.name === 'NotFoundError') throw Error('No camera found. Type the name instead.');
    throw e;
  } finally {
    st?.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  }
}

/* A Rotor label gives { id, name }. Any other code gives null. */
function readLabel(text) {
  const i = text.indexOf('#');
  if (i < 0 || !/^https?:/i.test(text)) return null;
  const p = new URLSearchParams(text.slice(i + 1)),
    name = p.get('n');
  return name ? { id: p.get('id') || '', name } : null;
}
if (typeof module !== 'undefined') module.exports = { readLabel };
