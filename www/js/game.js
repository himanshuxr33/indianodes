const Game = {
  mode: 'idle', running: false, rawHeading: 0, heading: 0, aimOffset: 0, lastHdg: 0, moveT: 0,
  gps: null, myAcc: 99, camReady: false, hp: 100, alive: true, deadUntil: 0,
  ammo: 12, lastShot: 0, reloading: false, spiders: {}, feed: [], phase: 'live',
  round: 1, myKills: 0, scoreA: 0, scoreB: 0, isHost: false, roundEnds: 0,
  beams: [], recoil: 0, muzzle: 0, fov: CONFIG.fov, dragX: 0, dragging: false,
  el: {}, cv: null, ctx: null, radar: null, rctx: null, W: 0, H: 0, raf: 0, syncT: 0, sound: null,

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
      ammo: document.getElementById('hud-ammo'), fallback: document.getElementById('cam-fallback'),
      status: document.getElementById('hud-status'), aimReset: document.getElementById('btn-aimreset')
    };
    this.cv = this.el.cv;
    this.ctx = this.cv.getContext('2d');
    this.radar = document.getElementById('radar');
    this.rctx = this.radar.getContext('2d');

    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 200));
    window.addEventListener('deviceorientationabsolute', e => this.orient(e), true);
    window.addEventListener('deviceorientation', e => this.orient(e), true);

    const fireBtn = document.getElementById('btn-fire');
    const press = () => { if (this.gun().auto) this.startAuto(); else this.fire(); };
    fireBtn.addEventListener('touchstart', e => { e.preventDefault(); press(); }, { passive: false });
    fireBtn.addEventListener('mousedown', e => { e.preventDefault(); press(); });
    document.getElementById('btn-reload').addEventListener('click', () => this.reload());
    document.getElementById('btn-quit').addEventListener('click', () => UI.quitGame());
    this.el.aimReset.addEventListener('click', () => { this.aimOffset = 0; this.dragX = 0; });

    this.el.hud.addEventListener('touchstart', e => {
      if (e.target !== this.el.hud) return;
      this.dragging = true;
      this.dragX = e.touches[0].clientX;
    }, { passive: true });
    this.el.hud.addEventListener('touchmove', e => {
      if (!this.dragging) return;
      const dx = e.touches[0].clientX - this.dragX;
      this.dragX = e.touches[0].clientX;
      this.aimOffset = Math.max(-70, Math.min(70, this.aimOffset - dx * 0.22));
      this.el.aimReset.classList.toggle('hidden', Math.abs(this.aimOffset) < 8);
    }, { passive: true });
    this.el.hud.addEventListener('touchend', () => { this.dragging = false; });
  },

  gun() { return CONFIG.guns[0]; },
  skin() { return skinById(Net.equippedSkin()); },

  orient(e) {
    let h = null;
    if (typeof e.webkitCompassHeading === 'number') h = e.webkitCompassHeading;
    else if (typeof e.alpha === 'number' && (e.absolute || e.webkitCompassAccuracy)) h = 360 - e.alpha;
    if (h !== null && isFinite(h)) this.rawHeading = (h + 360) % 360;
  },

  smoothHeading() {
    const target = this.rawHeading + this.aimOffset;
    let d = ((target - this.heading + 540) % 360) - 180;
    this.heading = (this.heading + d * CONFIG.aimSmooth + 360) % 360;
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
      p => {
        this.gps = { lat: p.coords.latitude, lng: p.coords.longitude };
        this.myAcc = p.coords.accuracy || 99;
      },
      () => { this.myAcc = 999; },
      { enableHighAccuracy: true, maximumAge: 1500, timeout: 10000 }
    );
  },

  startSound() {
    try { this.sound = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.sound = null; }
  },

  beep(freq, dur, vol) {
    if (!this.sound) return;
    try {
      const o = this.sound.createOscillator(), g = this.sound.createGain();
      o.frequency.value = freq; o.type = 'square'; g.gain.value = vol;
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

  start(mode) {
    this.mode = mode;
    this.running = true;
    this.phase = 'live';
    this.round = 1;
    this.myKills = 0;
    this.scoreA = 0; this.scoreB = 0;
    this.hp = 100;
    this.alive = true;
    this.ammo = this.gun().mag;
    this.beams = [];
    this.feed = [];
    this.recoil = 0; this.muzzle = 0;
    this.heading = this.rawHeading;
    this.el.feed.innerHTML = '';
    this.roundEnds = Date.now() + CONFIG.roundTimeMs;
    this.resize();
    this.startCamera();
    this.startGps();
    this.startSound();
    if (mode === 'bot') this.spawnSpiders();
    this.renderHud();
    this.loop();
  },

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    if (this.el.video && this.el.video.srcObject) {
      this.el.video.srcObject.getTracks().forEach(t => t.stop());
      this.el.video.srcObject = null;
    }
    this.camReady = false;
    this.spiders = {};
  },

  spawnSpiders() {
    this.spiders = {};
    for (let i = 0; i < 4; i++) this.spiders['s' + i] = this.newSpider();
  },

  newSpider() {
    return {
      name: 'SPIDER', hp: 60, maxHp: 60, alive: true, state: 'crawl',
      bearing: Math.random() * 360, dist: 26 + Math.random() * 18,
      speed: 1.4 + Math.random() * 1.4, seed: Math.random() * 10,
      biteAt: 0, deadAt: 0
    };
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
  slotOf(uid) { let h = 0; for (let i = 0; i < uid.length; i++) h = (h * 31 + uid.charCodeAt(i)) % 360; return h; },

  enemies() {
    if (this.mode === 'bot') return this.spiders;
    const out = {};
    const now = Date.now();
    for (const uid in Net.live) {
      if (uid === Net.uid) continue;
      const d = Net.live[uid];
      const p = (Net.roomPlayers && Net.roomPlayers[uid]) || {};
      const age = now - (d.t || 0);
      let status = 'active';
      if (age > CONFIG.presence.offlineMs) status = 'offline';
      else if (age > CONFIG.presence.lagMs) status = 'lag';
      else if (!d.moving) status = 'idle';
      out[uid] = {
        uid, name: p.name || 'Player', hp: d.hp === undefined ? 100 : d.hp,
        alive: d.alive !== false && status !== 'offline',
        pos: (d.lat && d.lng) ? { lat: d.lat, lng: d.lng } : null,
        acc: d.acc || 99, skin: p.skin || 'starter', status, slot: this.slotOf(uid)
      };
    }
    return out;
  },

  project(e) {
    if (this.mode === 'bot') { e.relA = this.rel(e.bearing, this.heading); e.distA = e.dist; e.exact = true; return e; }
    const good = this.gps && e.pos && this.myAcc < CONFIG.gpsGoodAcc && e.acc < CONFIG.gpsGoodAcc + 10;
    if (good) {
      e.relA = this.rel(this.bearing(this.gps, e.pos), this.heading);
      e.distA = this.dist(this.gps, e.pos);
      e.exact = true;
    } else {
      e.relA = this.rel(e.slot, this.heading);
      e.distA = 18;
      e.exact = false;
    }
    return e;
  },

  assistTarget() {
    const list = this.enemies();
    const g = this.gun();
    let best = null, bestAbs = 999;
    for (const k in list) {
      const e = this.project(list[k]);
      if (!e.alive) continue;
      if (e.distA > g.range) continue;
      const a = Math.abs(e.relA);
      if (a < bestAbs) { bestAbs = a; best = e; }
    }
    return (best && bestAbs <= CONFIG.aimAssistDeg) ? best : null;
  },

  fire() {
    if (!this.running || this.phase !== 'live' || !this.alive) return;
    const g = this.gun();
    const now = performance.now();
    if (this.reloading || now - this.lastShot < g.rate) return;
    if (this.ammo <= 0) { this.reload(); return; }

    this.lastShot = now;
    this.ammo--;
    this.recoil = 1;
    this.muzzle = now;
    this.beep(640, 0.05, 0.05);

    const locked = this.assistTarget();
    const list = this.enemies();
    let hit = false;

    if (locked) {
      this.beams.push({ t: now, rel: locked.relA, color: this.skin().beam });
      this.hitEnemy(locked, g.dmg);
      hit = true;
    } else {
      for (const k in list) {
        const e = this.project(list[k]);
        if (!e.alive) continue;
        if (Math.abs(e.relA) <= g.cone * CONFIG.hitConeScale && e.distA <= g.range) {
          this.beams.push({ t: now, rel: e.relA, color: this.skin().beam });
          this.hitEnemy(e, g.dmg);
          hit = true;
        }
      }
    }
    if (!hit) this.beams.push({ t: now, rel: (Math.random() - 0.5) * g.cone, miss: true, color: this.skin().beam });
    if (this.ammo <= 0) this.reload();
    this.renderHud();
    if (navigator.vibrate) navigator.vibrate(hit ? 18 : 8);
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
        e.state = 'dead';
        e.deadAt = Date.now();
        this.myKills++;
        this.pushFeed('YOU', 'SPIDER');
      }
    } else {
      Net.damage(e.uid, dmg, Net.profile.username, e.name);
    }
  },

  reload() {
    const g = this.gun();
    if (this.reloading || this.ammo >= g.mag) return;
    this.reloading = true;
    this.beep(300, 0.05, 0.04);
    this.renderHud();
    setTimeout(() => {
      this.reloading = false;
      this.ammo = g.mag;
      this.renderHud();
    }, g.reload);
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
    this.ammo = this.gun().mag;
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
    this.el.ammo.textContent = this.ammo + '/' + g.mag;
    this.el.hp.style.width = Math.max(0, this.hp) + '%';
    this.el.hpNum.textContent = Math.max(0, Math.round(this.hp));
    this.el.score.textContent = this.scoreA + ' : ' + this.scoreB;
  },

  renderStatus() {
    if (this.mode !== 'online') { this.el.status.textContent = 'PRACTICE'; return; }
    const list = this.enemies();
    let a = 0, i = 0, o = 0;
    for (const k in list) {
      if (list[k].status === 'active' || list[k].status === 'lag') a++;
      else if (list[k].status === 'idle') i++;
      else o++;
    }
    this.el.status.textContent = a + ' active' + (i ? ' · ' + i + ' idle' : '') + (o ? ' · ' + o + ' offline' : '');
  },

  endRound(winner) {
    if (this.phase !== 'live') return;
    this.phase = 'roundEnd';
    this.roundEnds = Date.now() + CONFIG.roundBreakMs;
    this.el.roundEnd.classList.remove('hidden');
    this.el.reTitle.textContent = winner === 'draw' ? 'DRAW' : 'ROUND ' + this.round + ' \u2014 ' + winner;
    this.el.reScore.textContent = this.scoreA + ' : ' + this.scoreB;
    this.el.reNext.textContent = 'Next round ' + Math.ceil(CONFIG.roundBreakMs / 1000) + 's me';
  },

  startNextRound() {
    this.round++;
    this.phase = 'live';
    this.scoreA = 0; this.scoreB = 0;
    this.myKills = 0;
    this.roundEnds = Date.now() + CONFIG.roundTimeMs;
    this.el.roundEnd.classList.add('hidden');
    this.hp = 100;
    this.alive = true;
    this.el.dead.classList.add('hidden');
    this.ammo = this.gun().mag;
    this.renderHud();
    if (this.mode === 'online') Net.pushLive({ alive: true, hp: 100, kills: 0 });
  },

  loop() {
    if (!this.running) return;
    const now = Date.now();

    this.smoothHeading();
    if (Math.abs(this.rel(this.heading, this.lastHdg)) > 3) this.moveT = now;
    this.lastHdg = this.heading;

    if (this.phase === 'live') {
      const left = Math.max(0, this.roundEnds - now);
      this.el.time.textContent = Math.floor(left / 60000) + ':' + String(Math.floor(left % 60000 / 1000)).padStart(2, '0');
      if (left <= 0) this.endRound('draw');
    }

    if (!this.alive && now >= this.deadUntil) this.respawn();
    if (!this.alive) this.el.deadTimer.textContent = Math.max(0, Math.ceil((this.deadUntil - now) / 1000));
    if (this.phase === 'roundEnd' && now >= this.roundEnds) this.startNextRound();

    this.recoil = Math.max(0, this.recoil - 0.09);
    this.updateSpiders(now);
    this.draw(now);
    this.drawRadar();
    this.renderStatus();

    if (this.mode === 'online' && now - this.syncT > 1000 / CONFIG.tickHz) {
      this.syncT = now;
      Net.pushLive({
        h: Math.round(this.heading), hp: this.hp, alive: this.alive,
        lat: this.gps ? this.gps.lat : null, lng: this.gps ? this.gps.lng : null,
        acc: Math.round(this.myAcc), skin: Net.equippedSkin(), kills: this.myKills,
        moving: now - this.moveT < 1500, t: now
      });
    }

    this.beams = this.beams.filter(b => now - b.t < 140);
    this.raf = requestAnimationFrame(() => this.loop());
  },

  updateSpiders(now) {
    if (this.mode !== 'bot') return;
    for (const k in this.spiders) {
      const s = this.spiders[k];
      if (s.state === 'dead') {
        if (now - s.deadAt > 1200) {
          const fresh = this.newSpider();
          fresh.dist = 30 + Math.random() * 20;
          this.spiders[k] = fresh;
        }
        continue;
      }
      s.dist = Math.max(2.2, s.dist - s.speed * 0.016);
      if (s.dist < 3.2 && now > s.biteAt && this.alive) {
        s.biteAt = now + 1300;
        this.hurt(8 + Math.random() * 8);
      }
    }
    if (this.phase === 'live' && this.myKills >= CONFIG.roundKills) this.endRound('A');
  },

  draw(now) {
    const c = this.ctx, W = this.W, H = this.H;
    c.clearRect(0, 0, W, H);
    const list = this.enemies();

    for (const k in list) {
      const e = this.project(list[k]);
      if (!e.alive) continue;
      if (Math.abs(e.relA) > this.fov / 2) continue;
      const x = W / 2 + (e.relA / (this.fov / 2)) * (W / 2);
      const scale = Math.max(0.45, Math.min(1.1, 26 / Math.max(6, e.distA)));
      const y = H * 0.5 - (1 - Math.min(1, e.distA / 90)) * H * 0.16;
      const tint = this.mode === 'bot' ? '#c86bff' : skinById(e.skin).tint;

      if (this.mode === 'bot') this.drawSpider(c, x, y, 26 * scale, e, now);
      else this.drawMarker(c, x, y, 26 * scale, e, tint);
    }

    for (const b of this.beams) {
      const alpha = 1 - (now - b.t) / 140;
      const x = W / 2 + (b.rel / (this.fov / 2)) * (W / 2);
      c.strokeStyle = b.color;
      c.globalAlpha = alpha;
      c.lineWidth = b.miss ? 1.5 : 2.5;
      c.beginPath();
      c.moveTo(W / 2, H * 0.8);
      c.lineTo(x, H * 0.52);
      c.stroke();
      c.globalAlpha = 1;
    }

    this.drawGun(c, W, H, now);

    const lock = this.assistTarget();
    const cx = lock ? W / 2 + (lock.relA / (this.fov / 2)) * (W / 2) : W / 2;
    const cy = H / 2;
    c.strokeStyle = lock ? '#2ee6a8' : (this.reloading ? '#ffb020' : '#39e6ff');
    c.lineWidth = 2;
    c.beginPath();
    c.arc(cx, cy, lock ? 15 : 11, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.moveTo(cx - 22, cy); c.lineTo(cx - 15, cy);
    c.moveTo(cx + 15, cy); c.lineTo(cx + 22, cy);
    c.moveTo(cx, cy - 22); c.lineTo(cx, cy - 15);
    c.moveTo(cx, cy + 15); c.lineTo(cx, cy + 22);
    c.stroke();

    if (!this.gps && this.mode === 'online') {
      c.fillStyle = '#7f93ad';
      c.font = '11px system-ui';
      c.textAlign = 'center';
      c.fillText('GPS weak — direction approximate, radar dekho', W / 2, H * 0.26);
    }
  },

  drawMarker(c, x, y, s, e, tint) {
    c.save();
    c.translate(x, y);
    if (e.status === 'offline') c.globalAlpha = 0.45;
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
    c.fillText(e.name, 0, -s - 10);
    c.fillStyle = '#0008';
    c.fillRect(-s / 2, -s - 5, s, 4);
    c.fillStyle = e.hp > 35 ? '#2ee6a8' : '#ff6b8a';
    c.fillRect(-s / 2, -s - 5, s * Math.max(0, e.hp) / 100, 4);
    c.fillStyle = e.status === 'offline' ? '#ff6b8a' : '#7f93ad';
    c.font = '10px system-ui';
    c.fillText(e.status === 'offline' ? 'OFFLINE' : (e.status === 'idle' ? 'idle' : (e.exact ? Math.round(e.distA) + 'm' : '~' + Math.round(e.distA) + 'm')), 0, s * 1.7);
    c.restore();
  },

  drawSpider(c, x, y, s, e, now) {
    c.save();
    c.translate(x, y);
    const dead = e.state === 'dead';
    if (dead) c.globalAlpha = 0.5;
    c.strokeStyle = dead ? '#6b5b7a' : '#c86bff';
    c.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const off = -s * 0.55 + i * (s * 0.37);
      const wob = Math.sin(now / 90 + i + e.seed) * 3;
      c.beginPath();
      c.moveTo(off * 0.5, 0);
      c.lineTo(off - s * 0.35, -s * 0.5 + wob);
      c.moveTo(off * 0.5, 0);
      c.lineTo(off + s * 0.35, s * 0.5 - wob);
      c.stroke();
    }
    c.fillStyle = dead ? '#4a3d55' : '#2b1a3a';
    c.beginPath();
    c.ellipse(0, 0, s * 0.42, s * 0.3, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = dead ? '#7a6b88' : '#e8f1ff';
    c.beginPath();
    c.arc(0, -s * 0.28, s * 0.16, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#ff2e88';
    c.beginPath();
    c.arc(-s * 0.06, -s * 0.32, 1.6, 0, Math.PI * 2);
    c.arc(s * 0.06, -s * 0.32, 1.6, 0, Math.PI * 2);
    c.fill();
    if (!dead) {
      c.fillStyle = '#0008';
      c.fillRect(-s / 2, -s * 0.95, s, 4);
      c.fillStyle = '#ff6b8a';
      c.fillRect(-s / 2, -s * 0.95, s * Math.max(0, e.hp) / e.maxHp, 4);
      c.fillStyle = '#c9a7e0';
      c.font = '10px system-ui';
      c.textAlign = 'center';
      c.fillText(Math.round(e.dist) + 'm', 0, s * 0.85);
    }
    c.restore();
  },

  drawGun(c, W, H, now) {
    const sk = this.skin();
    const rec = this.recoil;
    const bx = W * 0.8 + rec * 6;
    const by = H * 0.9 + rec * 12;
    const tilt = -0.16 + rec * 0.1;

    c.save();
    c.translate(bx, by);
    c.rotate(tilt);

    c.fillStyle = '#2a3442';
    c.beginPath();
    c.moveTo(10, 40); c.lineTo(46, 40); c.lineTo(34, 150); c.lineTo(-4, 150);
    c.closePath();
    c.fill();

    c.fillStyle = '#c99a72';
    c.beginPath();
    c.roundRect(-14, 4, 56, 46, 12);
    c.fill();
    c.fillStyle = '#b98a63';
    c.beginPath();
    c.roundRect(-2, 12, 26, 30, 8);
    c.fill();

    c.fillStyle = sk.tint;
    c.beginPath();
    c.roundRect(-16, -26, 74, 22, 5);
    c.fill();
    c.fillStyle = '#141a22';
    c.beginPath();
    c.roundRect(16, -6, 16, 34, 5);
    c.fill();
    c.fillStyle = sk.tint;
    c.beginPath();
    c.roundRect(30, -22, 22, 10, 3);
    c.fill();

    if (now - this.muzzle < 70) {
      c.fillStyle = '#ffe28a';
      c.beginPath();
      c.moveTo(52, -17);
      c.lineTo(74, -26); c.lineTo(66, -17); c.lineTo(80, -10);
      c.lineTo(58, -8);
      c.closePath();
      c.fill();
    }
    c.restore();
  },

  drawRadar() {
    const c = this.rctx, R = this.radar.width / 2;
    c.clearRect(0, 0, R * 2, R * 2);
    c.fillStyle = '#050a12cc';
    c.beginPath(); c.arc(R, R, R - 2, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#1e3348'; c.lineWidth = 1;
    c.beginPath(); c.arc(R, R, R - 2, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(R, R, (R - 2) * 0.55, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(R, 6); c.lineTo(R, R * 2 - 6); c.moveTo(6, R); c.lineTo(R * 2 - 6, R); c.stroke();

    const list = this.enemies();
    for (const k in list) {
      const e = this.project(list[k]);
      if (!e.alive && e.state !== 'dead') continue;
      const a = this.rad(e.relA);
      const rr = Math.min(R - 8, (e.distA / 60) * (R - 8));
      c.fillStyle = this.mode === 'bot' ? '#c86bff' : (e.status === 'offline' ? '#5a6b7c' : '#39e6ff');
      c.beginPath();
      c.arc(R + Math.sin(a) * rr, R - Math.cos(a) * rr, 3.4, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#2ee6a8';
    c.beginPath();
    c.moveTo(R, R - 5); c.lineTo(R - 4, R + 4); c.lineTo(R + 4, R + 4);
    c.closePath(); c.fill();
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
      this.endRound(this.scoreA > this.scoreB ? 'TEAM A' : 'TEAM B');
    }
  },

  onSelf(d) {
    if (this.mode !== 'online') return;
    if (d.hp !== undefined && d.hp < this.hp && this.alive) this.hurt(this.hp - d.hp);
    if (d.alive === false && this.alive) this.die();
    if (d.alive === true && !this.alive && Date.now() > this.deadUntil - 100) this.respawn();
  }
};
