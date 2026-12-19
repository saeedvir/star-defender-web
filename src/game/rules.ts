import { POWERUP_LIST } from '../data/powerups';
import { WEAPON_ORDER, WEAPONS } from '../data/weapons';
import type {
  Bounds2D,
  Difficulty,
  PowerUpType,
  SaveData,
  ShipUpgrades,
  WeaponId,
} from './types';

export const PLAYFIELD_BOUNDS: Bounds2D = {
  minX: -14.5,
  maxX: 14.5,
  minZ: -11.5,
  maxZ: 12.2,
};

export interface DefenseState {
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  armor: number; // 0..0.55 damage reduction ratio
  lives: number;
  invulnTimer: number;
}

export interface DamageResult {
  hp: number;
  shield: number;
  shieldAbsorbed: number;
  hullDamage: number;
  destroyed: boolean;
  lifeLost: boolean;
  lives: number;
  invulnTimer: number;
}

export function getDifficultyMultipliers(difficulty: Difficulty): {
  enemyHp: number;
  enemyDamage: number;
  enemyFireRate: number;
  enemySpeed: number;
  score: number;
} {
  switch (difficulty) {
    case 'easy':
      return { enemyHp: 0.78, enemyDamage: 0.65, enemyFireRate: 0.76, enemySpeed: 0.88, score: 0.85 };
    case 'hard':
      return { enemyHp: 1.3, enemyDamage: 1.35, enemyFireRate: 1.28, enemySpeed: 1.15, score: 1.35 };
    case 'normal':
    default:
      return { enemyHp: 1.0, enemyDamage: 1.0, enemyFireRate: 1.0, enemySpeed: 1.0, score: 1.0 };
  }
}

export function clampToBounds(
  x: number,
  z: number,
  bounds: Bounds2D = PLAYFIELD_BOUNDS,
  marginX = 1.0,
  marginZ = marginX,
): { x: number; z: number } {
  return {
    x: Math.max(bounds.minX + marginX, Math.min(bounds.maxX - marginX, x)),
    z: Math.max(bounds.minZ + marginZ, Math.min(bounds.maxZ - marginZ, z)),
  };
}

/**
 * Computes the horizontal half-span visible at world plane (y = 0, z)
 * for a centered perspective camera looking down at (0, 0, lookZ).
 */
export function computeVisibleHalfWidth(params: {
  camY: number;
  camZ: number;
  lookZ: number;
  fovDeg: number;
  aspect: number;
  z: number;
  camFollowFactor?: number;
}): number {
  const { camY, camZ, lookZ, fovDeg, aspect, z } = params;
  const dy = -camY;
  const dz = lookZ - camZ;
  const len = Math.hypot(dy, dz) || 1;
  const dirY = dy / len;
  const dirZ = dz / len;
  const depth = Math.max(1, -camY * dirY + (z - camZ) * dirZ);
  const fovRad = (fovDeg * Math.PI) / 180;
  const rawHalfW = depth * Math.tan(fovRad / 2) * Math.max(0.3, aspect);
  const follow = Math.max(0, Math.min(0.4, params.camFollowFactor ?? 0));
  return rawHalfW / (1 - follow);
}

/**
 * Computes player bounds that match the actual visible viewport width at depth z
 * so the ship can reach the full left/right edges on wide/landscape displays
 * while staying cleanly on-screen on narrow portrait screens.
 */
export function computeDynamicPlayerBounds(params: {
  camY: number;
  camZ: number;
  lookZ: number;
  fovDeg: number;
  aspect: number;
  z: number;
  camFollowFactor?: number;
  baseBounds?: Bounds2D;
  maxHalfWidth?: number;
}): Bounds2D {
  const base = params.baseBounds ?? PLAYFIELD_BOUNDS;
  const visibleHalf = computeVisibleHalfWidth(params);
  const cap = params.maxHalfWidth ?? 36;
  const halfX = Math.max(8, Math.min(cap, visibleHalf));
  return {
    minX: -halfX,
    maxX: halfX,
    minZ: base.minZ,
    maxZ: base.maxZ,
  };
}

export function circleCollision(
  ax: number,
  az: number,
  ar: number,
  bx: number,
  bz: number,
  br: number,
): boolean {
  const dx = ax - bx;
  const dz = az - bz;
  const r = ar + br;
  return dx * dx + dz * dz <= r * r;
}

