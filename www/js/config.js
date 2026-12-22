const CONFIG = {
  firebase: {
    apiKey: 'AIzaSyBGV0keORmGScyhC8x6x0oc08ZP36pVEVI',
    authDomain: 'light-wars-d153d.firebaseapp.com',
    databaseURL: 'https://light-wars-d153d-default-rtdb.asia-southeast1.firebasedatabase.app',
    projectId: 'light-wars-d153d',
    appId: '1:1046491647104:web:3965647612367ac6a3ea65'
  },
  admin: { id: 'himanshu', pin: '4821' },

  fov: 62,
  tickHz: 5,
  respawnMs: 3000,
  roundKills: 10,
  roundTimeMs: 180000,
  roundBreakMs: 6000,
  maxPlayers: 8,
  hitConeScale: 1.15,

  guns: [
    { id: 'pistol',  name: 'P-9 Sidearm',  dmg: 18, rate: 300,  cone: 5,   mag: 12, reload: 1400, range: 70,  auto: false },
    { id: 'smg',     name: 'VX-4 SMG',     dmg: 11, rate: 105,  cone: 8,   mag: 30, reload: 1900, range: 45,  auto: true  },
    { id: 'shotgun', name: 'BK-12 Burst',  dmg: 42, rate: 750,  cone: 15,  mag: 6,  reload: 2400, range: 28,  auto: false },
    { id: 'rifle',   name: 'AR-7 Rifle',   dmg: 24, rate: 165,  cone: 4,   mag: 25, reload: 2200, range: 110, auto: true  },
    { id: 'sniper',  name: 'LR-90 Sniper', dmg: 85, rate: 1300, cone: 1.6, mag: 5,  reload: 2800, range: 260, auto: false },
    { id: 'laser',   name: 'PHX Laser',    dmg: 7,  rate: 55,   cone: 2.5, mag: 80, reload: 2600, range: 130, auto: true  }
  ],

  skins: [
    { id: 'starter',  name: 'Standard Issue', rarity: 'common',    tint: '#9fb4c7', beam: '#8ef1ff' },
    { id: 'emerald',  name: 'Emerald',        rarity: 'common',    tint: '#2ee6a8', beam: '#2ee6a8' },
    { id: 'crimson',  name: 'Crimson',        rarity: 'rare',      tint: '#ff4d5e', beam: '#ff4d5e' },
    { id: 'violet',   name: 'Violet Storm',   rarity: 'rare',      tint: '#a35bff', beam: '#c08bff' },
    { id: 'gold',     name: 'Gold Rush',      rarity: 'epic',      tint: '#ffc93c', beam: '#ffd166' },
    { id: 'frost',    name: 'Frostbite',      rarity: 'epic',      tint: '#8fd8ff', beam: '#e6f8ff' },
    { id: 'toxic',    name: 'Toxic',          rarity: 'epic',      tint: '#a8ff3e', beam: '#d4ff7a' },
    { id: 'obsidian', name: 'Obsidian',       rarity: 'legendary', tint: '#3a3a4a', beam: '#ff2e88' },
    { id: 'void',     name: 'Void Walker',    rarity: 'legendary', tint: '#12002e', beam: '#7a2bff' },
    { id: 'inferno',  name: 'Inferno',        rarity: 'legendary', tint: '#ff6a00', beam: '#ffb347' }
  ]
};

const RARITY_COLOR = {
  common: '#8fa3b8', rare: '#4aa8ff', epic: '#c06bff', legendary: '#ffb020'
};

function gunById(id) { return CONFIG.guns.find(g => g.id === id) || CONFIG.guns[0]; }
function skinById(id) { return CONFIG.skins.find(s => s.id === id) || CONFIG.skins[0]; }
