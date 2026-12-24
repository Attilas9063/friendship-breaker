// 建立連線、傳送訊息、斷線偵測。用 PeerJS（WebRTC）讓玩家直接互連。
// 網址加 ?local=1 時改用「同一台電腦的分頁」互連（BroadcastChannel），測試用，不需要網路。
const Net = {
  PREFIX: 'friendship-breaker-room-lite-',
  PEERJS: 'js/lib/peerjs.min.js', // PeerJS 1.5.4（MIT），放在專案裡，不依賴外部 CDN
  BEAT_MS: 2000, DEAD_MS: 9000, // 心跳間隔；超過這麼久沒收到任何訊息就當作斷線
  local: new URLSearchParams(location.search).has('local'),
  peer: null, bc: null, conns: new Set(), beat: 0,

  newCode() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; return Array.from({ length: 5 }, () => A[Math.floor(Math.random() * A.length)]).join(''); },
  loadLib() {
    if (window.Peer) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = Net.PEERJS; s.onload = res; s.onerror = () => rej(new Error('連線元件載入失敗，請檢查網路'));
      document.head.append(s);
    });
  },

  // 包一層連線：send(obj)、onData、onClose；有心跳，斷線只通知一次
  wrap(sendRaw, closeRaw) {
    const c = {
      open: true, last: Date.now(), onData: () => {}, onClose: () => {},
      send(o) { if (c.open) try { sendRaw(o); } catch (e) {} },
      recv(o) { c.last = Date.now(); if (o && o.t === 'ping') return; c.onData(o); },
      close(silent) { if (!c.open) return; c.open = false; Net.conns.delete(c); try { closeRaw(); } catch (e) {} if (!silent) c.onClose(); },
    };
    Net.conns.add(c);
    if (!Net.beat) Net.beat = setInterval(() => Net.conns.forEach(x => { x.send({ t: 'ping' }); if (Date.now() - x.last > Net.DEAD_MS) x.close(); }), Net.BEAT_MS);
    return c;
  },

  // 房主：開房，每有一個人連進來就呼叫 onConn(conn)
  async host(onConn) {
    Net.shutdown();
    if (Net.local) {
      const code = Net.newCode(), bc = (Net.bc = new BroadcastChannel('fblite-local')), map = {};
      bc.onmessage = ({ data: m }) => {
        if (m.code !== code || m.to !== 'host') return;
        if (m.type === 'hello') {
          const c = Net.wrap(o => bc.postMessage({ code, to: m.from, type: 'data', data: o }), () => bc.postMessage({ code, to: m.from, type: 'bye' }));
          map[m.from] = c; bc.postMessage({ code, to: m.from, type: 'welcome' }); onConn(c);
        } else if (map[m.from]) { if (m.type === 'data') map[m.from].recv(m.data); else map[m.from].close(); }
      };
      return code;
    }
    await Net.loadLib();
    for (let i = 0; i < 5; i++) {
      const code = Net.newCode();
      try {
        await new Promise((res, rej) => {
          const p = new Peer(Net.PREFIX + code);
          p.on('open', () => { Net.peer = p; res(); });
          p.on('error', e => { if (Net.peer !== p) { p.destroy(); rej(e); } });
          p.on('connection', dc => dc.on('open', () => {
            const c = Net.wrap(o => dc.send(o), () => dc.close());
            dc.on('data', o => c.recv(o)); dc.on('close', () => c.close());
            onConn(c);
          }));
          p.on('disconnected', () => { if (Net.peer === p) p.reconnect(); }); // 只是和配對服務斷開，已建立的連線不受影響
        });
        return code;
      } catch (e) { if (e.type !== 'unavailable-id') throw Net.err(e); }
    }
    throw new Error('開房失敗，請再試一次');
  },

  // 加入：連到房主
  async join(code) {
    Net.shutdown();
    code = code.toUpperCase();
    if (Net.local) {
      const me = Math.random().toString(36).slice(2), bc = (Net.bc = new BroadcastChannel('fblite-local'));
      return new Promise((res, rej) => {
        let c = null;
        const to = setTimeout(() => { if (!c) { bc.close(); rej(new Error('找不到這個房間')); } }, 3000);
        bc.onmessage = ({ data: m }) => {
          if (m.code !== code || m.to !== me) return;
          if (m.type === 'welcome') { clearTimeout(to); c = Net.wrap(o => bc.postMessage({ code, from: me, to: 'host', type: 'data', data: o }), () => bc.postMessage({ code, from: me, to: 'host', type: 'bye' })); res(c); }
          else if (c) { if (m.type === 'data') c.recv(m.data); else c.close(); }
        };
        bc.postMessage({ code, from: me, to: 'host', type: 'hello' });
      });
    }
    await Net.loadLib();
    return new Promise((res, rej) => {
      const p = (Net.peer = new Peer());
      let c = null;
      const fail = e => { if (!c) { rej(Net.err(e)); } };
      const to = setTimeout(() => fail({ type: 'timeout' }), 15000);
      p.on('error', fail);
      p.on('open', () => {
        const dc = p.connect(Net.PREFIX + code, { reliable: true });
        dc.on('open', () => {
          clearTimeout(to);
          c = Net.wrap(o => dc.send(o), () => dc.close());
          dc.on('data', o => c.recv(o)); dc.on('close', () => c.close());
          res(c);
        });
      });
    });
  },

  err(e) {
    const m = { 'peer-unavailable': '找不到這個房間（房號錯誤，或房主已關閉）', network: '連不上配對服務，請檢查網路', timeout: '連線逾時；可能是網路擋住了直接連線', 'browser-incompatible': '這個瀏覽器不支援連線' }[e && e.type];
    return new Error(m || (e && e.message) || '連線失敗');
  },
  shutdown() {
    [...Net.conns].forEach(c => c.close(true));
    if (Net.peer) { const p = Net.peer; Net.peer = null; p.destroy(); }
    if (Net.bc) { Net.bc.close(); Net.bc = null; }
  },
};
