/* 그림을 작게 줄여 일꾼(eye.js)에게 보냅니다. */
let w = null, n = 0; const wait = new Map();
function worker() {
  if (w) return w; w = new Worker(new URL('./eye.js', import.meta.url), { type: 'module' });
  w.onmessage = ({ data }) => { const p = wait.get(data.id); wait.delete(data.id); data.r ? p?.ok(data.r) : p?.no(new Error(data.e)); };
  w.onerror = () => { for (const p of wait.values()) p.no(new Error('ai')); wait.clear(); w.terminate(); w = null; }; return w;
}
const draw = (src, W, H) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, W, H); return c; };
/* 배울 때 쓴 그림이 작은 미리보기였으므로 같은 크기로 줄였다가 늘립니다. */
export async function judge(blob) {
  const b = await createImageBitmap(blob), k = Math.min(117 / b.width, 166 / b.height), d = draw(draw(b, Math.max(1, Math.round(b.width * k)), Math.max(1, Math.round(b.height * k))), 224, 224).getContext('2d').getImageData(0, 0, 224, 224).data; b.close?.();
  const P = 224 * 224, x = new Float32Array(3 * P); for (let i = 0; i < P; i++) { x[i] = d[i * 4]; x[P + i] = d[i * 4 + 1]; x[2 * P + i] = d[i * 4 + 2]; }
  return new Promise((ok, no) => { const id = ++n; wait.set(id, { ok, no }); worker().postMessage({ id, x }, [x.buffer]); });
}
