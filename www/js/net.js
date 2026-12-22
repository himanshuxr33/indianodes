const Net = {
  db: null, uid: null, profile: null, room: null, live: {}, isAdmin: false, ready: false,
  roomPlayers: {},
  handlers: { meta: null, players: null, live: null, self: null },

  init() {
    if (!CONFIG.firebase.databaseURL || CONFIG.firebase.databaseURL.indexOf('PASTE') >= 0) return false;
    try {
      firebase.initializeApp(CONFIG.firebase);
      this.db = firebase.database();
      this.ready = true;
      return true;
    } catch (e) { return false; }
  },

  hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); },
  slug(u) { return String(u || '').toLowerCase().replace(/[^a-z0-9_]/g, ''); },

  async signup(name, pin) {
    if (!this.ready) throw new Error('Firebase config missing in js/config.js');
    const u = String(name || '').trim();
    const s = this.slug(u);
    if (s.length < 3) throw new Error('Username kam se kam 3 characters');
    if (!/^\d{4,6}$/.test(pin)) throw new Error('PIN 4-6 digits ka hona chahiye');
    const ref = this.db.ref('users/' + s);
    const snap = await ref.get();
    if (snap.exists()) throw new Error('Username already taken');
    await ref.set({ username: u, pinHash: this.hash(pin), coins: 0, skins: { starter: true }, equipped: {}, banned: false, createdAt: Date.now() });
    this.uid = s;
    this.profile = (await ref.get()).val();
    localStorage.setItem('lw_uid', s);
    localStorage.setItem('lw_pin', pin);
    return this.profile;
  },

  async login(name, pin) {
    if (!this.ready) throw new Error('Firebase config missing in js/config.js');
    const s = this.slug(name);
    const snap = await this.db.ref('users/' + s).get();
    if (!snap.exists()) throw new Error('Account nahi mila');
    const p = snap.val();
    if (p.pinHash !== this.hash(pin)) throw new Error('Galat PIN');
    if (p.banned) throw new Error('Account banned hai');
    this.uid = s;
    this.profile = p;
    localStorage.setItem('lw_uid', s);
    localStorage.setItem('lw_pin', pin);
    return p;
  },

  async resume() {
    const s = localStorage.getItem('lw_uid');
    const pin = localStorage.getItem('lw_pin');
    if (!s || !pin || !this.ready) return null;
    try { return await this.login(s, pin); } catch (e) { return null; }
  },

  async refreshProfile() {
    if (!this.uid) return;
    const snap = await this.db.ref('users/' + this.uid).get();
    this.profile = snap.val() || this.profile;
  },

  equip(gunId, skinId) {
    this.profile.equipped = this.profile.equipped || {};
    this.profile.equipped[gunId] = skinId;
    return this.db.ref('users/' + this.uid + '/equipped/' + gunId).set(skinId);
  },

  equippedSkin(gunId) {
    const eq = (this.profile && this.profile.equipped) || {};
    return skinById(eq[gunId] || 'starter').id;
  },

  randCode() {
    const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 4; i++) s += a[Math.floor(Math.random() * a.length)];
    return s;
  },

  async createRoom() {
    if (!this.ready) throw new Error('Firebase config missing');
    const code = this.randCode();
    await this.db.ref('rooms/' + code).set({ host: this.uid, state: 'lobby', round: 1, scoreA: 0, scoreB: 0, createdAt: Date.now() });
    await this.joinRoom(code);
    return code;
  },

  async joinRoom(codeRaw) {
    const code = String(codeRaw || '').toUpperCase().trim();
    if (code.length !== 4) throw new Error('4-letter room code daalo');
    const snap = await this.db.ref('rooms/' + code).get();
    if (!snap.exists()) throw new Error('Room nahi mila');
    const r = snap.val();
    const players = r.players || {};
    if (Object.keys(players).length >= CONFIG.maxPlayers) throw new Error('Room full hai');

    this.room = code;
    const team = Object.keys(players).length % 2 === 0 ? 'A' : 'B';
    const pref = this.db.ref('rooms/' + code + '/players/' + this.uid);
    await pref.set({ name: this.profile.username, team, ready: true, skin: this.equippedSkin('pistol') });
    pref.onDisconnect().remove();
    this.db.ref('rooms/' + code + '/live/' + this.uid).onDisconnect().remove();

    this.db.ref('rooms/' + code + '/state').on('value', s => this.handlers.meta && this.handlers.meta({ state: s.val() }));
    this.db.ref('rooms/' + code + '/round').on('value', s => this.handlers.meta && this.handlers.meta({ round: s.val() }));
    this.db.ref('rooms/' + code + '/scoreA').on('value', s => this.handlers.meta && this.handlers.meta({ scoreA: s.val() || 0 }));
    this.db.ref('rooms/' + code + '/scoreB').on('value', s => this.handlers.meta && this.handlers.meta({ scoreB: s.val() || 0 }));
    this.db.ref('rooms/' + code + '/players').on('value', s => this.handlers.players && this.handlers.players(s.val() || {}));
    this.db.ref('rooms/' + code + '/live').on('value', s => {
      this.live = s.val() || {};
      if (this.handlers.live) this.handlers.live(this.live);
      if (this.handlers.self && this.live[this.uid]) this.handlers.self(this.live[this.uid]);
    });
    return code;
  },

  async leaveRoom() {
    if (!this.room) return;
    const r = this.room;
    this.room = null;
    try {
      await this.db.ref('rooms/' + r + '/players/' + this.uid).remove();
      await this.db.ref('rooms/' + r + '/live/' + this.uid).remove();
    } catch (e) {}
    this.db.ref('rooms/' + r).off();
  },

  async pushLive(patch) {
    if (!this.room || !this.uid) return;
    try { await this.db.ref('rooms/' + this.room + '/live/' + this.uid).update(patch); } catch (e) {}
  },

  async setMeta(patch) {
    if (!this.room) return;
    try { await this.db.ref('rooms/' + this.room).update(patch); } catch (e) {}
  },

  async damage(targetUid, dmg, killerName, targetName) {
    if (!this.room) return;
    const ref = this.db.ref('rooms/' + this.room + '/live/' + targetUid + '/hp');
    const res = await ref.transaction(hp => Math.max(0, (hp === null ? 100 : hp) - dmg));
    const left = res.snapshot.val();
    if (left <= 0) {
      await this.db.ref('rooms/' + this.room + '/live/' + targetUid).update({ alive: false, hp: 0 });
      const kref = this.db.ref('rooms/' + this.room + '/live/' + this.uid + '/kills');
      await kref.transaction(k => (k || 0) + 1);
      this.feed(killerName + '  \u27F6  ' + targetName);
    }
  },

  feed(text) {
    if (!this.room) return;
    this.db.ref('rooms/' + this.room + '/feed').push({ text, at: Date.now() });
    this.db.ref('rooms/' + this.room + '/feed').once('value', s => {
      const all = s.val() || {};
      const keys = Object.keys(all);
      if (keys.length > 24) keys.slice(0, keys.length - 24).forEach(k => this.db.ref('rooms/' + this.room + '/feed/' + k).remove());
    });
  },

  adminLogin(id, pin) {
    this.isAdmin = id === CONFIG.admin.id && pin === CONFIG.admin.pin;
    return this.isAdmin;
  },

  async adminLookup(username) {
    const snap = await this.db.ref('users/' + this.slug(username)).get();
    return snap.exists() ? snap.val() : null;
  },

  async adminGrant(username, skinId) {
    await this.db.ref('users/' + this.slug(username) + '/skins/' + skinId).set(true);
  },

  async adminRevoke(username, skinId) {
    await this.db.ref('users/' + this.slug(username) + '/skins/' + skinId).remove();
  },

  async adminCoins(username, n) {
    await this.db.ref('users/' + this.slug(username) + '/coins').transaction(c => Math.max(0, (c || 0) + n));
  },

  async adminBan(username, on) {
    await this.db.ref('users/' + this.slug(username) + '/banned').set(!!on);
  }
};
