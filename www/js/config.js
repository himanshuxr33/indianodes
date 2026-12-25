const CONFIG = {
  firebase: {
    apiKey: 'PASTE_API_KEY',
    authDomain: 'PASTE.firebaseapp.com',
    databaseURL: 'https://PASTE-default-rtdb.firebaseio.com',
    projectId: 'PASTE',
    appId: 'PASTE_APP_ID'
  },
  admin: { id: 'xrsdark', pin: '2020' },

  fov: 58,
  aimAssistDeg: 13,
  aimSmooth: 0.34,
  tickHz: 5,
  respawnMs: 3000,
  roundKills: 10,
  roundTimeMs: 180000,
  roundBreakMs: 6000,
  maxPlayers: 8,
  hitConeScale: 1.25,

  presence: { lagMs: 2500, offlineMs: 6000, idleMs: 12000 },
  gpsGoodAcc: 30,

  guns: [
    { id: 'pistol', name: 'P-9 Sidearm', dmg: 22, rate: 280, cone: 6, mag: 12, reload: 1400, range: 65, auto: false }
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