/**
 * Pure defensive damage computation: armor mitigates raw damage, shield absorbs first,
 * overflow hits hull. Invulnerability blocks damage cleanly.
 */
export function applyPlayerDamage(state: DefenseState, rawDamage: number): DamageResult {
  if (state.invulnTimer > 0 || rawDamage <= 0) {
    return {
      hp: state.hp,
      shield: state.shield,
      shieldAbsorbed: 0,
      hullDamage: 0,
      destroyed: false,
      lifeLost: false,
      lives: state.lives,
      invulnTimer: state.invulnTimer,
    };
  }

  const clampedArmor = Math.max(0, Math.min(0.6, state.armor));
  const mitigated = Math.max(1, rawDamage * (1 - clampedArmor));
  const shieldAbsorbed = Math.min(state.shield, mitigated);
  const nextShield = Math.max(0, state.shield - shieldAbsorbed);
  const overflow = Math.max(0, mitigated - shieldAbsorbed);
  const nextHp = Math.max(0, state.hp - overflow);

  if (nextHp <= 0) {
    const nextLives = Math.max(0, state.lives - 1);
    if (nextLives > 0) {
      return {
        hp: state.maxHp,
        shield: state.maxShield * 0.75,
        shieldAbsorbed,
        hullDamage: overflow,
        destroyed: false,
        lifeLost: true,
        lives: nextLives,
        invulnTimer: 2.2,
      };
    }
    return {
      hp: 0,
      shield: 0,
      shieldAbsorbed,
      hullDamage: overflow,
      destroyed: true,
      lifeLost: true,
      lives: 0,
      invulnTimer: 0,
    };
  }

  return {
    hp: nextHp,
    shield: nextShield,
    shieldAbsorbed,
    hullDamage: overflow,
    destroyed: false,
    lifeLost: false,
    lives: state.lives,
    invulnTimer: 0.45,
  };
}

export function computeScoreGain(
  baseScore: number,
  combo: number,
  difficulty: Difficulty,
): number {
  const comboFactor = Math.min(4.0, 1 + Math.max(0, combo - 1) * 0.15);
  const diffMult = getDifficultyMultipliers(difficulty).score;
  return Math.round(baseScore * comboFactor * diffMult);
}

export function getNextWeaponId(
  current: WeaponId,
  unlocked: Record<WeaponId, boolean>,
  direction: 1 | -1,
): WeaponId {
  const startIdx = WEAPON_ORDER.indexOf(current);
  if (startIdx < 0) return 'machine_gun';
  const len = WEAPON_ORDER.length;
  for (let step = 1; step <= len; step++) {
    const idx = (startIdx + direction * step + len) % len;
    const candidate = WEAPON_ORDER[idx];
    if (unlocked[candidate] && candidate !== 'nova') {
      return candidate;
    }
  }
  return current;
}

export function canFireWeapon(params: {
  weaponId: WeaponId;
  unlocked: boolean;
  cooldown: number;
  energy: number;
  ammo: number;
}): boolean {
  const def = WEAPONS[params.weaponId];
  if (!params.unlocked) return false;
  if (params.cooldown > 0) return false;
  if (def.usesAmmo && params.ammo <= 0) return false;
  if (def.energyCost > 0 && params.energy < def.energyCost) return false;
  return true;
}

export function computeWeaponStats(
  weaponId: WeaponId,
  weaponLevel: number,
  upgrades: ShipUpgrades,
  tempDamageBonus: number,
  tempFireRateBonus: number,
): { damage: number; cooldown: number; projectileSpeed: number } {
  const def = WEAPONS[weaponId];
  const dmgMult = 1 + weaponLevel * 0.18 + upgrades.weaponLevel * 0.14 + tempDamageBonus;
  const rofMult = 1 + upgrades.fireRateLevel * 0.1 + tempFireRateBonus;
  return {
    damage: Math.round(def.damage * dmgMult),
    cooldown: Math.max(0.06, def.cooldown / rofMult),
    projectileSpeed: def.projectileSpeed,
  };
}

/**
 * Pure homing steering angle interpolation.
 */
