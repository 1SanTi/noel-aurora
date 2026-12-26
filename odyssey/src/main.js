import { createWorld } from './world.js';
import { createControls } from './controls.js';
import { createNet, makeRoomCode } from './net.js';
import { PLAYABLE, CATALOG, CATEGORIES } from './gamelib.js';
import { SAYINGS, SHAPE_NAMES, SHAPE_LABELS } from './shapes.js';

const $ = s => document.querySelector(s);
const card = $('#card'), hud = $('#hud'), song = $('#song'), wish = $('#wish'), pauseBtn = $('#pause');
const shapeBtns = [...document.querySelectorAll('nav button')].slice(0, 7);
const CODE_LINES = [
  '// Zhou LIU Odyssey · 12.25',
  'const to = "周周";',
  'const world = new Odyssey();',
  '',
  'stardust.rise();',
  'await tree.grow();',
  'silver.trace(branches);',
  'lights.twinkle();',
  'sky.wake(aurora);',
  '',
  'world.bind(keys, mouse, gamepad);',
  'arcade.load(180+);',
  'room.invite(to);',
  'wish.for(to).become("pine");'
];
function format(s) {
  return s.replace(/(\/\/.*)|("[^"]*")|\b(const|await|new)\b|(\w+)(?=\()/g,
    (v, c, a, k) => `<span class="${c ? 'comment' : a ? 'str' : k ? 'kw' : 'fn'}">${v}</span>`) || ' ';
}
CODE_LINES.forEach((s, i) => {
  const e = document.createElement('span'); e.className = 'row'; e.dataset.n = String(i + 1).padStart(2, '0');
  e.innerHTML = format(s); $('#code').append(e);
});
const codeRows = [...document.querySelectorAll('#code .row')];
const endLine = codeRows.at(-1);
let activeLine = -1;
function highlight(i) {
  if (i === activeLine) return;
  if (activeLine >= 0) codeRows[activeLine].classList.remove('active');
  activeLine = i; codeRows[i]?.classList.add('active');
}

let world = null, controls = null, started = false, auto = true, alive = 0, lastAction = -10;
let currentShape = 0, net = null, stopGame = null, activePanel = null, muted = false;
const say = m => { const l = $('#room-log'); l.insertAdjacentHTML('beforeend', `<div>${m}</div>`); l.scrollTop = l.scrollHeight; };

function setShape(i, now = performance.now() / 1000) {
  if (!world) return;
  i = ((i % 7) + 7) % 7;
  currentShape = i;
  world.setShape(i, now);
  shapeBtns.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
  wish.style.opacity = 0;
  setTimeout(() => { wish.textContent = SAYINGS[i]; wish.style.opacity = 1; endLine.innerHTML = format(`wish.for(to).become("${SHAPE_NAMES[i]}");`); }, 220);
  alive = 0; lastAction = now;
  net?.sendEvent(`切换形态：${SHAPE_LABELS[i]}`);
}

function openPanel(id) {
  if (activePanel) closePanel();
  activePanel = id;
  $(`#${id}`).classList.add('open');
  $(`#${id}`).setAttribute('aria-hidden', 'false');
  controls?.setEnabled(false);
}
function closePanel() {
  if (!activePanel) return;
  $(`#${activePanel}`).classList.remove('open');
  $(`#${activePanel}`).setAttribute('aria-hidden', 'true');
  activePanel = null;
  if (started && !stopGame) controls?.setEnabled(true);
}
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closePanel));
document.querySelectorAll('.panel').forEach(p => p.addEventListener('click', e => { if (e.target === p) closePanel(); }));

// ---------- 游戏库 ----------
let curCat = '全部';
function renderLib() {
  const q = $('#search').value.trim().toLowerCase();
  const all = [...PLAYABLE, ...CATALOG];
  const list = all.filter(g => (curCat === '全部' || g.cat === curCat || g.tag === '可玩') && (!q || (g.title + g.desc + g.cat).toLowerCase().includes(q)));
  $('#lib-count').textContent = `${PLAYABLE.length} 款可玩 / ${all.length} 款已收录`;
  $('#lib-grid').innerHTML = list.slice(0, 48).map(g => `
    <div class="card ${g.tag === '可玩' ? '' : 'soon'}" data-play="${g.id}">
      <span class="tag">${g.tag}</span><div class="ic">${g.icon}</div>
      <h4>${g.title}</h4><p>${g.desc}</p>
    </div>`).join('');
  $('#lib-grid').querySelectorAll('.card[data-play]').forEach(el => {
    el.addEventListener('click', () => {
      const g = PLAYABLE.find(x => x.id === el.dataset.play);
      if (g) launchGame(g);
    });
  });
}
$('#tabs').innerHTML = CATEGORIES.map(c => `<button class="tab ${c === '全部' ? 'on' : ''}" type="button">${c}</button>`).join('');
$('#tabs').addEventListener('click', e => {
  if (!e.target.classList.contains('tab')) return;
  curCat = e.target.textContent;
  $('#tabs').querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t === e.target));
  renderLib();
});
$('#search').addEventListener('input', renderLib);

