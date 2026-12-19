import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPlayerDamage,
  canFireWeapon,
  circleCollision,
  clampToBounds,
  computeDynamicPlayerBounds,
  computeScoreGain,
  computeUpgradeCost,
  computeVisibleHalfWidth,
  computeWeaponStats,
  getBossPhase,
  getNextWeaponId,
  PLAYFIELD_BOUNDS,
  sanitizeSaveData,
  selectRandomPowerUp,
  steerAngle,
  stepWaveProgression,
} from './rules';

test('clampToBounds keeps player inside battlefield with margin', () => {
  const clamped = clampToBounds(99, -99, PLAYFIELD_BOUNDS, 1.2);
  assert.equal(clamped.x, PLAYFIELD_BOUNDS.maxX - 1.2);
  assert.equal(clamped.z, PLAYFIELD_BOUNDS.minZ + 1.2);
});

test('computeDynamicPlayerBounds lets player reach full left/right viewport edges across aspects', () => {
  const desktop = computeDynamicPlayerBounds({
    camY: 28.5,
    camZ: 16.5,
    lookZ: -0.5,
    fovDeg: 46,
    aspect: 1220 / 900,
    z: 8.4,
    camFollowFactor: 0.12,
  });
  const landscape = computeDynamicPlayerBounds({
    camY: 28.5,
    camZ: 16.5,
    lookZ: -0.5,
    fovDeg: 46,
    aspect: 844 / 390,
    z: 8.4,
    camFollowFactor: 0.12,
  });
  const portrait = computeDynamicPlayerBounds({
    camY: 28.5,
    camZ: 16.5,
    lookZ: -0.5,
    fovDeg: 82,
    aspect: 390 / 844,
    z: 8.4,
    camFollowFactor: 0.12,
  });

  // Desktop and wide/landscape must allow moving far past old -14.5 wall on the left
  assert.ok(desktop.minX < -17, `Expected desktop minX < -17, got ${desktop.minX}`);
  assert.ok(landscape.minX < desktop.minX - 6, `Expected landscape minX much wider than desktop`);
  assert.equal(desktop.minX, -desktop.maxX);

  // Portrait stays narrower than desktop so wings remain inside the phone viewport
  assert.ok(portrait.minX > desktop.minX, `Expected portrait bounds narrower than desktop`);
  const rawHalf = computeVisibleHalfWidth({
    camY: 28.5,
    camZ: 16.5,
    lookZ: -0.5,
    fovDeg: 46,
    aspect: 1220 / 900,
    z: 0,
  });
  assert.ok(rawHalf > 18 && rawHalf < 21);
});

test('circleCollision detects overlap and separation', () => {
  assert.equal(circleCollision(0, 0, 1, 1.5, 0, 1), true);
  assert.equal(circleCollision(0, 0, 1, 2.5, 0, 1), false);
});

test('applyPlayerDamage absorbs with shield first and applies armor reduction', () => {
  const res = applyPlayerDamage(
    { hp: 100, maxHp: 100, shield: 40, maxShield: 60, armor: 0.25, lives: 3, invulnTimer: 0 },
    40,
  );
  // 40 * 0.75 = 30 damage -> all absorbed by shield
  assert.equal(res.shieldAbsorbed, 30);
  assert.equal(res.shield, 10);
  assert.equal(res.hp, 100);
  assert.equal(res.lifeLost, false);
  assert.equal(res.destroyed, false);
});

test('applyPlayerDamage decrements lives and triggers respawn invulnerability before gameover', () => {
  const lifeLost = applyPlayerDamage(
    { hp: 20, maxHp: 100, shield: 0, maxShield: 60, armor: 0, lives: 2, invulnTimer: 0 },
    50,
  );
  assert.equal(lifeLost.lifeLost, true);
  assert.equal(lifeLost.destroyed, false);
  assert.equal(lifeLost.lives, 1);
  assert.equal(lifeLost.hp, 100);
  assert.ok(lifeLost.invulnTimer > 1);

  const gameOver = applyPlayerDamage(
    { hp: 20, maxHp: 100, shield: 0, maxShield: 60, armor: 0, lives: 1, invulnTimer: 0 },
    50,
  );
  assert.equal(gameOver.destroyed, true);
  assert.equal(gameOver.lives, 0);
  assert.equal(gameOver.hp, 0);
});

