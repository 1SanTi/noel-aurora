// 双人联机层：默认 BroadcastChannel 本机双标签页演示；配置信令地址后自动升级为 WebRTC 异地联机
const ROOMS = 'zhouliu-odyssey-rooms';

export function makeRoomCode() {
  const s = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return 'ZHOU-' + Array.from({ length: 4 }, () => s[Math.floor(Math.random() * s.length)]).join('');
}

export function createNet(log) {
  let bc = null, ws = null, pc = null, dc = null, code = '', peerState = null;
  const say = m => log?.(m);

  function broadcast(msg) {
    if (bc) bc.postMessage({ ...msg, room: code });
    if (dc && dc.readyState === 'open') dc.send(JSON.stringify(msg));
  }

  function joinRoom(nextCode, signalUrl) {
    leaveRoom();
    code = (nextCode || makeRoomCode()).trim().toUpperCase();
    say(`[房间 ${code}] 已创建/加入`);

    // 本机双标签页：同房间码即时互通，零服务器即可验证双人同世界
    if ('BroadcastChannel' in window) {
      bc = new BroadcastChannel(ROOMS + ':' + code);
      bc.onmessage = e => {
        const m = e.data;
        if (m.room !== code) return;
        if (m.type === 'state') peerState = m.state;
        if (m.type === 'hello') say('[本机] 检测到周周的窗口已加入 ✦');
        if (m.type === 'event') log?.(`[事件] ${m.text}`);
      };
      bc.postMessage({ room: code, type: 'hello' });
    }

    // 异地联机：需要信令服务器（WebSocket），随后建立 WebRTC DataChannel
    if (signalUrl) {
      try {
        ws = new WebSocket(signalUrl);
        ws.onopen = () => {
          ws.send(JSON.stringify({ type: 'join', room: code }));
          say('[联机] 信令已连接，等待另一位玩家…');
        };
        ws.onmessage = async e => {
          const m = JSON.parse(e.data);
          if (m.type === 'peer') {
            pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
            dc = pc.createDataChannel('odyssey');
            dc.onopen = () => say('[联机] 双人通道建立成功 ✦');
            dc.onmessage = ev => {
              const d = JSON.parse(ev.data);
              if (d.type === 'state') peerState = d.state;
              if (d.type === 'event') log?.(`[事件] ${d.text}`);
            };
            pc.onicecandidate = c => c.candidate && ws.send(JSON.stringify({ type: 'ice', room: code, candidate: c.candidate }));
            await pc.setRemoteDescription(new RTCSessionDescription(m.sdp));
            const ans = await pc.createAnswer();
            await pc.setLocalDescription(ans);
            ws.send(JSON.stringify({ type: 'answer', room: code, sdp: ans }));
          } else if (m.type === 'answer' && pc) {
            await pc.setRemoteDescription(new RTCSessionDescription(m.sdp));
          } else if (m.type === 'ice' && pc) {
            await pc.addIceCandidate(new RTCIceCandidate(m.candidate)).catch(() => {});
          }
        };
        ws.onerror = () => say('[联机] 信令不可用，已保留本机双人模式');
      } catch (err) { say('[联机] ' + err.message); }
    }
    return code;
  }

  function leaveRoom() {
    bc?.close(); bc = null;
    ws?.close(); ws = null;
    pc?.close(); pc = null;
    dc = null; peerState = null;
  }

  return {
    joinRoom, leaveRoom,
    get code() { return code; },
    get peerState() { return peerState; },
    sendState(state) { if (code) broadcast({ type: 'state', state }); },
    sendEvent(text) { if (code) broadcast({ type: 'event', text }); }
  };
}
