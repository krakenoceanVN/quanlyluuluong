// Thứ tự: số < chữ cái Latin < chữ Hán (theo pinyin). Dấu/ký hiệu xếp trước số.
// Giữ đồng bộ với apps/api/src/common/sort.ts (server sắp xếp trước khi phân trang).
const zh = new Intl.Collator('zh-Hans-CN', { sensitivity: 'base' });
const TOKEN = /\d+|[A-Za-z]+|\p{Script=Han}+|./gsu;

function rank(t: string): number {
  if (/^\d/.test(t)) return 1;
  if (/^[A-Za-z]/.test(t)) return 2;
  if (/^\p{Script=Han}/u.test(t)) return 3;
  return 0;
}

export function naturalCompare(a: string, b: string): number {
  const at = a.match(TOKEN) ?? [];
  const bt = b.match(TOKEN) ?? [];
  const len = Math.min(at.length, bt.length);
  for (let i = 0; i < len; i++) {
    const av = at[i];
    const bv = bt[i];
    if (av === bv) continue;
    const ar = rank(av);
    const br = rank(bv);
    if (ar !== br) return ar - br;
    let diff = 0;
    if (ar === 1) {
      diff = Number(av) - Number(bv) || av.length - bv.length;
    } else if (ar === 2) {
      const al = av.toLowerCase();
      const bl = bv.toLowerCase();
      diff = al < bl ? -1 : al > bl ? 1 : 0;
    } else if (ar === 3) {
      diff = zh.compare(av, bv);
    }
    if (diff) return diff;
    if (ar !== 1 && av !== bv) return av < bv ? -1 : 1;
  }
  return at.length - bt.length || (a < b ? -1 : a > b ? 1 : 0);
}

export function sortByCode<T>(
  rows: readonly T[],
  key: keyof T,
  dir: 'asc' | 'desc' = 'asc',
): T[] {
  const sign = dir === 'asc' ? 1 : -1;
  return rows
    .slice()
    .sort((a, b) => sign * naturalCompare(String(a[key] ?? ''), String(b[key] ?? '')));
}
