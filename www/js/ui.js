const UI = {
  booted: false, roomTimer: null,
  screens: ['scr-boot', 'scr-home', 'scr-room', 'scr-game', 'scr-shop', 'scr-admin'],

  show(id) {
    this.screens.forEach(s => document.getElementById(s).classList.toggle('active', s === id));
  },

  msg(el, text) { document.getElementById(el).textContent = text || ''; },

  boot() {
    if (this.booted) return;
    this.booted = true;
    Game.boot();
    Net.init();

    document.getElementById('btn-signup').addEventListener('click', () => this.auth(true));
    document.getElementById('btn-login').addEventListener('click', () => this.auth(false));
    document.getElementById('btn-offline').addEventListener('click', () => this.practice());
    document.getElementById('btn-practice').addEventListener('click', () => this.practice());
    document.getElementById('btn-adminlogin').addEventListener('click', () => this.adminLogin());
    document.getElementById('btn-logout').addEventListener('click', () => this.logout());
    document.getElementById('btn-create').addEventListener('click', () => this.createRoom());
    document.getElementById('btn-join').addEventListener('click', () => this.joinRoom());
    document.getElementById('btn-leave').addEventListener('click', () => this.leaveRoom());
    document.getElementById('btn-start').addEventListener('click', () => this.startMatch());
    document.getElementById('btn-shop').addEventListener('click', () => this.openShop());
    document.getElementById('btn-shop-back').addEventListener('click', () => this.show('scr-home'));
    document.getElementById('btn-admin').addEventListener('click', () => this.show('scr-admin'));
    document.getElementById('btn-admin-back').addEventListener('click', () => this.show('scr-home'));
    document.getElementById('btn-adm-load').addEventListener('click', () => this.adminLoad());

    Net.handlers.meta = m => this.onMeta(m);
    Net.handlers.players = p => this.renderPlayers(p);
    Net.handlers.live = () => { Game.onLive(); this.renderStatusList(); };
    Net.handlers.self = d => Game.onSelf(d);

    Net.resume().then(p => { if (p) this.enterHome(); }).catch(() => {});
  },

  async auth(isSignup) {
    const name = document.getElementById('in-user').value.trim();
    const pin = document.getElementById('in-pin').value.trim();
    this.msg('boot-msg', '');
    try {
      if (isSignup) await Net.signup(name, pin);
      else await Net.login(name, pin);
      this.enterHome();
    } catch (e) { this.msg('boot-msg', e.message || String(e)); }
  },

  enterHome() {
    document.getElementById('home-name').textContent = Net.profile.username;
    document.getElementById('home-coins').textContent = (Net.profile.coins || 0) + ' credits';
    document.getElementById('btn-admin').classList.toggle('hidden', !Net.isAdmin);
    this.show('scr-home');
  },

  logout() {
    localStorage.removeItem('lw_uid');
    localStorage.removeItem('lw_pin');
    Net.uid = null; Net.profile = null; Net.isAdmin = false;
    this.show('scr-boot');
  },

  practice() {
    Game.isHost = true;
    this.show('scr-game');
    setTimeout(() => Game.start('bot'), 60);
  },

  async createRoom() {
    this.msg('home-msg', '');
    try {
      const code = await Net.createRoom();
      Game.isHost = true;
      document.getElementById('room-code').textContent = code;
      document.getElementById('btn-start').classList.remove('hidden');
      this.show('scr-room');
      this.startRoomPoll();
    } catch (e) { this.msg('home-msg', e.message || String(e)); }
  },

  async joinRoom() {
    this.msg('home-msg', '');
    try {
      const code = await Net.joinRoom(document.getElementById('in-code').value);
      Game.isHost = false;
      document.getElementById('room-code').textContent = code;
      document.getElementById('btn-start').classList.add('hidden');
      this.show('scr-room');
      this.startRoomPoll();
    } catch (e) { this.msg('home-msg', e.message || String(e)); }
  },

  startRoomPoll() {
    if (this.roomTimer) clearInterval(this.roomTimer);
    this.roomTimer = setInterval(() => this.renderStatusList(), 1000);
  },

  stopRoomPoll() {
    if (this.roomTimer) clearInterval(this.roomTimer);
    this.roomTimer = null;
  },

  async leaveRoom() {
    this.stopRoomPoll();
    await Net.leaveRoom();
    this.show('scr-home');
  },

  statusOf(uid) {
    const d = Net.live && Net.live[uid];
    if (!d || !d.t) return 'waiting';
    const age = Date.now() - d.t;
    if (age > CONFIG.presence.offlineMs) return 'offline';
    if (age > CONFIG.presence.lagMs) return 'lag';
    if (!d.moving) return 'idle';
    return 'active';
  },

  renderPlayers(players) {
    Net.roomPlayers = players;
    document.getElementById('room-count').textContent = Object.keys(players).length + '/' + CONFIG.maxPlayers;
    this.renderStatusList();
    if (Game.isHost) document.getElementById('btn-start').classList.toggle('hidden', Object.keys(players).length < 1);
  },

  renderStatusList() {
    const players = Net.roomPlayers || {};
    const list = document.getElementById('room-list');
    const keys = Object.keys(players);
    list.innerHTML = keys.map(k => {
      const st = this.statusOf(k);
      const label = { active: 'PLAYING', idle: 'IDLE', offline: 'OFFLINE', lag: 'LAG', waiting: 'JOINED' }[st] || st;
      return '<div class="prow"><span>' + players[k].name + '</span>' +
        '<span class="st ' + st + '">' + label + '</span></div>';
    }).join('');
  },

  onMeta(m) {
    if (m.state === 'live' && !document.getElementById('scr-game').classList.contains('active')) {
      this.stopRoomPoll();
      this.show('scr-game');
      setTimeout(() => Game.start('online'), 60);
    }
  },

  startMatch() { Net.setMeta({ state: 'live', round: 1, scoreA: 0, scoreB: 0 }); },

  quitGame() {
    const wasOnline = Game.mode === 'online';
    Game.stop();
    if (wasOnline) {
      Net.setMeta({ state: 'lobby' });
      this.show('scr-room');
      this.startRoomPoll();
    } else this.show('scr-home');
  },

  openShop() { this.renderShop(); this.show('scr-shop'); },

  renderShop() {
    const owned = (Net.profile && Net.profile.skins) || {};
    const on = Net.equippedSkin();
    document.getElementById('shop-list').innerHTML = CONFIG.skins.map(s => {
      const has = !!owned[s.id];
      const cur = on === s.id;
      return '<div class="skin ' + (has ? 'owned' : '') + ' ' + (cur ? 'equipped' : '') + '">' +
        '<div class="nm" style="color:' + s.beam + '">' + s.name + '</div>' +
        '<div class="rar" style="color:' + RARITY_COLOR[s.rarity] + '">' + s.rarity + '</div>' +
        (has ? '<button data-s="' + s.id + '">' + (cur ? 'Equipped' : 'Equip') + '</button>'
             : '<button disabled>Admin grant</button>') +
        '</div>';
    }).join('');
    document.querySelectorAll('#shop-list button[data-s]').forEach(b => b.addEventListener('click', async () => {
      await Net.equip(b.dataset.s);
      await Net.refreshProfile();
      this.renderShop();
    }));
  },

  adminLogin() {
    const id = prompt('Admin ID');
    if (id === null) return;
    const pin = prompt('Admin PIN');
    if (Net.adminLogin(id.trim(), pin.trim())) {
      this.enterHome();
      this.show('scr-admin');
    } else alert('Galat admin credentials');
  },

  async adminLoad() {
    const name = document.getElementById('adm-user').value.trim();
    const p = await Net.adminLookup(name);
    const info = document.getElementById('adm-info');
    const wrap = document.getElementById('adm-skins');
    if (!p) { info.textContent = 'Player nahi mila'; wrap.innerHTML = ''; return; }
    this.admTarget = p.username;
    info.textContent = p.username + ' \u00B7 ' + (p.coins || 0) + ' credits \u00B7 ' + (p.banned ? 'BANNED' : 'active');
    wrap.innerHTML = CONFIG.skins.map(s => {
      const has = !!(p.skins && p.skins[s.id]);
      return '<div class="skin ' + (has ? 'owned' : '') + '">' +
        '<div class="nm" style="color:' + s.beam + '">' + s.name + '</div>' +
        '<div class="rar" style="color:' + RARITY_COLOR[s.rarity] + '">' + s.rarity + '</div>' +
        '<button data-a="' + s.id + '" data-on="' + has + '">' + (has ? 'Revoke' : 'Grant') + '</button>' +
        '</div>';
    }).join('') +
      '<div class="skin"><div class="nm">Coins</div><button data-coin="100">+100</button>' +
      '<button data-ban="1">' + (p.banned ? 'Unban' : 'Ban') + '</button></div>';

    wrap.querySelectorAll('button[data-a]').forEach(b => b.addEventListener('click', async () => {
      if (b.dataset.on === 'true') await Net.adminRevoke(this.admTarget, b.dataset.a);
      else await Net.adminGrant(this.admTarget, b.dataset.a);
      this.adminLoad();
    }));
    wrap.querySelectorAll('button[data-coin]').forEach(b => b.addEventListener('click', async () => {
      await Net.adminCoins(this.admTarget, Number(b.dataset.coin));
      this.adminLoad();
    }));
    wrap.querySelectorAll('button[data-ban]').forEach(b => b.addEventListener('click', async () => {
      await Net.adminBan(this.admTarget, !p.banned);
      this.adminLoad();
    }));
  }
};

window.addEventListener('load', () => UI.boot());
