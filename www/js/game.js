const Game = {
  mode: 'idle', running: false, heading: 0, gps: null, camReady: false,
  hp: 100, alive: true, deadUntil: 0, ammo: {}, gunIdx: 0, lastShot: 0, reloading: false,
  bots: {}, feed: [], phase: 'live', round: 1, myKills: 0, scoreA: 0, scoreB: 0,
  team: 'A', isHost: false, roundEnds: 0, beams: [], fov: CONFIG.fov, autoTimer: null,

  el: {}, cv: null, ctx: null, W: 0, H: 0, raf: 0, syncT: 0, sound: null,

  boot() {
    this.el = {
      video: document.getElementById('cam'), cv: document.getElementById('cv'),
      hud: document.getElementById('hud'), dead: document.getElementById('dead'),
      deadTimer: document.getElementById('dead-timer'), roundEnd: document.getElementById('roundEnd'),
      reTitle: document.getElementById('re-title'), reScore: document.getElementById('re-score'),
      reNext: document.getElementById('re-next'), feed: document.getElementById('feed'),
      round: document.getElementById('hud-round'), time: document.getElementById('hud-time'),
      score: document.getElementById('hud-score'), hp: document.getElementById('hpbar'),
      hpNum: document.getElementById('hud-hp'), gun: document.getElementById('hud-gun'),
      ammo: document.getElementById('hud-ammo'), fallback: document.getElementById('cam-fallback')
    };
    this.cv = this.el.cv;
    this.ctx = this.cv.getContext('2d');

    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 200));
    window.addEventListener('deviceorientationabsolute', e => this.orient(e), true);
    window.addEventListener('deviceorientation', e => this.orient(e), true);

    const fireBtn = document.getElementById('btn-fire');
    const press = () => { if (this.gun().auto) this.startAuto(); else this.fire(); };
    fireBtn.addEventListener('touchstart', e => { e.preventDefault(); press(); }, { passive: false });
    fireBtn.addEventListener('mousedown', e => { e.preventDefault(); press(); });
    document.getElementById('btn-reload').addEventListener('click', () => this.reload());
    document.getElementById('btn-switch').addEventListener('click', () => this.swap());
    document.getElementById('btn-quit').addEventListener('click', () => UI.quitGame());
    this.el.hud.addEventListener('touchstart', e => { if (e.target === this.el.hud) this.fire(); });
  },

  gun() { return CONFIG.guns[this.gunIdx] || CONFIG.guns[0]; },
  skinBeam() { return skinById(Net.equippedSkin(this.gun().id)).beam; },

  orient(e) {
    let h = null;
    if (typeof e.webkitCompassHeading === 'number') h = e.webkitCompassHeading;
    else if (typeof e.alpha === 'number' && (e.absolute || e.webkitCompassAccuracy)) h = 360 - e.alpha;
    if (h !== null && isFinite(h)) this.heading = (h + 360) % 360;
  },

  async startCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      this.el.video.srcObject = stream;
      await this.el.video.play();
      this.camReady = true;
      this.el.fallback.classList.add('hidden');
    } catch (e) {
      this.camReady = false;
      this.el.fallback.classList.remove('hidden');
    }
  },

  startGps() {
    if (!navigator.geolocation) return;
    navigator.geolocation.watchPosition(
      p => { this.gps = { lat: p.coords.latitude, lng: p.coords.longitude }; },
      () => {}, { enableHighAccuracy: true, maximumAge: 2000, timeout: 12000 }
    );
  },

  startSound() {
    try { this.sound = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.sound = null; }
  },

  beep(freq, dur, vol) {
    if (!this.sound) return;
    try {
      const o = this.sound.createOscillator(), g = this.sound.createGain();
      o.frequency.value = freq; o.type = 'square';
      g.gain.value = vol;
      o.connect(g); g.connect(this.sound.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.001, this.sound.currentTime + dur);
      o.stop(this.sound.currentTime + dur);
    } catch (e) {}
  },

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.W = this.cv.clientWidth;
    this.H = this.cv.clientHeight;
    this.cv.width = Math.floor(this.W * dpr);
    this.cv.height = Math.floor(this.H * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  },

  resetAmmo() {
    this.ammo = {};
    CONFIG.guns.forEach(g => { this.ammo[g.id] = g.mag; });
  },

  start(mode) {
    this.mode = mode;
    this.running = true;
    this.phase = 'live';
    this.round = 1;
    this.myKills = 0;
    this.scoreA = 0; this.scoreB = 0;
    this.hp = 100;
    this.alive = true;
    this.gunIdx = 0;
    this.beams = [];
    this.feed = [];
    this.el.feed.innerHTML = '';
    this.resetAmmo();
    this.roundEnds = Date.now() + CONFIG.roundTimeMs;
    this.resize();
    this.startCamera();
    this.startGps();
    this.startSound();
    if (mode === 'bot') this.spawnBots();
    this.renderHud();
    this.loop();
  },

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    if (this.autoTimer) { clearInterval(this.autoTimer); this.autoTimer = null; }
    if (this.el.video && this.el.video.srcObject) {
      this.el.video.srcObject.getTracks().forEach(t => t.stop());
      this.el.video.srcObject = null;
    }
    this.camReady = false;
    this.bots = {};
  },

  spawnBots() {
    this.bots = {};
    for (let i = 0; i < 3; i++) {
      const id = 'bot' + i;
      this.bots[id] = {
        uid: id, name: 'BOT-' + (i + 1), hp: 100, alive: true, kills: 0,
        bearing: Math.random() * 360, distBase: 14 + Math.random() * 22,
        drift: (Math.random() - 0.5) * 6, seed: Math.random() * 100,
        skin: CONFIG.skins[Math.floor(Math.random() * CONFIG.skins.length)].id,
        nextShot: Date.now() + 2500 + Math.random() * 4000
      };
    }
  },

  rad(d) { return d * Math.PI / 180; },
  dist(a, b) {
    const R = 6371000, dLat = this.rad(b.lat - a.lat), dLng = this.rad(b.lng - a.lng);
    const la1 = this.rad(a.lat), la2 = this.rad(b.lat);
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  },
  bearing(a, b) {
    const la1 = this.rad(a.lat), la2 = this.rad(b.lat), dLng = this.rad(b.lng - a.lng);
    const y = Math.sin(dLng) * Math.cos(la2);
    const x = Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dLng);
    return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  },
  rel(a, b) { return ((a - b + 540) % 360) - 180; },

  enemies() {
    if (this.mode === 'bot') return this.bots;
    const out = {};
    for (const uid in Net.live) {
      if (uid === Net.uid) continue;
      const d = Net.live[uid];
      const p = (Net.roomPlayers && Net.roomPlayers[uid]) || {};
      out[uid] = {
        uid, name: p.name || 'Player', hp: d.hp === undefined ? 100 : d.hp,
        alive: d.alive !== false, kills: d.kills || 0,
        pos: (d.lat && d.lng) ? { lat: d.lat, lng: d.lng } : null,
        heading: d.h || 0, skin: p.skin || 'starter',
        fallback: (uid.charCodeAt(0) * 7) % 360
      };
    }
    return out;
  },

  project(e) {
    if (this.mode === 'bot') {
      e.relA = this.rel(e.bearing, this.heading);
      e.distA = Math.max(4, e.distBase + Math.sin(Date.now() / 800 + e.seed) * 2.5);
    } else if (this.gps && e.pos) {
      e.relA = this.rel(this.bearing(this.gps, e.pos), this.heading);
      e.distA = this.dist(this.gps, e.pos);
    } else {
      e.relA = this.rel(e.fallback || 0, this.heading);
      e.distA = 24;
    }
    return e;
  },

  fire() {
    if (!this.running || this.phase !== 'live' || !this.alive) return;
    const g = this.gun();
    const now = performance.now();
    if (this.reloading || now - this.lastShot < g.rate) return;
    if ((this.ammo[g.id] || 0) <= 0) { this.reload(); return; }

    this.lastShot = now;
    this.ammo[g.id]--;
    this.beep(g.id === 'sniper' ? 180 : 620, 0.06, 0.05);

    const list = this.enemies();
    let hitAny = false;
    for (const uid in list) {
      const e = this.project(list[uid]);
      if (!e.alive) continue;
      const cone = g.cone * CONFIG.hitConeScale;
      if (Math.abs(e.relA) <= cone && e.distA <= g.range) {
        this.beams.push({ t: now, rel: e.relA, dist: e.distA, color: this.skinBeam() });
        this.hitEnemy(e, g.dmg);
        hitAny = true;
      }
    }
    if (!hitAny) this.beams.push({ t: now, rel: (Math.random() - 0.5) * g.cone, dist: g.range, color: this.skinBeam(), miss: true });
    if (this.ammo[g.id] <= 0) this.reload();
    this.renderHud();
    if (navigator.vibrate) navigator.vibrate(hitAny ? 18 : 8);
  },

  startAuto() {
    if (this.autoTimer) clearInterval(this.autoTimer);
    this.fire();
    this.autoTimer = setInterval(() => {
      if (!this.running || !this.alive || this.phase !== 'live') return;
      this.fire();
    }, this.gun().rate);
  },

  hitEnemy(e, dmg) {
    if (this.mode === 'bot') {
      e.hp = Math.max(0, e.hp - dmg);
      if (e.hp <= 0 && e.alive) {
        e.alive = false;
        this.myKills++;
        this.pushFeed(Net.profile ? Net.profile.username : 'You', e.name);
        setTimeout(() => {
          e.hp = 100; e.alive = true;
          e.bearing = Math.random() * 360;
          e.distBase = 14 + Math.random() * 22;
        }, CONFIG.respawnMs);
      }
    } else {
      Net.damage(e.uid, dmg, Net.profile.username, e.name);
    }
  },

  reload() {
    const g = this.gun();
    if (this.reloading || this.ammo[g.id] >= g.mag) return;
    this.reloading = true;
    this.beep(300, 0.05, 0.04);
    this.renderHud();
    setTimeout(() => {
      this.reloading = false;
      this.ammo[g.id] = g.mag;
      this.renderHud();
    }, g.reload);
  },

  swap() {
    if (this.reloading) return;
    this.gunIdx = (this.gunIdx + 1) % CONFIG.guns.length;
    this.reloading = false;
    this.renderHud();
  },

  hurt(dmg) {
    if (!this.alive || this.phase !== 'live') return;
    this.hp = Math.max(0, this.hp - dmg);
    this.beep(140, 0.09, 0.06);
    if (navigator.vibrate) navigator.vibrate(40);
    this.renderHud();
    if (this.hp <= 0) this.die();
  },

  die() {
    if (!this.alive) return;
    this.alive = false;
    this.deadUntil = Date.now() + CONFIG.respawnMs;
    this.el.dead.classList.remove('hidden');
    if (this.mode === 'online') Net.pushLive({ alive: false, hp: 0 });
    this.beep(90, 0.3, 0.08);
  },

  respawn() {
    this.hp = 100;
    this.alive = true;
    this.resetAmmo();
    this.reloading = false;
    this.el.dead.classList.add('hidden');
    if (this.mode === 'online') Net.pushLive({ alive: true, hp: 100 });
    this.renderHud();
  },

  pushFeed(a, b) {
    this.feed.unshift(a + '  \u27F6  ' + b);
    this.feed = this.feed.slice(0, 5);
    this.el.feed.innerHTML = this.feed.map(t => '<div>' + t + '</div>').join('');
  },

  renderHud() {
    const g = this.gun();
    this.el.round.textContent = 'R' + this.round;
    this.el.gun.textContent = g.name.split(' ')[0];
    this.el.ammo.textContent = (this.ammo[g.id] || 0) + '/' + g.mag;
    this.el.hp.style.width = Math.max(0, this.hp) + '%';
    this.el.hpNum.textContent = Math.max(0, Math.round(this.hp));
    this.el.score.textContent = this.scoreA + ' : ' + this.scoreB;
  },

  endRound(winner) {
    if (this.phase !== 'live') return;
    this.phase = 'roundEnd';
    this.roundEnds = Date.now() + CONFIG.roundBreakMs;
    this.el.roundEnd.classList.remove('hidden');
    this.el.reTitle.textContent = winner === 'draw' ? 'DRAW' : 'ROUND ' + this.round + ' \u2014 TEAM ' + winner;
    this.el.reScore.textContent = this.scoreA + ' : ' + this.scoreB;
    this.el.reNext.textContent = 'Next round ' + Math.ceil(CONFIG.roundBreakMs / 1000) + 's me';
  },

  startNextRound() {
    this.round++;
    this.phase = 'live';
    this.scoreA = 0;
    this.scoreB = 0;
    this.myKills = 0;
    this.roundEnds = Date.now() + CONFIG.roundTimeMs;
    this.el.roundEnd.classList.add('hidden');
    this.hp = 100;
    this.alive = true;
    this.el.dead.classList.add('hidden');
    this.resetAmmo();
    this.renderHud();
    if (this.mode === 'online') Net.pushLive({ alive: true, hp: 100, kills: 0 });
  },

  loop() {
    if (!this.running) return;
    const now = Date.now();

    if (this.phase === 'live') {
      const left = Math.max(0, this.roundEnds - now);
      this.el.time.textContent = Math.floor(left / 60000) + ':' + String(Math.floor(left % 60000 / 1000)).padStart(2, '0');
      if (left <= 0) this.endRound('draw');
    }

    if (!this.alive && now >= this.deadUntil) this.respawn();
    if (!this.alive) this.el.deadTimer.textContent = Math.max(0, Math.ceil((this.deadUntil - now) / 1000));

    if (this.phase === 'roundEnd' && now >= this.roundEnds) this.startNextRound();

    this.updateBots(now);
    this.draw(now);

    if (this.mode === 'online' && now - this.syncT > 1000 / CONFIG.tickHz) {
      this.syncT = now;
      const g = this.gun();
      Net.pushLive({
        h: Math.round(this.heading), hp: this.hp, alive: this.alive,
        lat: this.gps ? this.gps.lat : null, lng: this.gps ? this.gps.lng : null,
        gun: g.id, skin: Net.equippedSkin(g.id), kills: this.myKills
      });
    }

    this.beams = this.beams.filter(b => now - b.t < 130);
    this.raf = requestAnimationFrame(() => this.loop());
  },

  updateBots(now) {
    if (this.mode !== 'bot') return;
    for (const id in this.bots) {
      const b = this.bots[id];
      if (!b.alive) continue;
      if (now > b.nextShot) {
        b.nextShot = now + 1800 + Math.random() * 3200;
        const off = Math.abs(this.rel(b.bearing, this.heading));
        if (this.alive && off < 22 && Math.random() < 0.6) this.hurt(9 + Math.random() * 9);
        this.beams.push({ t: now, rel: this.rel(b.bearing, this.heading), dist: 0, color: '#ff6b8a', incoming: true });
      }
    }
    if (this.phase === 'live' && this.myKills >= CONFIG.roundKills) this.endRound('A');
  },

  draw(now) {
    const c = this.ctx, W = this.W, H = this.H;
    c.clearRect(0, 0, W, H);

    const list = this.enemies();
    for (const uid in list) {
      const e = this.project(list[uid]);
      if (!e.alive) continue;
      if (Math.abs(e.relA) > this.fov / 2) continue;
      const x = W / 2 + (e.relA / (this.fov / 2)) * (W / 2);
      const scale = Math.max(0.45, Math.min(1.15, 30 / Math.max(6, e.distA)));
      const y = H * 0.52 - (1 - Math.min(1, e.distA / 90)) * H * 0.18;
      const s = 26 * scale;
      const tint = skinById(e.skin).tint;

      c.save();
      c.translate(x, y);
      c.strokeStyle = tint;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(-s / 2, -s); c.lineTo(-s / 2, -s * 0.45);
      c.moveTo(s / 2, -s); c.lineTo(s / 2, -s * 0.45);
      c.moveTo(0, s * 0.9); c.lineTo(0, s * 0.45);
      c.stroke();
      c.fillStyle = tint + '33';
      c.fillRect(-s / 2, -s * 0.45, s, s * 1.35);
      c.fillStyle = '#e8f1ff';
      c.font = '600 11px system-ui';
      c.textAlign = 'center';
      c.fillText(e.name, 0, -s - 8);
      c.fillStyle = '#0008';
      c.fillRect(-s / 2, -s - 4, s, 4);
      c.fillStyle = '#2ee6a8';
      c.fillRect(-s / 2, -s - 4, s * Math.max(0, e.hp) / 100, 4);
      c.fillStyle = '#7f93ad';
      c.font = '10px system-ui';
      c.fillText(Math.round(e.distA) + 'm', 0, s * 1.6);
      c.restore();
    }

    for (const b of this.beams) {
      const alpha = 1 - (now - b.t) / 130;
      const x = W / 2 + (b.rel / (this.fov / 2)) * (W / 2);
      const y = b.incoming ? H * 0.5 : H * 0.72 - Math.min(1, b.dist / 120) * H * 0.2;
      c.strokeStyle = b.color;
      c.globalAlpha = alpha;
      c.lineWidth = b.miss ? 1.5 : 2.5;
      c.beginPath();
      c.moveTo(b.incoming ? x : W / 2, b.incoming ? H * 0.55 : H * 0.95);
      c.lineTo(x, y);
      c.stroke();
      c.globalAlpha = 1;
    }

    c.strokeStyle = this.reloading ? '#ffb020' : '#39e6ff';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(W / 2, H / 2, this.reloading ? 14 : 10, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.moveTo(W / 2 - 20, H / 2); c.lineTo(W / 2 - 13, H / 2);
    c.moveTo(W / 2 + 13, H / 2); c.lineTo(W / 2 + 20, H / 2);
    c.moveTo(W / 2, H / 2 - 20); c.lineTo(W / 2, H / 2 - 13);
    c.moveTo(W / 2, H / 2 + 13); c.lineTo(W / 2, H / 2 + 20);
    c.stroke();

    if (!this.gps && this.mode === 'online') {
      c.fillStyle = '#7f93ad';
      c.font = '11px system-ui';
      c.textAlign = 'center';
      c.fillText('GPS off \u2014 distances approximate', W / 2, H * 0.3);
    }
  },

  onLive() {
    if (this.mode !== 'online') return;
    const all = Net.live || {};
    this.scoreA = 0; this.scoreB = 0;
    for (const uid in all) {
      const p = (Net.roomPlayers && Net.roomPlayers[uid]) || {};
      if (p.team === 'A') this.scoreA += all[uid].kills || 0;
      else this.scoreB += all[uid].kills || 0;
    }
    this.renderHud();
    if (this.isHost && this.phase === 'live' && (this.scoreA >= CONFIG.roundKills || this.scoreB >= CONFIG.roundKills)) {
      this.endRound(this.scoreA > this.scoreB ? 'A' : 'B');
    }
  },

  onSelf(d) {
    if (this.mode !== 'online') return;
    if (d.hp !== undefined && d.hp < this.hp && this.alive) this.hurt(this.hp - d.hp);
    if (d.alive === false && this.alive) this.die();
    if (d.alive === true && !this.alive && Date.now() > this.deadUntil - 100) this.respawn();
  }
};
