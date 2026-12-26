// 键鼠 + 标准手柄统一输入层
export function createControls(camera, dom, terrainH, cb) {
  const state = { x: 0, z: 13.0, y: 0, yaw: 0, pitch: 0.13, vy: 0, jumpY: 0, sprint: false, locked: false };
  const keys = new Set();
  let gpPrev = {}, gpConnected = false, enabled = true;

  const eye = 1.72;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  dom.addEventListener('click', () => {
    if (!enabled || document.pointerLockElement === dom) return;
    dom.requestPointerLock?.();
  });
  document.addEventListener('pointerlockchange', () => {
    state.locked = document.pointerLockElement === dom;
    cb.onLock?.(state.locked);
  });
  document.addEventListener('mousemove', e => {
    if (!state.locked || !enabled) return;
    state.yaw -= e.movementX * .0022;
    state.pitch = clamp(state.pitch - e.movementY * .0022, -1.15, 1.15);
  });

  addEventListener('keydown', e => {
    if (!enabled) return;
    const k = e.key.toLowerCase();
    keys.add(k);
    if (k === ' ' && e.target.tagName !== 'BUTTON') e.preventDefault();
    if (k === 'e') cb.onInteract?.();
    if (k === 'g') cb.onLibrary?.();
    if (k === 'r') cb.onRoom?.();
    if (k === 'm') cb.onMusic?.();
    if (k >= '1' && k <= '7') cb.onShape?.(+k - 1);
  });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());

  function pressed(gp, idx) { return !!(gp.buttons[idx] && gp.buttons[idx].pressed); }

  function pollPad(dt) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = [...pads].find(p => p && p.connected);
    if (!!gp !== gpConnected) {
      gpConnected = !!gp;
      cb.onGamepad?.(gpConnected ? (gp.id || '已连接手柄') : null);
    }
    if (!gp || !enabled) return { mx: 0, mz: 0, sprint: false, jump: false };
    const dz = v => Math.abs(v) < .15 ? 0 : v;
    const mx = dz(gp.axes[0] || 0), my = dz(gp.axes[1] || 0);
    const lx = dz(gp.axes[2] || 0), ly = dz(gp.axes[3] || 0);
    state.yaw -= lx * 2.0 * dt;
    state.pitch = clamp(state.pitch - ly * 1.5 * dt, -1.15, 1.15);
    if (pressed(gp, 0) && state.jumpY <= 0.001) state.vy = 7.2;
    if (pressed(gp, 10)) cb.onShape?.(-1);
    if (pressed(gp, 11)) cb.onShape?.(-2);
    if (pressed(gp, 2) && !gpPrev.x) cb.onInteract?.(); gpPrev.x = pressed(gp, 2);
    if (pressed(gp, 9) && !gpPrev.start) cb.onLibrary?.(); gpPrev.start = pressed(gp, 9);
    if (pressed(gp, 3) && !gpPrev.y) cb.onRoom?.(); gpPrev.y = pressed(gp, 3);
    if (pressed(gp, 1) && !gpPrev.b) cb.onMusic?.(); gpPrev.b = pressed(gp, 1);
    return { mx, mz: my, sprint: pressed(gp, 6) || pressed(gp, 7) };
  }

  function update(dt) {
    if (!enabled) return state;
    const pad = pollPad(dt);
    const fw = (keys.has('w') || keys.has('arrowup') ? -1 : 0) + (keys.has('s') || keys.has('arrowdown') ? 1 : 0) + pad.mz;
    const side = (keys.has('d') || keys.has('arrowright') ? 1 : 0) + (keys.has('a') || keys.has('arrowleft') ? -1 : 0) + pad.mx;
    const sprint = keys.has('shift') || pad.sprint;
    const speed = sprint ? 10.5 : 6.2;
    const len = Math.hypot(fw, side) || 1;
    const f = fw / Math.max(1, len), s = side / Math.max(1, len);
    const sin = Math.sin(state.yaw), cos = Math.cos(state.yaw);
    state.x += (-f * sin + s * cos) * speed * dt;
    state.z += (-f * cos - s * sin) * speed * dt;
    const r = Math.hypot(state.x, state.z);
    if (r > 58) { state.x *= 58 / r; state.z *= 58 / r; }
    state.sprint = sprint;
    if (keys.has(' ') && state.jumpY <= 0.001) state.vy = 7.2;
    state.vy -= 18 * dt;
    state.jumpY = Math.max(0, state.jumpY + state.vy * dt);
    if (state.jumpY === 0) state.vy = 0;
    state.y = terrainH(state.x, state.z) + eye + state.jumpY;
    camera.position.set(state.x, state.y, state.z);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = state.yaw;
    camera.rotation.x = state.pitch;
    return state;
  }
  return {
    state, update,
    setEnabled(v) { enabled = v; if (!v && document.pointerLockElement === dom) document.exitPointerLock?.(); },
    isEnabled: () => enabled,
    teleport(x, z) { state.x = x; state.z = z; state.jumpY = 0; state.vy = 0; }
  };
}