test('applyPlayerDamage ignores damage while invulnerable', () => {
  const res = applyPlayerDamage(
    { hp: 80, maxHp: 100, shield: 0, maxShield: 60, armor: 0, lives: 2, invulnTimer: 1.5 },
    100,
  );
  assert.equal(res.hp, 80);
  assert.equal(res.hullDamage, 0);
});

test('computeScoreGain scales with combo and difficulty', () => {
  assert.equal(computeScoreGain(100, 1, 'normal'), 100);
  assert.ok(computeScoreGain(100, 5, 'normal') > 150);
  assert.ok(computeScoreGain(100, 1, 'hard') > computeScoreGain(100, 1, 'easy'));
});

test('weapon switching skips locked weapons and nova special slot', () => {
  const unlocked = {
    machine_gun: true,
    laser: true,
    homing: false,
    plasma: true,
    spread: false,
    electric: false,
    nova: true,
  };
  assert.equal(getNextWeaponId('machine_gun', unlocked, 1), 'laser');
  assert.equal(getNextWeaponId('laser', unlocked, 1), 'plasma');
  assert.equal(getNextWeaponId('plasma', unlocked, 1), 'machine_gun');
  assert.equal(getNextWeaponId('machine_gun', unlocked, -1), 'plasma');
});

test('canFireWeapon enforces unlock, cooldown, ammo, and energy', () => {
  assert.equal(
    canFireWeapon({ weaponId: 'machine_gun', unlocked: true, cooldown: 0, energy: 0, ammo: 0 }),
    true,
  );
  assert.equal(
    canFireWeapon({ weaponId: 'laser', unlocked: true, cooldown: 0, energy: 2, ammo: 0 }),
    false,
  );
  assert.equal(
    canFireWeapon({ weaponId: 'homing', unlocked: true, cooldown: 0, energy: 100, ammo: 0 }),
    false,
  );
  assert.equal(
    canFireWeapon({ weaponId: 'plasma', unlocked: false, cooldown: 0, energy: 100, ammo: 10 }),
    false,
  );
});

test('computeWeaponStats applies upgrades and caps minimum cooldown', () => {
  const base = computeWeaponStats(
    'machine_gun',
    0,
    { hullLevel: 0, shieldLevel: 0, weaponLevel: 0, fireRateLevel: 0, speedLevel: 0 },
    0,
    0,
  );
  const boosted = computeWeaponStats(
    'machine_gun',
    3,
    { hullLevel: 0, shieldLevel: 0, weaponLevel: 2, fireRateLevel: 5, speedLevel: 0 },
    0.5,
    1.5,
  );
  assert.ok(boosted.damage > base.damage);
  assert.ok(boosted.cooldown >= 0.06);
  assert.ok(boosted.cooldown < base.cooldown);
});

test('steerAngle turns smoothly toward target within turn rate', () => {
  const next = steerAngle(0, 0, 0, 10, 0, 2.0, 0.25);
  assert.ok(next > 0 && next <= 0.5001);
});

test('getBossPhase maps HP ratio across phases accurately', () => {
  assert.equal(getBossPhase(1000, 1000, 4), 1);
  assert.equal(getBossPhase(700, 1000, 4), 2);
  assert.equal(getBossPhase(400, 1000, 4), 3);
  assert.equal(getBossPhase(100, 1000, 4), 4);
  assert.equal(getBossPhase(0, 1000, 4), 4);
});

test('selectRandomPowerUp returns valid collectible and respects deterministic rng', () => {
  const unlocked = {
    machine_gun: true,
    laser: false,
    homing: false,
    plasma: false,
    spread: false,
    electric: false,
    nova: true,
  };
  const drop = selectRandomPowerUp(1, unlocked, () => 0.05);
  assert.equal(typeof drop, 'string');
  assert.ok(drop.length > 0);
});

test('computeUpgradeCost scales linearly and sanitizeSaveData guards bad storage', () => {
  assert.equal(computeUpgradeCost(0), 1);
  assert.equal(computeUpgradeCost(3), 4);
  const clean = sanitizeSaveData({
    highScore: -50,
    unlockedMission: 99,
    completedMissions: [1, 1, 2, 'bad', 14],
    upgrades: { hullLevel: 8 },
    settings: { difficulty: 'extreme', musicVolume: 4 },
  });
  assert.equal(clean.highScore, 0);
  assert.equal(clean.unlockedMission, 10);
  assert.deepEqual(clean.completedMissions, [1, 2, 10]);
  assert.equal(clean.upgrades.hullLevel, 5);
  assert.equal(clean.settings.difficulty, 'normal');
  assert.equal(clean.settings.musicVolume, 1);
});

