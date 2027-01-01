/* 따로 도는 일꾼: 그림(224×224)을 보고 분야와 이름을 고릅니다. 모두 이 기기 안에서 계산합니다. */
import * as ort from '../ai/ort.wasm.min.mjs';
const at = f => new URL('../ai/' + f, import.meta.url).href, get = async f => { const r = await fetch(at(f)); if (!r.ok) throw new Error('ai ' + r.status); return r; };
let up; const load = () => up ||= (async () => {
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = { mjs: at('ort-wasm-simd-threaded.mjs'), wasm: at('ort-wasm-simd-threaded.wasm') };
  const [m, b, j] = await Promise.all([get('eye.onnx').then(r => r.arrayBuffer()), get('brain.bin').then(r => r.arrayBuffer()), get('brain.json').then(r => r.json())]);
  const n = j.f.length + j.s.length + j.a.length + j.m.length, v = new Float32Array(b); if (v.length !== n * 513) throw new Error('ai brain');
  return { j, bias: v.subarray(0, n), w: v.subarray(n), s: await ort.InferenceSession.create(new Uint8Array(m), { executionProviders: ['wasm'] }) };
})().catch(e => { up = null; throw e; });
const top = (v, a, z) => { let k = a; for (let i = a; i < z; i++) if (v[i] > v[k]) k = i; return k; };
const clash = (a, b) => [...a.replace(/ /g, '')].some(c => b.includes(c));
async function judge(x) {
  const { j, bias, w, s } = await load(), e = (await s.run({ x: new ort.Tensor('float32', x, [1, 3, 224, 224]) })).e.data, v = bias.map((b, r) => { let t = b; for (let i = 0, o = r * 512; i < 512; i++) t += w[o + i] * e[i]; return t; });
  const F = j.f.length, S = F + j.s.length, A = S + j.a.length, M = A + j.m.length, k = top(v, 0, F), sub = j.s[top(v, F, S) - F], a = top(v, S, A), m = top(v, A, M), am = j.a[a - S], mm = j.m[m - A];
  const head = v[m] > 2.2 && !clash(mm, sub) ? mm : v[a] > 1 && !clash(am, sub) ? am : '';
  return { f: j.f[k], b: j.b[k], n: (head + ' ' + sub).trim(), near: [...v.subarray(0, F)].map((q, i) => [q, j.f[i]]).sort((p, q) => q[0] - p[0]).slice(0, 3).map(p => p[1]) };
}
let line = Promise.resolve();
onmessage = ({ data: { id, x } }) => { line = line.then(() => judge(x)).then(r => postMessage({ id, r }), e => postMessage({ id, e: String(e?.message || e) })); };