export function steerAngle(
  currentAngle: number,
  fromX: number,
  fromZ: number,
  targetX: number,
  targetZ: number,
  turnRate: number,
  dt: number,
): number {
  const desired = Math.atan2(targetX - fromX, targetZ - fromZ);
  let diff = desired - currentAngle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const maxTurn = turnRate * dt;
  const delta = Math.max(-maxTurn, Math.min(maxTurn, diff));
  return currentAngle + delta;
}

/**
 * Computes current boss phase (1..totalPhases) from HP ratio.
 */
export function getBossPhase(hp: number, maxHp: number, totalPhases: number): number {
  if (maxHp <= 0 || totalPhases <= 1) return 1;
  const ratio = Math.max(0, Math.min(1, hp / maxHp));
  const elapsedFraction = 1 - ratio;
  const rawPhase = Math.floor(elapsedFraction * totalPhases) + 1;
  return Math.max(1, Math.min(totalPhases, rawPhase));
}

export function computeUpgradeCost(currentLevel: number): number {
  return currentLevel + 1;
}

export interface WaveProgressionState {
  waveIndex: number;
  waveSpawned: boolean;
  waveDelayTimer: number;
  bossWarningTimer: number;
  bossSpawned: boolean;
}

export type WaveProgressionAction =
  | 'none'
  | 'spawn_wave'
  | 'start_boss_warning'
  | 'spawn_boss'
  | 'complete_mission';

/**
 * Pure mission wave/boss progression step.
 * Keeps `bossSpawned` false during the warning countdown so the boss ALWAYS spawns
 * once the warning timer expires (fixing the Mission 7 / Mission 10 soft-lock).
 */
export function stepWaveProgression(params: {
  state: WaveProgressionState;
  dt: number;
  totalWaves: number;
  waveDelays: number[];
  hasBoss: boolean;
  enemiesRemaining: number;
  bossActive: boolean;
  bossWarningDuration?: number;
}): { state: WaveProgressionState; action: WaveProgressionAction } {
  const s: WaveProgressionState = { ...params.state };
  const warningDuration = params.bossWarningDuration ?? 1.9;

  if (s.bossWarningTimer > 0) {
    s.bossWarningTimer -= params.dt;
    if (s.bossWarningTimer <= 0) {
      s.bossWarningTimer = 0;
      if (params.hasBoss && !s.bossSpawned) {
        s.bossSpawned = true;
        return { state: s, action: 'spawn_boss' };
      }
    }
    return { state: s, action: 'none' };
  }

  if (s.waveIndex < params.totalWaves) {
    if (!s.waveSpawned) {
      s.waveDelayTimer -= params.dt;
      if (s.waveDelayTimer <= 0) {
        s.waveDelayTimer = 0;
        s.waveSpawned = true;
        return { state: s, action: 'spawn_wave' };
      }
    } else if (params.enemiesRemaining === 0) {
      s.waveIndex += 1;
      s.waveSpawned = false;
      s.waveDelayTimer = s.waveIndex < params.totalWaves ? (params.waveDelays[s.waveIndex] ?? 0.8) : 0.8;
    }
    return { state: s, action: 'none' };
  }

  // All waves cleared
  if (params.hasBoss) {
    if (!s.bossSpawned) {
      s.bossWarningTimer = warningDuration;
      return { state: s, action: 'start_boss_warning' };
    }
    // Safeguard: boss was spawned and is no longer active -> complete mission
    if (!params.bossActive) {
      return { state: s, action: 'complete_mission' };
    }
    return { state: s, action: 'none' };
  }

  if (params.enemiesRemaining === 0) {
    return { state: s, action: 'complete_mission' };
  }
  return { state: s, action: 'none' };
}