test('stepWaveProgression advances 2-wave boss mission (M-07/M-10) through warning to boss spawn and completion', () => {
  let state = {
    waveIndex: 0,
    waveSpawned: false,
    waveDelayTimer: 0.2,
    bossWarningTimer: 0,
    bossSpawned: false,
  };

  // Wave 1 spawns
  let r = stepWaveProgression({
    state,
    dt: 0.25,
    totalWaves: 2,
    waveDelays: [0.9, 1.1],
    hasBoss: true,
    enemiesRemaining: 0,
    bossActive: false,
  });
  state = r.state;
  assert.equal(r.action, 'spawn_wave');
  assert.equal(state.waveIndex, 0);
  assert.equal(state.waveSpawned, true);

  // Wave 1 cleared -> enters wave 2 delay
  r = stepWaveProgression({
    state,
    dt: 0.016,
    totalWaves: 2,
    waveDelays: [0.9, 1.1],
    hasBoss: true,
    enemiesRemaining: 0,
    bossActive: false,
  });
  state = r.state;
  assert.equal(r.action, 'none');
  assert.equal(state.waveIndex, 1);
  assert.equal(state.waveSpawned, false);

  // Wave 2 spawns
  r = stepWaveProgression({
    state,
    dt: 1.2,
    totalWaves: 2,
    waveDelays: [0.9, 1.1],
    hasBoss: true,
    enemiesRemaining: 0,
    bossActive: false,
  });
  state = r.state;
  assert.equal(r.action, 'spawn_wave');
  assert.equal(state.waveIndex, 1);

  // Wave 2 cleared -> waveIndex reaches 2
  r = stepWaveProgression({
    state,
    dt: 0.016,
    totalWaves: 2,
    waveDelays: [0.9, 1.1],
    hasBoss: true,
    enemiesRemaining: 0,
    bossActive: false,
  });
  state = r.state;
  assert.equal(state.waveIndex, 2);

  // Triggers boss warning without prematurely marking bossSpawned true
  r = stepWaveProgression({
    state,
    dt: 0.016,
    totalWaves: 2,
    waveDelays: [0.9, 1.1],
    hasBoss: true,
    enemiesRemaining: 0,
    bossActive: false,
  });
  state = r.state;
  assert.equal(r.action, 'start_boss_warning');
  assert.equal(state.bossSpawned, false);
  assert.ok(state.bossWarningTimer > 0);

  // During warning countdown -> none
  r = stepWaveProgression({
    state,
    dt: 0.5,
    totalWaves: 2,
    waveDelays: [0.9, 1.1],
    hasBoss: true,
    enemiesRemaining: 0,
    bossActive: false,
  });
  state = r.state;
  assert.equal(r.action, 'none');
  assert.equal(state.bossSpawned, false);

  // Warning finishes -> MUST spawn boss!
  r = stepWaveProgression({
    state,
    dt: 2.0,
    totalWaves: 2,
    waveDelays: [0.9, 1.1],
    hasBoss: true,
    enemiesRemaining: 0,
    bossActive: false,
  });
  state = r.state;
  assert.equal(r.action, 'spawn_boss');
  assert.equal(state.bossSpawned, true);

  // While boss is alive -> none
  r = stepWaveProgression({
    state,
    dt: 0.016,
    totalWaves: 2,
    waveDelays: [0.9, 1.1],
    hasBoss: true,
    enemiesRemaining: 0,
    bossActive: true,
  });
  assert.equal(r.action, 'none');

  // Once boss is defeated (no longer active) -> completes mission
  r = stepWaveProgression({
    state,
    dt: 0.016,
    totalWaves: 2,
    waveDelays: [0.9, 1.1],
    hasBoss: true,
    enemiesRemaining: 0,
    bossActive: false,
  });
  assert.equal(r.action, 'complete_mission');
});

test('stepWaveProgression completes non-boss missions after final wave is cleared', () => {
  const r = stepWaveProgression({
    state: {
      waveIndex: 4,
      waveSpawned: false,
      waveDelayTimer: 0,
      bossWarningTimer: 0,
      bossSpawned: false,
    },
    dt: 0.016,
    totalWaves: 4,
    waveDelays: [0.8, 1.0, 1.0, 1.0],
    hasBoss: false,
    enemiesRemaining: 0,
    bossActive: false,
  });
  assert.equal(r.action, 'complete_mission');
});
