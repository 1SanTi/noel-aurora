// 复刻 noel-aurora 的 7 种粒子形态数据，并由 2D 采样 + depth() 还原为真实 3D 点云
export const SHAPE_NAMES = ['pine', 'snowflake', 'reindeer', 'snowman', 'bells', 'gift', 'heart'];
export const SHAPE_LABELS = ['圣诞树', '雪花', '驯鹿', '雪人', '铃铛', '礼物', '星光爱心'];
export const SAYINGS = [
  '愿你岁岁平安，所愿皆成真',
  '愿每一片雪，都落在你掌心',
  '愿奔向你的，都是好消息',
  '愿你的冬天，有暖暖的拥抱',
  '愿每一声铃响，都带来惊喜',
  '愿拆开的每一天，都有小确幸',
  '周周，把漫天星光都送给你'
];
const PALETTE = ['#fff8ef', '#ffd682', '#ff4778', '#a2e0ff'].map(hex => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
});
export const N = 15500;
const SCALE = 0.0115;
const TAU = Math.PI * 2;
const r = Math.random;
const seed = Array.from({ length: N }, () => [r() * TAU, r(), r(), r()]);

function sample(b64) {
  const src = atob(b64), out = new Array(N);
  for (let j = 0; j < N; j++) {
    const k = j * 3;
    const n = src.charCodeAt(k) + (src.charCodeAt(k + 1) << 8) + (src.charCodeAt(k + 2) << 16);
    out[j] = [(n & 1023) - 300, ((n >>> 10) & 1023) - 300, 42 + 68 * (n >>> 22), (n >>> 20) & 3];
  }
  return out;
}

// 与 noel-aurora 中 depth() 完全一致的立体厚度算法
function depth(i, x, y, j) {
  const a = seed[j][0], b = seed[j][1], q = b * 2 - 1, X = Math.abs(x), Y = y + 300;
  if (i === 0) return Math.sqrt(Math.max(48, (Y * .39) ** 2 - x * x)) * Math.sin(a);
  if (i === 1) return q * 7;
  if (i === 2) return 55 * Math.sin(a) * Math.min(1, Math.max(.16, 1.35 - Math.abs(y - 22) / 125));
  if (i === 3) return Math.sqrt(Math.max(15, (y > -7 ? 133 : 96) ** 2 - x * x - (y > 0 ? (y - 96) ** 2 : (y + 65) ** 2))) * Math.sin(a);
  if (i === 4) return Math.sin(a) * Math.sqrt(Math.max(35, 105 ** 2 - (X - 125) ** 2));
  if (i === 5) return Math.max(5, 175 - X * .63) * Math.sign(q) * (.81 + .19 * b);
  return (Math.abs(x) < 130 && Math.abs(y + 40) < 60 ? 8 : 46) * Math.sin(a);
}

// 各形态在广场上的高度偏移（圣诞树落地，其余悬浮展示）
const Y_OFFSET = [0.35, 2.1, 1.9, 1.7, 1.9, 1.8, 2.0];

export async function loadShapes() {
  const res = await fetch('./assets/shapes.json');
  const packed = await res.json();
  return packed.map((b64, i) => {
    const map = sample(b64);
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const bright = new Float32Array(N);
    for (let j = 0; j < N; j++) {
      const [x, y, b, k] = map[j];
      const z = depth(i, x, y, j) * (i === 0 ? .68 : 1);
      pos[j * 3] = x * SCALE;
      pos[j * 3 + 1] = (y + 300) * SCALE + Y_OFFSET[i];
      pos[j * 3 + 2] = z * SCALE;
      const c = PALETTE[k];
      col[j * 3] = c[0]; col[j * 3 + 1] = c[1]; col[j * 3 + 2] = c[2];
      bright[j] = .43 + .73 * (b / 255);
    }
    return { pos, col, bright };
  });
}
