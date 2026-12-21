import { getTierById, getTierIndex } from '@config/ranks.js';

export const AVATAR_FRAMES = [
  { id: 'bronze', name: 'Forged Alloy', requiredTier: 'bronze', desc: 'Industrial chamfered bronze hull' },
  { id: 'silver', name: 'Cryo Steel', requiredTier: 'silver', desc: 'Brushed alloy plates with cool vents' },
  { id: 'gold', name: 'Solar Vanguard', requiredTier: 'gold', desc: 'Winged gold plating with amber core' },
  { id: 'platinum', name: 'Emerald Circuit', requiredTier: 'platinum', desc: 'Hex energy conduits with neon trim' },
  { id: 'diamond', name: 'Prism Matrix', requiredTier: 'diamond', desc: 'Crystalline shard frame with sky aura' },
  { id: 'crown', name: 'Royal Sentinel', requiredTier: 'crown', desc: 'Spired imperial frame in violet plasma' },
  { id: 'ace', name: 'Crimson Blade', requiredTier: 'ace', desc: 'Razor wing frame forged for Aces' },
  { id: 'conqueror', name: 'Apex Halo', requiredTier: 'conqueror', desc: 'Animated sovereign ring for Top 100' },
  {
    id: 'solar-flare',
    name: 'Solar Streak',
    requiredTier: 'bronze',
    requiredStreak: 14,
    desc: 'Solar flame border unlocked at 14-day Daily Streak',
  },
];

