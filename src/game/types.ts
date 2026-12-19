export type GameScreenState =
  | 'title'
  | 'playing'
  | 'paused'
  | 'mission_complete'
  | 'campaign_complete'
  | 'game_over';

export type ModalView = 'none' | 'missions' | 'settings' | 'upgrades';

export type Difficulty = 'easy' | 'normal' | 'hard';
export type GraphicsQuality = 'low' | 'medium' | 'high';

export type WeaponId =
  | 'machine_gun'
  | 'laser'
  | 'homing'
  | 'plasma'
  | 'spread'
  | 'electric'
  | 'nova';

export type EnemyTypeId =
  | 'drone'
  | 'insect'
  | 'heavy'
  | 'kamikaze'
  | 'sniper'
  | 'shielded'
  | 'elite';

export type BossTypeId = 'hive_queen' | 'overlord';

export type MovementPattern =
  | 'formation'
  | 'sweep_h'
  | 'dive_v'
  | 'circle'
  | 'sine'
  | 'drift'
  | 'chase'
  | 'hover_snipe';

export type PowerUpType =
  | 'weapon_laser'
  | 'weapon_homing'
  | 'weapon_plasma'
  | 'weapon_spread'
  | 'weapon_electric'
  | 'weapon_nova'
  | 'upgrade_damage'
  | 'upgrade_firerate'
  | 'upgrade_multishot'
  | 'upgrade_speed'
  | 'upgrade_ammo'
  | 'shield_restore'
  | 'health_restore'
  | 'invulnerable'
  | 'armor_up'
  | 'extra_life'
  | 'energy'
  | 'score_bonus'
  | 'special_charge';

export type EnvironmentTheme =
  | 'outer_rim'
  | 'bio_sector'
  | 'asteroid_belt'
  | 'the_hive'
  | 'dark_nebula'
  | 'alien_fleet'
  | 'guardian_rift'
  | 'reactor_core'
  | 'invasion_front'
  | 'overlord_citadel';

export interface WeaponDef {
  id: WeaponId;
  keyIndex: number; // 1..7
  name: string;
  shortName: string;
  role: string;
  damage: number;
  cooldown: number; // seconds
  projectileSpeed: number;
  energyCost: number; // 0 for basic
  usesAmmo: boolean;
  maxAmmo: number;
  color: string;
  hexColor: number;
  unlockedByDefault: boolean;
}

export interface EnemyDef {
  id: EnemyTypeId;
  name: string;
  maxHp: number;
  shield: number;
  speed: number;
  damage: number;
  fireInterval: number;
  projectileSpeed: number;
  score: number;
  radius: number;
  dropChance: number;
  color: string;
  hexColor: number;
}

export interface BossDef {
  id: BossTypeId;
  name: string;
  subtitle: string;
  maxHp: number;
  phases: number;
  score: number;
  radius: number;
  color: string;
  hexColor: number;
}

export interface WaveDef {
  delay: number; // seconds after previous wave cleared or started
  enemyType: EnemyTypeId;
  count: number;
  pattern: MovementPattern;
  spawnSide: 'top' | 'left' | 'right' | 'sides' | 'spread';
  hpScale?: number;
  speedScale?: number;
  escortType?: EnemyTypeId;
  escortCount?: number;
}

export interface MissionDef {
  id: number; // 1..10
  code: string;
  name: string;
  description: string;
  environment: EnvironmentTheme;
  difficultyLabel: string;
  objectiveText: string;
  hpMultiplier: number;
  damageMultiplier: number;
  dropRateMultiplier: number;
  asteroidDensity: number; // 0..1
  hazardChance: number; // 0..1
  unlockWeaponOnStart?: WeaponId;
  boss?: BossTypeId;
  waves: WaveDef[];
  rewardScore: number;
  rewardUpgradePoints: number;
  bgColor: string;
  nebulaPrimary: string;
  nebulaSecondary: string;
  planetColor: string;
  planetAccent: string;
  hasRingedPlanet: boolean;
  hasHiveStructures: boolean;
  fogDensity: number;
}

export interface GameSettings {
  difficulty: Difficulty;
  quality: GraphicsQuality;
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  muted: boolean;
  mouseControl: boolean;
  screenShake: boolean;
}

export interface ShipUpgrades {
  hullLevel: number;      // 0..5
  shieldLevel: number;    // 0..5
  weaponLevel: number;    // 0..5
  fireRateLevel: number;  // 0..5
  speedLevel: number;     // 0..5
}

export interface SaveData {
  highScore: number;
  unlockedMission: number; // 1..10
  completedMissions: number[];
  upgradePoints: number;
  upgrades: ShipUpgrades;
  settings: GameSettings;
}

export interface WeaponHudState {
  id: WeaponId;
  keyIndex: number;
  name: string;
  shortName: string;
  role: string;
  unlocked: boolean;
  level: number;
  ammo: number;
  maxAmmo: number;
  cooldownRatio: number; // 0 ready, 1 cooling
  color: string;
  usesAmmo: boolean;
  energyCost: number;
}

export interface HudSnapshot {
  screen: GameScreenState;
  score: number;
  highScore: number;
  combo: number;
  comboTimer: number; // 0..1
  hp: number;
  maxHp: number;
  hpGhost: number;
  shield: number;
  maxShield: number;
  armor: number;
  energy: number;
  maxEnergy: number;
  lives: number;
  maxLives: number;
  invulnTimer: number;
  boostCooldownRatio: number; // 0 ready
  specialCharges: number;
  activeWeapon: WeaponId;
  weapons: WeaponHudState[];
  missionId: number;
  missionName: string;
  missionCode: string;
  objectiveText: string;
  waveIndex: number;
  totalWaves: number;
  progressRatio: number; // 0..1
  enemiesRemaining: number;
  bossActive: boolean;
  bossName: string;
  bossSubtitle: string;
  bossHp: number;
  bossMaxHp: number;
  bossPhase: number;
  bossPhases: number;
  bossWarningTimer: number;
  toastText: string;
  toastColor: string;
  runTimeSec: number;
  kills: number;
  damageTaken: number;
  lastRewardPoints: number;
  lastRewardScore: number;
  unlockedNextMission: boolean;
  muted: boolean;
}

export interface Bounds2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}