// ---------- 小游戏舞台 ----------
function launchGame(g) {
  if (stopGame) stopGame();
  closePanel();
  controls.setEnabled(false);
  $('#game-title').textContent = g.title;
  $('#game-score').textContent = '准备开始…';
  $('#game-stage').classList.add('open');
  const pad = () => {
    const gp = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected);
    return gp ? gp.axes[0] : 0;
  };
  const padFire = () => {
    const gp = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected);
    return !!(gp?.buttons[0]?.pressed);
  };
  stopGame = g.play($('#game-canvas'), $('#game-score'), { pad, padFire });
}
function closeGame() {
  if (!stopGame) return;
  stopGame(); stopGame = null;
  $('#game-stage').classList.remove('open');
  if (started) controls.setEnabled(true);
}
$('#game-close').addEventListener('click', closeGame);

// ---------- 双人房间 ----------
function roomLog(m) { say(m); $('#room-status').textContent = m; }
function joinRoom(code) {
  const sig = $('#signal-input').value.trim() || undefined;
  const c = net.joinRoom(code, sig);
  $('#room-code').textContent = c;
  $('#room-input').value = c;
  $('#room-btn .dot').classList.remove('off');
}
$('#room-create').addEventListener('click', () => joinRoom(makeRoomCode()));
$('#room-join').addEventListener('click', () => joinRoom($('#room-input').value || makeRoomCode()));
$('#room-btn').onclick = () => openPanel('room-panel');
$('#lib-btn').onclick = $('#nav-lib').onclick = () => { renderLib(); openPanel('lib-panel'); };

// ---------- 音乐 ----------
song.volume = .72;
function toggleMusic() {
  muted = !song.paused;
  if (muted) song.pause();
  else song.play().catch(() => {});
}
function musicState() {
  const playing = !song.paused;
  $('#music').setAttribute('aria-pressed', String(playing));
  $('#music span').textContent = playing ? '音乐开' : '听音乐';
}
song.onpause = song.onplaying = musicState;
$('#music').onclick = toggleMusic;

// ---------- 启动 ----------
async function boot() {
  try {
    world = await createWorld($('#scene'));
    $('#load-state').textContent = '✦ 星光已汇聚，可以开启周流世界';
  } catch (err) {
    $('#load-state').textContent = '加载失败：' + err.message;
    console.error(err);
    return;
  }
  net = createNet(roomLog);
  const nowSec = () => performance.now() / 1000;
  controls = createControls(world.camera, $('#scene'), world.terrainH, {
    onInteract: () => {
      if (!started || activePanel || stopGame) return;
      const b = world.getNearbyBooth(controls.state.x, controls.state.z);
      if (!b) return;
      if (b.game === 'library') { renderLib(); openPanel('lib-panel'); }
      else if (b.game === 'room') openPanel('room-panel');
      else { const g = PLAYABLE.find(x => x.id === b.game); if (g) launchGame(g); }
    },
    onLibrary: () => { if (started && !stopGame) { renderLib(); activePanel === 'lib-panel' ? closePanel() : openPanel('lib-panel'); } },
    onRoom: () => { if (started && !stopGame) openPanel('room-panel'); },
    onMusic: () => { if (started) toggleMusic(); },
    onShape: i => { if (!started) return; if (i < 0) setShape(currentShape + (i === -1 ? -1 : 1), nowSec()); else setShape(i, nowSec()); },
    onGamepad: name => {
      $('#pad-btn .dot').classList.toggle('off', !name);
      if (name) $('#pad-btn').title = '手柄已连接：' + name;
    },
    onLock: locked => { if (locked) $('#hint').classList.add('hidden'); }
  });

  shapeBtns.forEach((b, i) => b.onclick = () => { if (started) setShape(i, nowSec()); });
  pauseBtn.onclick = () => {
    auto = !auto;
    pauseBtn.classList.toggle('still', !auto);
    pauseBtn.title = auto ? '暂停轮播' : '继续轮播';
  };
  $('#open').onclick = () => {
    if (!started) {
      started = true;
      card.classList.add('fade');
      setTimeout(() => card.classList.add('hidden'), 900);
      hud.classList.add('show');
      controls.setEnabled(true);
      song.play().catch(() => {});
      setShape(0, nowSec());
      $('#hint').classList.remove('hidden');
      setTimeout(() => $('#hint').classList.add('hidden'), 5200);
    }
  };

  renderLib();
  let prev = performance.now(), netTimer = 0;
  function frame(ms) {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (ms - prev) / 1000); prev = ms;
    const t = ms / 1000;
    const p = controls.update(dt);
    if (started) {
      if (!activePanel && !stopGame) {
        alive += dt;
        if (auto && t - lastAction > 10.0) setShape(currentShape + 1, t);
        const b = world.getNearbyBooth(p.x, p.z);
        const prompt = $('#prompt');
        if (b) { prompt.textContent = `按 E 进入「${b.title}」`; prompt.classList.add('visible'); }
        else prompt.classList.remove('visible');
        highlight(clamp(Math.floor((t * 1.1) % CODE_LINES.length), 0, CODE_LINES.length - 1));
      } else $('#prompt').classList.remove('visible');
      netTimer += dt;
      if (netTimer > .08 && net?.code) { net.sendState({ x: p.x, z: p.z, yaw: p.yaw }); netTimer = 0; }
    }
    world.update(dt, t, p, net?.peerState);
    world.renderer.render(world.scene, world.camera);
  }
  requestAnimationFrame(frame);
}
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

addEventListener('keydown', e => {
  if (e.key === 'Escape' && stopGame) closeGame();
  else if (e.key === 'Escape' && activePanel) closePanel();
});
boot();
