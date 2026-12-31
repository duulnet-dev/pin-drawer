/* 4자리 비번. 비번 자체가 아니라 되돌릴 수 없게 바꾼 값만 저장하고, 드라이브 목록을 통해 다른 기기와 맞춥니다. */
import * as S from './store.js';
import { hex } from './util.js';
const enc = new TextEncoder(), KEY = 'pin-drawer:try';
async function hash(code, salt) { const k = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']); return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 200000 }, k, 256)); }
export const has = () => !!S.kv.pin;
export async function setCode(code) { const salt = hex(crypto.getRandomValues(new Uint8Array(16))); await S.setKv('pin', { salt, hash: await hash(code, salt), t: Date.now() }); }
const tries = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { n: 0, until: 0 }; } catch { return { n: 0, until: 0 }; } };
export const waitLeft = () => Math.max(0, Math.ceil((tries().until - Date.now()) / 1000));
export async function check(code) {
  if (waitLeft()) return false;
  if (await hash(code, S.kv.pin.salt) === S.kv.pin.hash) { localStorage.removeItem(KEY); return true; }
  const n = tries().n + 1; localStorage.setItem(KEY, JSON.stringify({ n, until: n >= 5 ? Date.now() + Math.min(600, 30 * 2 ** (n - 5)) * 1000 : 0 })); return false;
}