// 6 original cyber/robot/animal/hacker characters per tier (48 total)
export const AVATAR_CATALOG = [
  // BRONZE (01-06)
  { id: 'bronze-01', name: 'Byte Pup', tier: 'bronze', archetype: 'wolf', palette: ['#451a03', '#cd7f32', '#fbbf24'] },
  { id: 'bronze-02', name: 'Rust Bot', tier: 'bronze', archetype: 'bot', palette: ['#292524', '#d97706', '#fef08a'] },
  { id: 'bronze-03', name: 'Terminal Kid', tier: 'bronze', archetype: 'hacker', palette: ['#1c1917', '#b45309', '#4ade80'] },
  { id: 'bronze-04', name: 'Scrap Owl', tier: 'bronze', archetype: 'owl', palette: ['#27170b', '#c2410c', '#fde047'] },
  { id: 'bronze-05', name: 'Coil Fox', tier: 'bronze', archetype: 'fox', palette: ['#3b180c', '#ea580c', '#fdba74'] },
  { id: 'bronze-06', name: 'Relay Unit', tier: 'bronze', archetype: 'visor', palette: ['#1e1b18', '#cd7f32', '#38bdf8'] },

  // SILVER (07-12)
  { id: 'silver-01', name: 'Alloy Lynx', tier: 'silver', archetype: 'cat', palette: ['#1e293b', '#94a3b8', '#e2e8f0'] },
  { id: 'silver-02', name: 'Chrome Drone', tier: 'silver', archetype: 'bot', palette: ['#0f172a', '#cbd5e1', '#38bdf8'] },
  { id: 'silver-03', name: 'Cipher Hood', tier: 'silver', archetype: 'hacker', palette: ['#18181b', '#64748b', '#00ff88'] },
  { id: 'silver-04', name: 'Steel Hawk', tier: 'silver', archetype: 'raven', palette: ['#1e293b', '#cbd5e1', '#f8fafc'] },
  { id: 'silver-05', name: 'Frost Jackal', tier: 'silver', archetype: 'wolf', palette: ['#0f172a', '#94a3b8', '#22d3ee'] },
  { id: 'silver-06', name: 'Pulse Visor', tier: 'silver', archetype: 'visor', palette: ['#27272a', '#d4d4d8', '#a855f7'] },

  // GOLD (13-18)
  { id: 'gold-01', name: 'Solar Kitsune', tier: 'gold', archetype: 'fox', palette: ['#422006', '#fbbf24', '#fef08a'] },
  { id: 'gold-02', name: 'Aegis Mech', tier: 'gold', archetype: 'mecha', palette: ['#2e1a05', '#f59e0b', '#ffffff'] },
  { id: 'gold-03', name: 'Gilded Ghost', tier: 'gold', archetype: 'hacker', palette: ['#1f1608', '#eab308', '#00ff88'] },
  { id: 'gold-04', name: 'Sun Tiger', tier: 'gold', archetype: 'tiger', palette: ['#451a03', '#f59e0b', '#fde047'] },
  { id: 'gold-05', name: 'Beacon Owl', tier: 'gold', archetype: 'owl', palette: ['#2c1c05', '#fbbf24', '#38bdf8'] },
  { id: 'gold-06', name: 'Flux Knight', tier: 'gold', archetype: 'visor', palette: ['#1c1406', '#fcd34d', '#fb923c'] },

  // PLATINUM (19-24)
  { id: 'platinum-01', name: 'Neon Viper', tier: 'platinum', archetype: 'oni', palette: ['#042f2e', '#00ff88', '#a7f3d0'] },
  { id: 'platinum-02', name: 'Grid Fenrir', tier: 'platinum', archetype: 'wolf', palette: ['#064e3b', '#2dd4bf', '#00ff88'] },
  { id: 'platinum-03', name: 'Hex Core', tier: 'platinum', archetype: 'bot', palette: ['#022c22', '#10b981', '#5eead4'] },
  { id: 'platinum-04', name: 'Vector Cat', tier: 'platinum', archetype: 'cat', palette: ['#052e16', '#34d399', '#fde047'] },
  { id: 'platinum-05', name: 'Kernel Mage', tier: 'platinum', archetype: 'hacker', palette: ['#062b26', '#00ff88', '#22d3ee'] },
  { id: 'platinum-06', name: 'Surge Strider', tier: 'platinum', archetype: 'mecha', palette: ['#083344', '#14b8a6', '#00ff88'] },

  // DIAMOND (25-30)
  { id: 'diamond-01', name: 'Prism Drake', tier: 'diamond', archetype: 'dragon', palette: ['#082f49', '#38bdf8', '#e0f2fe'] },
  { id: 'diamond-02', name: 'Cryo Phantom', tier: 'diamond', archetype: 'hacker', palette: ['#0c4a6e', '#60a5fa', '#22d3ee'] },
  { id: 'diamond-03', name: 'Azure Sentinel', tier: 'diamond', archetype: 'mecha', palette: ['#172554', '#38bdf8', '#a5f3fc'] },
  { id: 'diamond-04', name: 'Glacier Crow', tier: 'diamond', archetype: 'raven', palette: ['#0f172a', '#7dd3fc', '#f0f9ff'] },
  { id: 'diamond-05', name: 'Ion Tiger', tier: 'diamond', archetype: 'tiger', palette: ['#082f49', '#0ea5e9', '#fde047'] },
  { id: 'diamond-06', name: 'Aether Bot', tier: 'diamond', archetype: 'bot', palette: ['#1e1b4b', '#818cf8', '#38bdf8'] },

  // CROWN (31-36)
  { id: 'crown-01', name: 'Void Sovereign', tier: 'crown', archetype: 'oni', palette: ['#3b0764', '#a855f7', '#f0abfc'] },
  { id: 'crown-02', name: 'Plasma Kitsune', tier: 'crown', archetype: 'fox', palette: ['#4c1d95', '#c084fc', '#ec4899'] },
  { id: 'crown-03', name: 'Nebula Owl', tier: 'crown', archetype: 'owl', palette: ['#2e1065', '#a855f7', '#22d3ee'] },
  { id: 'crown-04', name: 'Synth Monarch', tier: 'crown', archetype: 'visor', palette: ['#3b0764', '#d946ef', '#fef08a'] },
  { id: 'crown-05', name: 'Violet Wyrm', tier: 'crown', archetype: 'dragon', palette: ['#1e1b4b', '#9333ea', '#38bdf8'] },
  { id: 'crown-06', name: 'Overlord AI', tier: 'crown', archetype: 'bot', palette: ['#311042', '#e879f9', '#00ff88'] },

  // ACE (37-42)
  { id: 'ace-01', name: 'Crimson Ronin', tier: 'ace', archetype: 'oni', palette: ['#4c0519', '#f43f5e', '#fde047'] },
  { id: 'ace-02', name: 'Bloodhound X', tier: 'ace', archetype: 'wolf', palette: ['#450a0a', '#fb7185', '#fef2f2'] },
  { id: 'ace-03', name: 'Inferno Mecha', tier: 'ace', archetype: 'mecha', palette: ['#3b0a17', '#e11d48', '#fb923c'] },
  { id: 'ace-04', name: 'Zero Day', tier: 'ace', archetype: 'hacker', palette: ['#2a0813', '#f43f5e', '#22d3ee'] },
  { id: 'ace-05', name: 'Scarlet Crow', tier: 'ace', archetype: 'raven', palette: ['#4c0519', '#f43f5e', '#fbbf24'] },
  { id: 'ace-06', name: 'Valkyrie Core', tier: 'ace', archetype: 'visor', palette: ['#310b19', '#fb7185', '#ffffff'] },

  // CONQUEROR (43-48)
  { id: 'conqueror-01', name: 'Apex Dragon', tier: 'conqueror', archetype: 'dragon', palette: ['#451a03', '#fde047', '#ff2a85'] },
  { id: 'conqueror-02', name: 'Solar Oni', tier: 'conqueror', archetype: 'oni', palette: ['#422006', '#facc15', '#ffffff'] },
  { id: 'conqueror-03', name: 'Omega Prime', tier: 'conqueror', archetype: 'mecha', palette: ['#3b0764', '#fde047', '#38bdf8'] },
  { id: 'conqueror-04', name: 'Astra Tiger', tier: 'conqueror', archetype: 'tiger', palette: ['#451a03', '#fbbf24', '#ff2a85'] },
  { id: 'conqueror-05', name: 'Grand Architect', tier: 'conqueror', archetype: 'hacker', palette: ['#1f1204', '#fde047', '#00ff88'] },
  { id: 'conqueror-06', name: 'Sovereign Core', tier: 'conqueror', archetype: 'bot', palette: ['#3b1605', '#fef08a', '#f43f5e'] },
  {
    id: 'streak-01',
    name: 'Chrono Phoenix',
    tier: 'gold',
    requiredStreak: 7,
    archetype: 'dragon',
    palette: ['#431407', '#fb923c', '#00ff88'],
  },
];

