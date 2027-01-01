/* 핀 페이지 글에서 그림 주소, 하트, 올라온 날을 읽습니다. 핀터레스트가 화면을 바꾸면 여기를 고칩니다. */
/* 핀터레스트가 화면에 「AI 수정」을 붙이는 핀에는 gen_ai_topics가 들어 있습니다(2027-01-01 확인). */
const isAi = p => Array.isArray(p.gen_ai_topics) && p.gen_ai_topics.length ? 1 : 0;
export function readPin(html, id) {
  const m = /<script[^>]*id="__PWS_INITIAL_PROPS__"[^>]*>([\s\S]*?)<\/script>/.exec(html); if (!m) return null;
  let p; try { p = JSON.parse(m[1])?.initialReduxState?.pins?.[id]; } catch { return null; } if (!p) return null;
  const all = Object.values(p.images || {}).filter(i => i?.url), big = p.images?.orig?.url ? p.images.orig : all.sort((a, b) => (b.width || 0) - (a.width || 0))[0]; if (!big) return null;
  const rest = all.filter(i => i.url !== big.url).sort((a, b) => (b.width || 0) - (a.width || 0)).map(i => i.url);
  return { pin: String(id), urls: [big.url, ...rest].filter(u => /^https:\/\/i\.pinimg\.com\//.test(u)), h: +p.aggregated_pin_data?.aggregated_stats?.saves || 0, created: p.created_at || '', title: p.grid_title || p.title || '', ai: isAi(p) };
}
export const pinId = url => /\/pin\/(?:[^/?#]*--)?(\d{5,})/.exec(String(url || ''))?.[1] || '';