export function selectRandomPowerUp(
  missionId: number,
  unlockedWeapons: Record<WeaponId, boolean>,
  rng: () => number = Math.random,
): PowerUpType {
  // Prioritize weapon drops the player hasn't unlocked yet on early missions
  const weights: Array<{ type: PowerUpType; w: number }> = [];
  for (const def of POWERUP_LIST) {
    let w = def.rarityWeight;
    if (def.type === 'weapon_laser' && !unlockedWeapons.laser) w *= missionId >= 1 ? 2.4 : 1.0;
    if (def.type === 'weapon_spread' && !unlockedWeapons.spread) w *= missionId >= 1 ? 2.2 : 1.0;
    if (def.type === 'weapon_homing' && !unlockedWeapons.homing) w *= missionId >= 2 ? 2.2 : 0.4;
    if (def.type === 'weapon_plasma' && !unlockedWeapons.plasma) w *= missionId >= 3 ? 2.1 : 0.35;
    if (def.type === 'weapon_electric' && !unlockedWeapons.electric) w *= missionId >= 4 ? 2.0 : 0.3;
    if (def.type === 'weapon_nova' && missionId < 2) w *= 0.45;
    if (def.type === 'extra_life' && missionId < 2) w *= 0.35;
    if (w > 0) weights.push({ type: def.type, w });
  }

  const total = weights.reduce((acc, item) => acc + item.w, 0);
  let roll = rng() * total;
  for (const item of weights) {
    roll -= item.w;
    if (roll <= 0) return item.type;
  }
  return 'health_restore';
}

export function createDefaultSaveData(): SaveData {
  return {
    highScore: 0,
    unlockedMission: 1,
    completedMissions: [],
    upgradePoints: 0,
    upgrades: {
      hullLevel: 0,
      shieldLevel: 0,
      weaponLevel: 0,
      fireRateLevel: 0,
      speedLevel: 0,
    },
    settings: {
      difficulty: 'normal',
      quality: 'high',
      musicVolume: 0.42,
      sfxVolume: 0.65,
      muted: false,
      mouseControl: true,
      screenShake: true,
    },
  };
}

export function sanitizeSaveData(raw: unknown): SaveData {
  const defaults = createDefaultSaveData();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Record<string, unknown>;
  const clampInt = (val: unknown, min: number, max: number, fallback: number): number => {
    if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
    return Math.max(min, Math.min(max, Math.round(val)));
  };
  const clampFloat = (val: unknown, min: number, max: number, fallback: number): number => {
    if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
    return Math.max(min, Math.min(max, val));
  };

  const completedRaw = Array.isArray(obj.completedMissions) ? obj.completedMissions : [];
  const completedMissions = Array.from(
    new Set(
      completedRaw
        .filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
        .map((n) => Math.max(1, Math.min(10, Math.round(n)))),
    ),
  ).sort((a, b) => a - b);

  const up = (obj.upgrades && typeof obj.upgrades === 'object'
    ? obj.upgrades
    : {}) as Record<string, unknown>;
  const st = (obj.settings && typeof obj.settings === 'object'
    ? obj.settings
    : {}) as Record<string, unknown>;

  const difficulty: Difficulty =
    st.difficulty === 'easy' || st.difficulty === 'normal' || st.difficulty === 'hard'
      ? st.difficulty
      : defaults.settings.difficulty;

  const quality =
    st.quality === 'low' || st.quality === 'medium' || st.quality === 'high'
      ? st.quality
      : defaults.settings.quality;

  return {
    highScore: clampInt(obj.highScore, 0, 99999999, 0),
    unlockedMission: clampInt(obj.unlockedMission, 1, 10, 1),
    completedMissions,
    upgradePoints: clampInt(obj.upgradePoints, 0, 999, 0),
    upgrades: {
      hullLevel: clampInt(up.hullLevel, 0, 5, 0),
      shieldLevel: clampInt(up.shieldLevel, 0, 5, 0),
      weaponLevel: clampInt(up.weaponLevel, 0, 5, 0),
      fireRateLevel: clampInt(up.fireRateLevel, 0, 5, 0),
      speedLevel: clampInt(up.speedLevel, 0, 5, 0),
    },
    settings: {
      difficulty,
      quality,
      musicVolume: clampFloat(st.musicVolume, 0, 1, defaults.settings.musicVolume),
      sfxVolume: clampFloat(st.sfxVolume, 0, 1, defaults.settings.sfxVolume),
      muted: typeof st.muted === 'boolean' ? st.muted : defaults.settings.muted,
      mouseControl:
        typeof st.mouseControl === 'boolean' ? st.mouseControl : defaults.settings.mouseControl,
      screenShake:
        typeof st.screenShake === 'boolean' ? st.screenShake : defaults.settings.screenShake,
    },
  };
}