export function getAvatarById(id) {
  return AVATAR_CATALOG.find((a) => a.id === id) || AVATAR_CATALOG[0];
}

export function getFrameById(id) {
  return AVATAR_FRAMES.find((f) => f.id === id) || AVATAR_FRAMES[0];
}

export function isItemUnlocked(requiredTierId, unlockedTierIndex) {
  return unlockedTierIndex >= getTierIndex(requiredTierId);
}

export function isAvatarUnlocked(avatar, unlockedTierIndex, bestDailyStreak = 0) {
  if (avatar?.requiredStreak) {
    return bestDailyStreak >= avatar.requiredStreak;
  }
  return isItemUnlocked(avatar?.tier || 'bronze', unlockedTierIndex);
}

export function isFrameUnlocked(frame, unlockedTierIndex, bestDailyStreak = 0) {
  if (frame?.requiredStreak) {
    return bestDailyStreak >= frame.requiredStreak;
  }
  return isItemUnlocked(frame?.requiredTier || 'bronze', unlockedTierIndex);
}

export function getFrameTheme(frameId) {
  if (frameId === 'solar-flare') {
    return {
      primary: '#fb923c',
      secondary: '#00ff88',
      accentText: '#fdba74',
      glow: 'rgba(251, 146, 60, 0.48)',
      tint: 'rgba(251, 146, 60, 0.14)',
      border: 'rgba(251, 146, 60, 0.6)',
      gradient: 'linear-gradient(135deg, rgba(154, 52, 18, 0.45), rgba(17, 17, 22, 0.92))',
    };
  }
  return getTierById(frameId).theme;
}
