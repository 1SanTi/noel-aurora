// 统一小游戏接口：{ id, title, icon, cat, tag, desc, play(canvas, scoreEl, input) => stop }
// 新增小游戏只需往 PLAYABLE 注册，游戏库会自动索引；规划中的条目由 CATALOG 数据驱动

const W = 820, H = 480;
function setup(canvas) {
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  return g;
}
function rafLoop(fn) {
  let alive = true, last = performance.now();
  function frame(now) {
    if (!alive) return;
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    fn(dt, now / 1000);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return () => { alive = false; };
}

// ---------- 1. 星光接雪 ----------
function playCatch(canvas, scoreEl, input) {
  const g = setup(canvas);
  const keys = new Set();
  let px = W / 2, score = 0, lives = 5, time = 30, items = [];
  const kd = e => keys.add(e.key.toLowerCase());
  const ku = e => keys.delete(e.key.toLowerCase());
  const mm = e => {
    const r = canvas.getBoundingClientRect();
    px = (e.clientX - r.left) * W / r.width;
  };
  addEventListener('keydown', kd); addEventListener('keyup', ku);
  canvas.addEventListener('mousemove', mm); canvas.addEventListener('pointermove', mm);
  for (let i = 0; i < 14; i++) items.push(spawn());
  function spawn() {
    return { x: 30 + Math.random() * (W - 60), y: -20 - Math.random() * 120,
      vy: 95 + Math.random() * 90, kind: Math.random() < .2 ? 'bad' : (Math.random() < .35 ? 'star' : 'snow') };
  }
  const stop = rafLoop((dt, t) => {
    const pad = input?.pad?.();
    if (keys.has('a') || keys.has('arrowleft')) px -= 420 * dt;
    if (keys.has('d') || keys.has('arrowright')) px += 420 * dt;
    if (pad) px += pad * 520 * dt;
    px = Math.max(36, Math.min(W - 36, px));
    time -= dt;
    g.fillStyle = '#061328'; g.fillRect(0, 0, W, H);
    // aurora
    const ag = g.createLinearGradient(0, 0, W, 120);
    ag.addColorStop(0, '#50e6a022'); ag.addColorStop(.5, '#8fd8ff18'); ag.addColorStop(1, '#9b8cff22');
    g.fillStyle = ag; g.fillRect(0, 0, W, 140);
    for (const it of items) {
      it.y += it.vy * dt;
      if (it.y > H + 20) { Object.assign(it, spawn()); continue; }
      if (it.y > H - 58 && it.y < H - 20 && Math.abs(it.x - px) < 38) {
        if (it.kind === 'bad') lives--; else score += it.kind === 'star' ? 3 : 1;
        Object.assign(it, spawn());
        scoreEl.textContent = `分数 ${score}  ·  心 ${lives}  ·  剩余 ${Math.max(0, Math.ceil(time))}s`;
      }
      g.save(); g.translate(it.x, it.y);
      if (it.kind === 'bad') { g.fillStyle = '#ff5c7a'; g.beginPath(); g.arc(0, 0, 10, 0, Math.PI * 2); g.fill(); }
      else if (it.kind === 'star') { g.fillStyle = '#ffd682'; g.shadowColor = '#ffd682'; g.shadowBlur = 14; g.beginPath();
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 5 : 12; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
        g.closePath(); g.fill(); }
      else { g.fillStyle = '#e8f5ff'; g.beginPath(); g.arc(0, 0, 7, 0, Math.PI * 2); g.fill(); }
      g.restore();
    }
    // basket
    g.fillStyle = '#ffe0a2'; g.shadowColor = '#ffd682'; g.shadowBlur = 18;
    g.beginPath(); g.roundRect(px - 34, H - 46, 68, 22, 9); g.fill(); g.shadowBlur = 0;
    g.fillStyle = '#cfe4fb'; g.font = '16px "Songti SC",serif'; g.textAlign = 'center';
    g.fillText('接住星光，避开红雪球 · 鼠标 / A D / 手柄左摇杆', W / 2, 32);
    if (time <= 0 || lives <= 0) {
      g.fillStyle = '#020916cc'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#ffe8be'; g.font = '34px "Songti SC",serif';
      g.fillText(lives <= 0 ? '下次一定接得更多 ✦' : '时间到 ✦', W / 2, H / 2 - 10);
      g.font = '20px Consolas,monospace'; g.fillText(`最终得分 ${score}`, W / 2, H / 2 + 34);
      return stop();
    }
  });
  return () => { stop(); removeEventListener('keydown', kd); removeEventListener('keyup', ku); canvas.removeEventListener('mousemove', mm); canvas.removeEventListener('pointermove', mm); };
}

// ---------- 2. 雪球对决（本地双人） ----------
function playDuel(canvas, scoreEl, input) {
  const g = setup(canvas);
  const keys = new Set();
  const kd = e => { keys.add(e.key.toLowerCase()); if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key.toLowerCase())) e.preventDefault(); };
  const ku = e => keys.delete(e.key.toLowerCase());
  addEventListener('keydown', kd); addEventListener('keyup', ku);
  const p1 = { x: 160, y: 280, r: 24, hp: 5, cd: 0, col: '#ffd682' };
  const p2 = { x: 660, y: 280, r: 24, hp: 5, cd: 0, col: '#8fd8ff' };
  let balls = [], end = false;
  function throwBall(p, dir) {
    if (p.cd > 0 || end) return;
    p.cd = .55;
    balls.push({ x: p.x + dir * 28, y: p.y, vx: dir * 430, vy: (Math.random() - .5) * 40, by: p });
  }
  const stop = rafLoop((dt, t) => {
    const pad = input?.pad?.();
    if (keys.has('a')) p1.x -= 260 * dt;
    if (keys.has('d')) p1.x += 260 * dt;
    if (keys.has('w')) p1.y -= 260 * dt;
    if (keys.has('s')) p1.y += 260 * dt;
    if (keys.has('f')) throwBall(p1, 1);
    if (pad) { p1.x += pad * 300 * dt; if (input?.padFire?.()) throwBall(p1, 1); }
    if (keys.has('arrowleft')) p2.x -= 260 * dt;
    if (keys.has('arrowright')) p2.x += 260 * dt;
    if (keys.has('arrowup')) p2.y -= 260 * dt;
    if (keys.has('arrowdown')) p2.y += 260 * dt;
    if (keys.has('enter') || keys.has('/')) throwBall(p2, -1);
    p1.x = Math.max(30, Math.min(W - 30, p1.x)); p1.y = Math.max(50, Math.min(H - 30, p1.y));
    p2.x = Math.max(30, Math.min(W - 30, p2.x)); p2.y = Math.max(50, Math.min(H - 30, p2.y));
    p1.cd = Math.max(0, p1.cd - dt); p2.cd = Math.max(0, p2.cd - dt);
    g.fillStyle = '#081830'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#ffffff22'; g.beginPath(); g.moveTo(W / 2, 40); g.lineTo(W / 2, H - 20); g.stroke();
    balls = balls.filter(b => b.x > -20 && b.x < W + 20);
    for (const b of balls) {
      b.x += b.vx * dt; b.y += b.vy * dt;
      const tgt = b.by === p1 ? p2 : p1;
      if (Math.hypot(b.x - tgt.x, b.y - tgt.y) < tgt.r + 9) {
        tgt.hp--; b.x = 9999;
        scoreEl.textContent = `周周 ${p1.hp} ♥  VS  刘 ${p2.hp} ♥`;
      }
      g.fillStyle = '#f2f9ff'; g.shadowColor = '#a8d8ff'; g.shadowBlur = 10;
      g.beginPath(); g.arc(b.x, b.y, 8, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
    }
    [p1, p2].forEach((p, i) => {
      g.fillStyle = '#f4f9ff'; g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(p.x, p.y - 28, 16, 0, Math.PI * 2); g.fill();
      g.fillStyle = p.col; g.beginPath(); g.arc(p.x, p.y - 28, 5, 0, Math.PI * 2); g.fill();
      g.strokeStyle = p.col; g.lineWidth = 4; g.beginPath(); g.arc(p.x, p.y - 4, 22, .2, Math.PI - .2); g.stroke();
      g.fillStyle = p.col; g.font = '14px Consolas,monospace'; g.textAlign = 'center';
      g.fillText(i === 0 ? 'P1 周周' : 'P2 刘', p.x, p.y + 46);
    });
    g.fillStyle = '#cfe4fb'; g.font = '15px "Songti SC",serif'; g.textAlign = 'center';
    g.fillText('P1：WASD 移动 · F 扔雪球    |    P2：方向键移动 · Enter 扔雪球', W / 2, 30);
    if (p1.hp <= 0 || p2.hp <= 0) {
      end = true; g.fillStyle = '#020916cc'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#ffe8be'; g.font = '36px "Songti SC",serif';
      g.fillText(p1.hp > 0 ? '周周获胜 ✦' : '刘获胜 ✦', W / 2, H / 2);
      return stop();
    }
  });
  return () => { stop(); removeEventListener('keydown', kd); removeEventListener('keyup', ku); };
}

// ---------- 3. 点亮圣诞树 ----------
function playDecorate(canvas, scoreEl, input) {
  const g = setup(canvas);
  let placed = 0, time = 25;
  const spots = [];
  for (let i = 0; i < 14; i++) {
    const t = i / 14, y = 90 + t * 300, rad = 145 * (1 - t) + 18;
    const a = i * 2.4;
    spots.push({ x: W / 2 + Math.cos(a) * rad, y, on: false });
  }
  const click = e => {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * W / r.width, y = (e.clientY - r.top) * H / r.height;
    for (const s of spots) {
      if (!s.on && Math.hypot(x - s.x, y - s.y) < 26) { s.on = true; placed++; scoreEl.textContent = `已点亮 ${placed} / ${spots.length}`; break; }
    }
  };
  canvas.addEventListener('pointerdown', click);
  const stop = rafLoop((dt, t) => {
    time -= dt;
    g.fillStyle = '#061328'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#143d2f'; g.beginPath(); g.moveTo(W / 2, 60); g.lineTo(W / 2 - 180, 400); g.lineTo(W / 2 + 180, 400); g.closePath(); g.fill();
    g.fillStyle = '#8b5a2b'; g.fillRect(W / 2 - 16, 398, 32, 48);
    g.fillStyle = '#ffd682'; g.shadowColor = '#ffd682'; g.shadowBlur = 18;
    g.beginPath(); g.arc(W / 2, 52, 16, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
    spots.forEach((s, i) => {
      g.fillStyle = s.on ? ['#ff4d5e', '#ffd682', '#5ed6ff', '#fff8ef'][i % 4] : '#ffffff33';
      g.shadowColor = s.on ? g.fillStyle : 'transparent'; g.shadowBlur = s.on ? 16 : 0;
      g.beginPath(); g.arc(s.x, s.y, s.on ? 11 : 8, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
    });
    g.fillStyle = '#cfe4fb'; g.font = '16px "Songti SC",serif'; g.textAlign = 'center';
    g.fillText(`点击圆圈挂上彩灯 · 剩余 ${Math.max(0, Math.ceil(time))}s`, W / 2, 30);
    if (placed >= spots.length || time <= 0) {
      g.fillStyle = '#020916cc'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#ffe8be'; g.font = '34px "Songti SC",serif';
      g.fillText(placed >= spots.length ? '圣诞树亮起来了 ✦' : '还差一点点 ✦', W / 2, H / 2);
      return stop();
    }
  });
  return () => { stop(); canvas.removeEventListener('pointerdown', click); };
}

export const PLAYABLE = [
  { id: 'catch', title: '星光接雪', icon: '✨', cat: '休闲', tag: '可玩', desc: '在极光下接住流星与雪花，避开红雪球。', play: playCatch },
  { id: 'duel', title: '雪球对决', icon: '⛄', cat: '双人', tag: '可玩', desc: '同屏双人雪球大战，先命中 5 次获胜。', play: playDuel },
  { id: 'decorate', title: '点亮圣诞树', icon: '🎄', cat: '圣诞', tag: '可玩', desc: '限时挂满彩灯，把圣诞树点亮。', play: playDecorate }
];

// 数据驱动的扩展目录：展示「几百个小游戏」的规划容量与分类体系
const THEMES = ['极光雪夜', '冰湖', '木屋壁炉', '星河', '圣诞集市', '驯鹿雪橇', '铃铛钟楼', '礼物工坊', '糖果森林', '月光海湾', '冬日列车', '周流纪念册'];
const MECHANICS = ['接物', '躲闪', '对撞', '拼图', '记忆翻牌', '节奏敲击', '限时寻物', '双人竞速', '合作解谜', '贪吃赛道', '弹球', '塔防', '连线配对', '投掷', '问答'];
export const CATALOG = [];
for (const t of THEMES) for (const m of MECHANICS) {
  CATALOG.push({ id: 'plan-' + CATALOG.length, title: `${t}·${m}`, icon: '✦', cat: m.includes('双人') || m.includes('合作') || m.includes('竞速') ? '双人' : ['拼图', '记忆翻牌', '连线配对', '问答'].includes(m) ? '益智' : '休闲', tag: '规划中', desc: '基于统一 MiniGame 接口的参数化玩法变体，可逐步实装。' });
}

export const CATEGORIES = ['全部', '双人', '休闲', '益智', '圣诞'];
