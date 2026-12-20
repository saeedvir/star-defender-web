import * as THREE from 'three';
import { AudioManager } from '../audio/AudioManager';
import { BOSSES, ENEMIES } from '../data/enemies';
import { MISSIONS } from '../data/missions';
import { POWERUPS } from '../data/powerups';
import { WEAPON_ORDER, WEAPONS } from '../data/weapons';
import { EffectsPool } from '../effects/EffectsPool';
import {
  buildPlayerShip,
  createAsteroidGeometry,
  createBossRigInstance,
  createEnemyRigInstance,
  createPowerUpMeshInstance,
  type BossRig,
  type EnemyRig,
  type PlayerShipRig,
} from '../world/models';
import { createProceduralTextures, type ProceduralTextureSet } from '../world/textures';
import { WorldScene } from '../world/WorldScene';
import {
  applyPlayerDamage,
  canFireWeapon,
  circleCollision,
  clampToBounds,
  computeDynamicPlayerBounds,
  computeScoreGain,
  computeWeaponStats,
  getBossPhase,
  getDifficultyMultipliers,
  getNextWeaponId,
  PLAYFIELD_BOUNDS,
  selectRandomPowerUp,
  steerAngle,
  stepWaveProgression,
} from './rules';
import { SaveManager } from './SaveManager';
import type {
  BossTypeId,
  EnemyTypeId,
  GameScreenState,
  GameSettings,
  HudSnapshot,
  MissionDef,
  MovementPattern,
  PowerUpType,
  SaveData,
  ShipUpgrades,
  WeaponHudState,
  WeaponId,
} from './types';

interface Projectile {
  active: boolean;
  fromPlayer: boolean;
  weaponId: WeaponId;
  x: number;
  z: number;
  vx: number;
  vz: number;
  angle: number;
  damage: number;
  radius: number;
  life: number;
  piercing: boolean;
  splashRadius: number;
  homing: boolean;
  hitIds: Set<number>;
  mesh: THREE.Mesh;
}

interface EnemyEntity {
  id: number;
  type: EnemyTypeId;
  x: number;
  z: number;
  vx: number;
  vz: number;
  anchorX: number;
  anchorZ: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  speed: number;
  damage: number;
  fireTimer: number;
  fireInterval: number;
  telegraphTimer: number;
  projSpeed: number;
  score: number;
  radius: number;
  dropChance: number;
  pattern: MovementPattern;
  age: number;
  phaseOffset: number;
  hitFlash: number;
  rig: EnemyRig;
}

interface BossEntity {
  type: BossTypeId;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  phase: number;
  phases: number;
  radius: number;
  age: number;
  entering: boolean;
  dying: boolean;
  deathTimer: number;
  attackTimer: number;
  patternIndex: number;
  telegraphTimer: number;
  hitFlash: number;
  rig: BossRig;
}

interface PowerUpEntity {
  type: PowerUpType;
  x: number;
  z: number;
  vz: number;
  vx: number;
  age: number;
  mesh: THREE.Group;
}

interface HazardAsteroid {
  x: number;
  z: number;
  vx: number;
  vz: number;
  rx: number;
  ry: number;
  vrx: number;
  vry: number;
  radius: number;
  hp: number;
  mesh: THREE.Mesh;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

// Phones/tablets: cap fragment cost (DPR, MSAA, shadows) — mobile GPUs are far more
// fill-rate bound than desktops, and the default 'high' quality targeted desktops.
function detectMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const touchPoints = navigator.maxTouchPoints || 0;
  // iPadOS reports a desktop UA; catch it via touch points + Apple vendor
  const iPadOs = /Macintosh/i.test(ua) && touchPoints > 1;
  return (
    /Android|iPhone|iPad|iPod|Mobile|Silk/i.test(ua) ||
    iPadOs ||
    (touchPoints > 1 &&
      Math.min(window.screen?.width || 0, window.screen?.height || 0) < 820)
  );
}

export class GameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private world: WorldScene;
  private effects: EffectsPool;
  private audio = new AudioManager();
  private isSoftwareGl: boolean;
  private isMobileDevice: boolean;
  private resizeObserver: ResizeObserver;

  private frameId = 0;
  private lastTimestamp = 0;
  private disposed = false;

  // Adaptive resolution (hardware GL only): tracks frame rate and scales the
  // render target up/down between 0.7x and the quality cap so weak GPUs keep
  // a smooth frame rate instead of dropping every other frame.
  private resolutionCap = 2.0;
  private adaptiveDpr = 1.0;
  private fpsFrames = 0;
  private fpsTime = 0;
  private fpsLowStreak = 0;
  private fpsHighStreak = 0;
  private lastResolutionChange = 0;

  // WebGL context loss (mobile GPUs kill GL contexts under memory pressure, e.g.
  // during the effects-heavy boss death) — without preventDefault + recovery the
  // renderer stops drawing and the game freezes on the last frame.
  private contextLost = false;
  private handleContextLostBound = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };
  private handleContextRestoredBound = () => {
    this.contextLost = false;
    this.lastTimestamp = performance.now();
  };

  // Game state & persistence
  private saveData: SaveData;
  private screen: GameScreenState = 'title';
  private onHudUpdate: (snap: HudSnapshot) => void;
  private hudEmitTimer = 0;
  private hudDirty = true;

  // Player state
  private playerRig: PlayerShipRig;
  private playerX = 0;
  private playerZ = 8.4;
  private playerBank = 0;
  private playerPitch = 0;
  private hp = 100;
  private maxHp = 100;
  private hpGhost = 100;
  private shield = 60;
  private maxShield = 60;
  private shieldRegenDelay = 0;
  private shieldFlash = 0;
  private armor = 0.08;
  private energy = 100;
  private maxEnergy = 100;
  private lives = 3;
  private maxLives = 5;
  private invulnTimer = 0;
  private boostTimer = 0;
  private boostCooldown = 0;

  // Weapons
  private activeWeapon: WeaponId = 'machine_gun';
  private unlockedWeapons: Record<WeaponId, boolean> = {
    machine_gun: true,
    laser: false,
    homing: false,
    plasma: false,
    spread: false,
    electric: false,
    nova: true,
  };
  private weaponLevels: Record<WeaponId, number> = {
    machine_gun: 0,
    laser: 0,
    homing: 0,
    plasma: 0,
    spread: 0,
    electric: 0,
    nova: 0,
  };
  private weaponAmmo: Record<WeaponId, number> = {
    machine_gun: 0,
    laser: 0,
    homing: 18,
    plasma: 0,
    spread: 0,
    electric: 0,
    nova: 2,
  };
  private weaponCooldown = 0;
  private tempDamageBonus = 0;
  private tempFireRateBonus = 0;
  private extraShots = 0;

  // Score & run metrics
  private score = 0;
  private combo = 1;
  private comboTimer = 0;
  private runTimeSec = 0;
  private kills = 0;
  private damageTaken = 0;
  private lastRewardPoints = 0;
  private lastRewardScore = 0;
  private unlockedNextMission = false;

  // Mission / waves / entities
  private currentMission: MissionDef = MISSIONS[0];
  private waveIndex = 0;
  private waveDelayTimer = 0;
  private waveSpawned = false;
  private bossSpawned = false;
  private bossWarningTimer = 0;
  private hazardSpawnTimer = 3.0;
  private nextEnemyId = 1;

  private enemies: EnemyEntity[] = [];
  private boss: BossEntity | null = null;
  private powerUps: PowerUpEntity[] = [];
  private hazards: HazardAsteroid[] = [];
  private projectiles: Projectile[] = [];

  // Shared projectile geometries & materials
  private projGeos: {
    bolt: THREE.BufferGeometry;
    laser: THREE.BufferGeometry;
    missile: THREE.BufferGeometry;
    plasma: THREE.BufferGeometry;
    enemyOrb: THREE.BufferGeometry;
    asteroid: THREE.BufferGeometry;
  };
  private enemyShotMat: THREE.MeshBasicMaterial;
  private enemySniperMat: THREE.MeshBasicMaterial;
  // Shared per-weapon projectile materials — allocating (and disposing) a material
  // per bullet caused constant GC churn on mobile during heavy fire.
  private projMats: Record<WeaponId, THREE.MeshBasicMaterial>;
  private asteroidMat: THREE.MeshStandardMaterial;

  // Camera & feel
  private camShakeTrauma = 0;
  private hitstopTimer = 0;
  private elapsedClock = 0;
  private toastText = '';
  private toastColor = '#38f29c';
  private toastTimer = 0;

  // Unified input state
  private keys = new Set<string>();
  private pointerActive = false;
  private pointerDown = false;
  private pointerTargetX = 0;
  private pointerTargetZ = 8.4;
  private touchMoveX = 0;
  private touchMoveZ = 0;
  private touchFiring = false;
  private raycaster = new THREE.Raycaster();
  private playPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private ndc = new THREE.Vector2();
  private hitPoint = new THREE.Vector3();

  // Reusable math scratch (zero-GC)
  private _vec = new THREE.Vector3();

  // Bound event listeners
  private handleKeyDownBound: (e: KeyboardEvent) => void;
  private handleKeyUpBound: (e: KeyboardEvent) => void;
  private handlePointerMoveBound: (e: PointerEvent) => void;
  private handlePointerDownBound: (e: PointerEvent) => void;
  private handlePointerUpBound: () => void;
  private handleWheelBound: (e: WheelEvent) => void;
  private handleBlurBound: () => void;
  private handleVisibilityBound: () => void;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snap: HudSnapshot) => void,
    autoStart = false,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.saveData = SaveManager.load();
    this.isSoftwareGl = detectSoftwareWebGL();
    this.isMobileDevice = detectMobileDevice();

    this.renderer = new THREE.WebGLRenderer({
      // MSAA doubles bandwidth on mobile tile GPUs; at DPR >= 2 the visual gain
      // is marginal while the fill-rate cost is severe.
      antialias: !this.isSoftwareGl && !this.isMobileDevice,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.applyQualityPixelRatio();
    // Full-scene shadow pass + PCFSoft sampling in every lit material is one of
    // the biggest per-pixel costs on mobile; the top-down view barely shows it.
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !this.isMobileDevice;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLostBound, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestoredBound, false);

    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(46, w / h, 0.5, 220);
    this.camera.position.set(0, 29, 17);
    this.camera.lookAt(0, 0, -0.5);

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.world = new WorldScene(this.renderer, this.textures, this.isSoftwareGl);
    this.effects = new EffectsPool(this.world.scene);

    this.playerRig = buildPlayerShip(this.textures);
    this.playerRig.group.position.set(0, 0, 8.4);
    this.world.scene.add(this.playerRig.group);

    // Pre-build shared geometries and materials
    this.projGeos = {
      bolt: new THREE.BoxGeometry(0.18, 0.12, 1.05),
      laser: new THREE.BoxGeometry(0.24, 0.14, 3.2),
      missile: new THREE.ConeGeometry(0.18, 0.95, 6),
      plasma: new THREE.SphereGeometry(0.55, 10, 10),
      enemyOrb: new THREE.SphereGeometry(0.32, 8, 8),
      asteroid: createAsteroidGeometry(42, 1),
    };
    this.projGeos.missile.rotateX(Math.PI / 2);

    this.enemyShotMat = new THREE.MeshBasicMaterial({ color: 0xff6b52 });
    this.enemySniperMat = new THREE.MeshBasicMaterial({ color: 0xff5fd2 });
    this.projMats = {} as Record<WeaponId, THREE.MeshBasicMaterial>;
    for (const id of Object.keys(WEAPONS) as WeaponId[]) {
      this.projMats[id] = new THREE.MeshBasicMaterial({ color: WEAPONS[id].hexColor });
    }
    this.asteroidMat = new THREE.MeshStandardMaterial({
      color: 0x7a7169,
      roughness: 0.9,
      metalness: 0.14,
      bumpMap: this.textures.asteroidBump,
      bumpScale: 0.18,
    });

    this.audio.setSettings(
      this.saveData.settings.muted,
      this.saveData.settings.musicVolume,
      this.saveData.settings.sfxVolume,
    );

    this.world.applyMissionTheme(this.currentMission);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.world.scene, this.camera);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    this.handleResize();

    this.handleKeyDownBound = (e) => this.onKeyDown(e);
    this.handleKeyUpBound = (e) => this.onKeyUp(e);
    this.handlePointerMoveBound = (e) => this.onPointerMove(e);
    this.handlePointerDownBound = (e) => this.onPointerDown(e);
    this.handlePointerUpBound = () => {
      this.pointerDown = false;
    };
    this.handleWheelBound = (e) => this.onWheel(e);
    this.handleBlurBound = () => this.clearInputs();
    this.handleVisibilityBound = () => this.clearInputs();

    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMoveBound);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDownBound);
    window.addEventListener('pointerup', this.handlePointerUpBound);
    this.renderer.domElement.addEventListener('wheel', this.handleWheelBound, { passive: true });
    window.addEventListener('blur', this.handleBlurBound);
    document.addEventListener('visibilitychange', this.handleVisibilityBound);

    if (autoStart) {
      this.startMission(1);
    } else {
      this.camera.position.set(-1.5, 19.5, 13.5);
      this.camera.lookAt(1.8, -1.5, -1.2);
      this.playerRig.group.position.set(3.2, 0.5, 1.5);
      this.playerRig.group.rotation.set(0.08, -0.45, -0.22);
      this.syncBodyDataset();
      this.emitHud(true);
    }

    // Immediate first frame draw so software-WebGL and first paint always show the 3D scene
    this.world.update(0.016, 1.0);
    this.renderer.render(this.world.scene, this.camera);

    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private applyQualityPixelRatio(): void {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      return;
    }
    const q = this.saveData.settings.quality;
    // Mobile GPUs are fill-rate bound: cap the framebuffer well below device DPR
    // (phones advertise DPR 2.6-3.4; rendering native there is wasted resolution).
    const cap = q === 'low' ? 1.0 : q === 'medium' ? 1.25 : this.isMobileDevice ? 1.5 : 2.0;
    this.resolutionCap = cap;
    this.adaptiveDpr = Math.min(window.devicePixelRatio || 1, cap);
    this.renderer.setPixelRatio(this.adaptiveDpr);
  }

  private getPlayerBounds(z: number): { minX: number; maxX: number; minZ: number; maxZ: number } {
    return computeDynamicPlayerBounds({
      camY: 28.5,
      camZ: 16.5,
      lookZ: -0.5,
      fovDeg: this.camera.fov,
      aspect: this.camera.aspect,
      z,
      camFollowFactor: 0.12,
      baseBounds: PLAYFIELD_BOUNDS,
      maxHalfWidth: 34,
    });
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    // Expand vertical FOV slightly on narrow portrait screens so the full playfield width stays visible
    this.camera.fov = this.camera.aspect < 1 ? Math.min(82, 46 / Math.max(0.54, this.camera.aspect * 0.92)) : 46;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.screen === 'playing' || this.screen === 'paused') {
      const bounds = this.getPlayerBounds(this.playerZ);
      const c = clampToBounds(this.playerX, this.playerZ, bounds, 2.35, 1.35);
      this.playerX = c.x;
      this.playerZ = c.z;
      this.playerRig.group.position.set(this.playerX, 0, this.playerZ);
    }
    this.renderer.render(this.world.scene, this.camera);
  }

  private clearInputs(): void {
    this.keys.clear();
    this.pointerDown = false;
    this.touchFiring = false;
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
  }

  private syncBodyDataset(): void {
    if (this.screen === 'title') {
      document.body.dataset.state = 'title';
    } else if (this.screen === 'playing') {
      document.body.dataset.state = 'playing';
    } else if (this.screen === 'paused') {
      document.body.dataset.state = 'paused';
    } else {
      document.body.dataset.state = 'gameover';
    }
  }

  // ---------- Public API for React UI ----------

  getSaveData(): SaveData {
    return this.saveData;
  }

  updateSettings(partial: Partial<GameSettings>): void {
    this.saveData = {
      ...this.saveData,
      settings: { ...this.saveData.settings, ...partial },
    };
    SaveManager.save(this.saveData);
    this.audio.setSettings(
      this.saveData.settings.muted,
      this.saveData.settings.musicVolume,
      this.saveData.settings.sfxVolume,
    );
    this.applyQualityPixelRatio();
    this.hudDirty = true;
    this.emitHud(true);
  }

  purchaseUpgrade(key: keyof ShipUpgrades): boolean {
    const current = this.saveData.upgrades[key];
    if (current >= 5) return false;
    const cost = current + 1;
    if (this.saveData.upgradePoints < cost) return false;
    this.saveData = {
      ...this.saveData,
      upgradePoints: this.saveData.upgradePoints - cost,
      upgrades: {
        ...this.saveData.upgrades,
        [key]: current + 1,
      },
    };
    SaveManager.save(this.saveData);
    this.audio.unlock();
    this.audio.playPickup();
    return true;
  }

  resetProgress(): SaveData {
    this.saveData = SaveManager.reset();
    this.audio.setSettings(
      this.saveData.settings.muted,
      this.saveData.settings.musicVolume,
      this.saveData.settings.sfxVolume,
    );
    this.hudDirty = true;
    this.emitHud(true);
    return this.saveData;
  }

  toggleMute(): void {
    this.audio.unlock();
    this.updateSettings({ muted: !this.saveData.settings.muted });
  }

  selectWeapon(id: WeaponId): void {
    if (id === 'nova') {
      this.triggerNovaSpecial();
      return;
    }
    if (this.unlockedWeapons[id]) {
      this.activeWeapon = id;
      this.hudDirty = true;
      this.emitHud(true);
    }
  }

  setTouchMove(dx: number, dz: number): void {
    this.touchMoveX = Math.max(-1, Math.min(1, dx));
    this.touchMoveZ = Math.max(-1, Math.min(1, dz));
  }

  setTouchFire(active: boolean): void {
    this.audio.unlock();
    this.touchFiring = active;
  }

  triggerNovaSpecial(): void {
    if (this.screen !== 'playing') return;
    if (this.weaponAmmo.nova <= 0) return;
    this.audio.unlock();
    this.weaponAmmo.nova -= 1;
    this.audio.playWeapon('nova');
    this.effects.triggerNova(this.playerX, this.playerZ);
    this.camShakeTrauma = Math.min(1, this.camShakeTrauma + 0.9);
    this.hitstopTimer = 0.06;
    this.showToast('ORBITAL NOVA DEPLOYED', '#ffe073');

    // Clear all enemy projectiles
    for (const p of this.projectiles) {
      if (p.active && !p.fromPlayer) {
        this.effects.spawnBurst(p.x, p.z, 0xffe073, 2, 4, 0.5, 0.28);
        this.removeProjectileMesh(p);
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.active);

    // Massive damage to all active enemies
    const novaDmg = WEAPONS.nova.damage + this.saveData.upgrades.weaponLevel * 45;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      this.damageEnemy(this.enemies[i], novaDmg, true);
    }
    if (this.boss && !this.boss.dying) {
      this.damageBoss(novaDmg * 0.9);
    }
    this.hudDirty = true;
    this.emitHud(true);
  }

  startMission(missionId: number): void {
    const mission = MISSIONS.find((m) => m.id === missionId) ?? MISSIONS[0];
    this.currentMission = mission;
    this.audio.unlock();
    this.audio.setMusicPlaying(true);

    // Clear previous entities
    this.clearBattlefield();
    this.clearInputs();

    // Reset player with permanent upgrades applied
    const up = this.saveData.upgrades;
    this.maxHp = 100 + up.hullLevel * 22;
    this.hp = this.maxHp;
    this.hpGhost = this.maxHp;
    this.maxShield = 60 + up.shieldLevel * 18;
    this.shield = this.maxShield;
    this.armor = 0.06 + up.hullLevel * 0.05;
    this.maxEnergy = 100;
    this.energy = 100;
    this.lives = 3;
    this.invulnTimer = 1.6;
    this.boostTimer = 0;
    this.boostCooldown = 0;
    this.playerX = 0;
    this.playerZ = 8.4;
    this.playerBank = 0;
    this.playerPitch = 0;
    this.pointerActive = false;
    this.playerRig.group.visible = true;
    this.playerRig.group.position.set(0, 0, 8.4);
    this.playerRig.group.rotation.set(0, 0, 0);

    // Reset run counters & unlock progression weapons for mission >= threshold
    this.score = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.runTimeSec = 0;
    this.kills = 0;
    this.damageTaken = 0;
    this.lastRewardPoints = 0;
    this.lastRewardScore = 0;
    this.unlockedNextMission = false;

    this.unlockedWeapons = {
      machine_gun: true,
      laser: mission.id >= 2,
      homing: mission.id >= 4,
      plasma: mission.id >= 5,
      spread: mission.id >= 3,
      electric: mission.id >= 6,
      nova: true,
    };
    if (mission.unlockWeaponOnStart) {
      this.unlockedWeapons[mission.unlockWeaponOnStart] = true;
    }
    this.weaponLevels = {
      machine_gun: 0,
      laser: 0,
      homing: 0,
      plasma: 0,
      spread: 0,
      electric: 0,
      nova: 0,
    };
    this.weaponAmmo = {
      machine_gun: 0,
      laser: 0,
      homing: 24,
      plasma: 0,
      spread: 0,
      electric: 0,
      nova: mission.boss ? 3 : 2,
    };
    this.activeWeapon = 'machine_gun';
    this.weaponCooldown = 0;
    this.tempDamageBonus = 0;
    this.tempFireRateBonus = 0;
    this.extraShots = 0;

    this.waveIndex = 0;
    this.waveDelayTimer = 0.2;
    this.waveSpawned = false;
    this.bossSpawned = false;
    this.bossWarningTimer = 0;
    this.hazardSpawnTimer = 2.6;

    this.world.applyMissionTheme(mission);
    this.screen = 'playing';
    this.showToast(`${mission.code} · ${mission.name.toUpperCase()}`, '#38f29c');
    this.syncBodyDataset();
    this.emitHud(true);

    // Blur any focused DOM button so Space/Enter act strictly as game controls
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  restartMission(): void {
    this.startMission(this.currentMission.id);
  }

  nextMission(): void {
    const nextId = Math.min(MISSIONS.length, this.currentMission.id + 1);
    this.startMission(nextId);
  }

  togglePause(): void {
    if (this.screen === 'playing') {
      this.screen = 'paused';
      this.audio.setMusicPlaying(false);
      this.clearInputs();
      this.syncBodyDataset();
      this.emitHud(true);
    } else if (this.screen === 'paused') {
      this.screen = 'playing';
      this.audio.setMusicPlaying(true);
      this.lastTimestamp = performance.now();
      this.syncBodyDataset();
      this.emitHud(true);
    }
  }

  returnToTitle(): void {
    this.clearBattlefield();
    this.clearInputs();
    this.screen = 'title';
    this.audio.setMusicPlaying(false);
    this.playerRig.group.visible = true;
    this.playerRig.group.position.set(3.8, 0.5, 1.6);
    this.playerRig.group.rotation.set(0.08, -0.42, -0.22);
    const sMat = this.playerRig.shieldShell.material as THREE.ShaderMaterial;
    if (sMat.uniforms?.uOpacity) sMat.uniforms.uOpacity.value = 0.0;
    this.world.applyMissionTheme(MISSIONS[0]);
    this.syncBodyDataset();
    this.emitHud(true);
  }

  private clearBattlefield(): void {
    for (const e of this.enemies) {
      this.world.scene.remove(e.rig.group);
      for (const m of e.rig.flashMaterials) m.dispose();
    }
    this.enemies = [];
    if (this.boss) {
      this.world.scene.remove(this.boss.rig.group);
      for (const m of this.boss.rig.flashMaterials) m.dispose();
      this.boss = null;
    }
    for (const p of this.powerUps) this.world.scene.remove(p.mesh);
    this.powerUps = [];
    for (const h of this.hazards) this.world.scene.remove(h.mesh);
    this.hazards = [];
    for (const pr of this.projectiles) this.removeProjectileMesh(pr);
    this.projectiles = [];
    this.effects.clear();
  }

  private removeProjectileMesh(pr: Projectile): void {
    pr.active = false;
    this.world.scene.remove(pr.mesh);
    // Materials are shared (per-weapon / enemy pool) — never dispose them here.
  }

  // ---------- Input Handlers ----------

  private onKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    if (this.screen === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.startMission(Math.min(this.saveData.unlockedMission, MISSIONS.length));
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.screen === 'playing' || this.screen === 'paused') {
        this.togglePause();
      }
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (code === 'KeyR' && (this.screen === 'playing' || this.screen === 'paused')) {
      this.restartMission();
      return;
    }

    if (this.screen !== 'playing') return;

    this.keys.add(code);
    this.audio.unlock();

    // Direct weapon selection keys 1..7
    if (code.startsWith('Digit')) {
      const idx = parseInt(code.replace('Digit', ''), 10);
      if (idx >= 1 && idx <= 7) {
        const wId = WEAPON_ORDER[idx - 1];
        this.selectWeapon(wId);
      }
    } else if (code === 'KeyQ') {
      this.activeWeapon = getNextWeaponId(this.activeWeapon, this.unlockedWeapons, -1);
      this.hudDirty = true;
    } else if (code === 'KeyE') {
      this.activeWeapon = getNextWeaponId(this.activeWeapon, this.unlockedWeapons, 1);
      this.hudDirty = true;
    } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
      if (this.weaponAmmo.nova > 0 && !e.repeat) {
        this.triggerNovaSpecial();
      } else if (this.boostCooldown <= 0) {
        this.boostTimer = 0.45;
        this.boostCooldown = 2.4;
        this.effects.spawnRing(this.playerX, this.playerZ, 0x38f29c, 2.4, 0.3);
      }
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private onPointerMove(e: PointerEvent): void {
    if (this.screen !== 'playing' || !this.saveData.settings.mouseControl) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    if (this.raycaster.ray.intersectPlane(this.playPlane, this.hitPoint)) {
      const bounds = this.getPlayerBounds(this.hitPoint.z);
      const c = clampToBounds(this.hitPoint.x, this.hitPoint.z, bounds, 2.35, 1.35);
      this.pointerTargetX = c.x;
      this.pointerTargetZ = c.z;
      this.pointerActive = true;
    }
  }

  private onPointerDown(e: PointerEvent): void {
    if (this.screen !== 'playing') return;
    this.audio.unlock();
    if (e.button === 0) {
      this.pointerDown = true;
      this.onPointerMove(e);
    }
  }

  private onWheel(e: WheelEvent): void {
    if (this.screen !== 'playing') return;
    const dir = e.deltaY > 0 ? 1 : -1;
    this.activeWeapon = getNextWeaponId(this.activeWeapon, this.unlockedWeapons, dir);
    this.hudDirty = true;
  }

  // ---------- Main Game Loop ----------

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (sync && state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(() => this.tick(), 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTimestamp) / 1000);
    this.lastTimestamp = now;
    const dt = Math.min(rawDt, 0.05);
    this.elapsedClock += dt;

    // While the GL context is lost, skip simulation+render but keep the loop
    // alive — three.js re-initializes all GL resources on restore.
    if (!this.contextLost) {
      // A throw anywhere here would otherwise kill the rAF chain and freeze the
      // game on the last frame (reported on mobile boss kills). Log and continue.
      try {
        this.trackAdaptiveResolution(rawDt, now);

        if (this.screen === 'title') {
          this.updateTitleScene(dt);
        } else if (this.screen === 'playing') {
          if (this.hitstopTimer > 0) {
            this.hitstopTimer -= dt;
            this.updateVisualShake(dt);
          } else {
            this.updateGameplay(dt);
          }
        } else {
          this.world.update(dt, 0.35);
          this.effects.update(dt);
        }

        this.renderer.render(this.world.scene, this.camera);
      } catch (err) {
        console.error('[GameEngine] frame error (loop continues)', err);
        if (typeof window !== 'undefined') {
          (window as unknown as { __sdLastError?: string }).__sdLastError =
            err instanceof Error ? err.stack : String(err);
        }
      }
    }

    this.scheduleNextFrame();
  }

  // ---------- Adaptive resolution ----------

  private trackAdaptiveResolution(rawDt: number, now: number): void {
    if (this.isSoftwareGl || this.disposed) return;
    this.fpsFrames++;
    this.fpsTime += rawDt;
    if (this.fpsTime < 1.0) return;
    const fps = this.fpsFrames / this.fpsTime;
    this.fpsFrames = 0;
    this.fpsTime = 0;
    this.evaluateAdaptiveResolution(fps, now);
  }

  private evaluateAdaptiveResolution(fps: number, now: number): void {
    if (fps < 47) {
      this.fpsLowStreak++;
      this.fpsHighStreak = 0;
    } else if (fps > 57) {
      this.fpsHighStreak++;
      this.fpsLowStreak = 0;
    } else {
      // Inside the target band — hold steady
      this.fpsLowStreak = 0;
      this.fpsHighStreak = 0;
      return;
    }
    // Rate-limit reallocations (they themselves cost a frame)
    if (now - this.lastResolutionChange < 1500) return;
    if (this.fpsLowStreak >= 2 && this.adaptiveDpr > 0.7) {
      this.adaptiveDpr = Math.max(0.7, this.adaptiveDpr * 0.85);
      this.applyAdaptiveResolution(now);
    } else if (this.fpsHighStreak >= 5 && this.adaptiveDpr < this.resolutionCap) {
      this.adaptiveDpr = Math.min(this.resolutionCap, this.adaptiveDpr * 1.12);
      this.applyAdaptiveResolution(now);
    }
  }

  private applyAdaptiveResolution(now: number): void {
    this.lastResolutionChange = now;
    this.renderer.setPixelRatio(this.adaptiveDpr);
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
  }

  private updateTitleScene(dt: number): void {
    this.world.update(dt, 0.72);
    this.effects.update(dt);

    // Live dramatic camera drift framing hero ship, ringed planet, and nebula on right side
    const t = this.elapsedClock;
    const targetCamX = Math.sin(t * 0.22) * 1.8 - 2.0;
    const targetCamY = 18.8 + Math.cos(t * 0.18) * 1.1;
    const targetCamZ = 13.8 + Math.sin(t * 0.14) * 1.2;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetCamX, 3.0, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetCamY, 3.0, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetCamZ, 3.0, dt);
    this.camera.lookAt(2.2, -1.8, -1.8);

    this.playerRig.group.position.set(
      3.8 + Math.sin(t * 0.8) * 0.4,
      0.5 + Math.sin(t * 1.2) * 0.25,
      1.6 + Math.cos(t * 0.65) * 0.25,
    );
    this.playerRig.group.rotation.set(
      0.08 + Math.sin(t * 0.9) * 0.05,
      -0.42 + Math.sin(t * 0.3) * 0.12,
      -0.22 + Math.cos(t * 0.7) * 0.08,
    );
    const sMat = this.playerRig.shieldShell.material as THREE.ShaderMaterial;
    if (sMat.uniforms?.uOpacity) sMat.uniforms.uOpacity.value = 0.0;
    this.animateEngineFlames(t, 1.15);
  }

  private updateGameplay(dt: number): void {
    this.runTimeSec += dt;
    this.world.update(dt, this.boostTimer > 0 ? 2.1 : 1.05);
    this.effects.update(dt);

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastText = '';
        this.hudDirty = true;
      }
    }

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
        this.hudDirty = true;
      }
    }

    // Regenerate energy and shield gradually
    this.energy = Math.min(this.maxEnergy, this.energy + dt * 13.5);
    if (this.shieldRegenDelay > 0) {
      this.shieldRegenDelay -= dt;
    } else if (this.shield < this.maxShield) {
      this.shield = Math.min(this.maxShield, this.shield + dt * 5.2);
    }

    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - dt);
    if (this.boostCooldown > 0) this.boostCooldown = Math.max(0, this.boostCooldown - dt);
    if (this.shieldFlash > 0) this.shieldFlash = Math.max(0, this.shieldFlash - dt * 3);

    this.hpGhost = THREE.MathUtils.damp(this.hpGhost, this.hp, 4.0, dt);

    this.updatePlayerMovement(dt);
    this.updatePlayerWeapons(dt);
    this.updateWavesAndBoss(dt);
    this.updateEnemies(dt);
    this.updateBoss(dt);
    this.updateProjectiles(dt);
    this.updatePowerUps(dt);
    this.updateHazards(dt);
    this.updateVisualShake(dt);

    this.hudEmitTimer += dt;
    if (this.hudDirty || this.hudEmitTimer >= 0.085) {
      this.emitHud(false);
    }
  }

  private updateVisualShake(dt: number): void {
    this.camShakeTrauma = Math.max(0, this.camShakeTrauma - dt * 2.2);
    const shake = this.saveData.settings.screenShake
      ? this.camShakeTrauma * this.camShakeTrauma * 0.85
      : 0;
    const baseCamX = this.playerX * 0.16;
    const baseCamY = 28.5;
    const baseCamZ = 16.5;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, baseCamX, 8, dt) + (Math.random() - 0.5) * shake;
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, baseCamY, 8, dt) + (Math.random() - 0.5) * shake * 0.6;
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, baseCamZ, 8, dt) + (Math.random() - 0.5) * shake;
    this.camera.lookAt(this.playerX * 0.12, 0, -0.5);
  }

  private animateEngineFlames(t: number, mult: number): void {
    const flicker = 0.86 + Math.sin(t * 52) * 0.14 + Math.cos(t * 33) * 0.08;
    for (let i = 0; i < this.playerRig.engineFlames.length; i++) {
      const f = this.playerRig.engineFlames[i];
      const isCenter = i === this.playerRig.engineFlames.length - 1;
      const isInner = !isCenter && i % 2 === 1;
      const base = isCenter ? 0.68 : isInner ? 0.96 : 1.0;
      f.scale.set(base, base, base * flicker * mult * (isInner ? 1.08 : 1.0));
    }
  }

  private updatePlayerMovement(dt: number): void {
    let moveX = this.touchMoveX;
    let moveZ = this.touchMoveZ;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;

    const hasDir = Math.abs(moveX) > 0.01 || Math.abs(moveZ) > 0.01;
    const baseSpeed = 16.5 + this.saveData.upgrades.speedLevel * 1.9;
    const speed = this.boostTimer > 0 ? baseSpeed * 1.55 : baseSpeed;

    if (hasDir) {
      this.pointerActive = false;
      const len = Math.hypot(moveX, moveZ);
      moveX /= len;
      moveZ /= len;
      this.playerX += moveX * speed * dt;
      this.playerZ += moveZ * speed * dt;
    } else if (this.pointerActive) {
      const dx = this.pointerTargetX - this.playerX;
      const dz = this.pointerTargetZ - this.playerZ;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.08) {
        const step = Math.min(dist, speed * 1.25 * dt);
        this.playerX += (dx / dist) * step;
        this.playerZ += (dz / dist) * step;
        moveX = dx / Math.max(dist, 0.5);
        moveZ = dz / Math.max(dist, 0.5);
      }
    }

    const bounds = this.getPlayerBounds(this.playerZ);
    const clamped = clampToBounds(this.playerX, this.playerZ, bounds, 2.35, 1.35);
    this.playerX = clamped.x;
    this.playerZ = clamped.z;

    this.playerBank = THREE.MathUtils.damp(this.playerBank, -moveX * 0.44, 12, dt);
    this.playerPitch = THREE.MathUtils.damp(this.playerPitch, -moveZ * 0.12, 10, dt);

    this.playerRig.group.position.set(this.playerX, 0, this.playerZ);
    this.playerRig.group.rotation.set(this.playerPitch, 0, this.playerBank);

    this.animateEngineFlames(this.elapsedClock, this.boostTimer > 0 ? 1.85 : moveZ < -0.1 ? 1.3 : 1.0);

    // Fresnel energy shield dome rim glow (keeps ship silhouette crisp)
    const sMat = this.playerRig.shieldShell.material as THREE.ShaderMaterial;
    if (sMat.uniforms?.uOpacity) {
      const targetOpacity =
        this.invulnTimer > 0
          ? 0.52 + Math.sin(this.elapsedClock * 22) * 0.28
          : this.shieldFlash > 0
          ? this.shieldFlash * 0.95
          : this.shield > this.maxShield * 0.2
          ? 0.18
          : 0.0;
      sMat.uniforms.uOpacity.value = targetOpacity;
      sMat.uniforms.uColor.value.setHex(this.invulnTimer > 0.6 ? 0x9cf7ff : 0x38f2ff);
    }

    // Low-hull damage smoke feedback
    if (this.hp < this.maxHp * 0.45) {
      this.playerRig.damageSmokeTimer -= dt;
      if (this.playerRig.damageSmokeTimer <= 0) {
        this.playerRig.damageSmokeTimer = 0.08;
        this.effects.spawnTrail(this.playerX + (Math.random() - 0.5) * 0.8, this.playerZ + 0.6, 0xff7744, 0.35, 0.32);
      }
    }
  }

  private updatePlayerWeapons(dt: number): void {
    if (this.weaponCooldown > 0) this.weaponCooldown = Math.max(0, this.weaponCooldown - dt);

    const firing = this.keys.has('Space') || this.pointerDown || this.touchFiring;
    if (!firing) return;

    const wDef = WEAPONS[this.activeWeapon];
    if (
      !canFireWeapon({
        weaponId: this.activeWeapon,
        unlocked: this.unlockedWeapons[this.activeWeapon],
        cooldown: this.weaponCooldown,
        energy: this.energy,
        ammo: this.weaponAmmo[this.activeWeapon],
      })
    ) {
      // Auto fallback to machine_gun if out of ammo/energy on current weapon
      if (wDef.usesAmmo && this.weaponAmmo[this.activeWeapon] <= 0) {
        this.activeWeapon = 'machine_gun';
        this.hudDirty = true;
      }
      return;
    }

    const stats = computeWeaponStats(
      this.activeWeapon,
      this.weaponLevels[this.activeWeapon],
      this.saveData.upgrades,
      this.tempDamageBonus,
      this.tempFireRateBonus,
    );
    this.weaponCooldown = stats.cooldown;
    if (wDef.energyCost > 0) this.energy = Math.max(0, this.energy - wDef.energyCost);
    if (wDef.usesAmmo) this.weaponAmmo[this.activeWeapon] = Math.max(0, this.weaponAmmo[this.activeWeapon] - 1);

    this.audio.playWeapon(this.activeWeapon);

    const px = this.playerX;
    const pz = this.playerZ;
    const spd = stats.projectileSpeed;

    switch (this.activeWeapon) {
      case 'machine_gun': {
        this.spawnPlayerProjectile('machine_gun', px - 1.56, pz - 0.95, 0, -spd, stats.damage, 0.42, false, 0, false);
        this.spawnPlayerProjectile('machine_gun', px + 1.56, pz - 0.95, 0, -spd, stats.damage, 0.42, false, 0, false);
        if (this.extraShots > 0) {
          this.spawnPlayerProjectile('machine_gun', px, pz - 1.65, 0, -spd * 1.05, stats.damage * 0.9, 0.42, false, 0, false);
        }
        break;
      }
      case 'laser': {
        this.spawnPlayerProjectile('laser', px, pz - 1.6, 0, -spd, stats.damage, 0.65, true, 0, false);
        if (this.extraShots > 0) {
          this.spawnPlayerProjectile('laser', px - 1.56, pz - 0.95, -2.5, -spd, stats.damage * 0.75, 0.5, true, 0, false);
          this.spawnPlayerProjectile('laser', px + 1.56, pz - 0.95, 2.5, -spd, stats.damage * 0.75, 0.5, true, 0, false);
        }
        this.effects.spawnBurst(px, pz - 1.6, wDef.hexColor, 3, 5, 0.35, 0.14);
        break;
      }
      case 'homing': {
        const count = this.extraShots > 0 ? 3 : 2;
        for (let i = 0; i < count; i++) {
          const offset = (i - (count - 1) / 2) * 1.56;
          this.spawnPlayerProjectile('homing', px + offset, pz - 0.85, offset * 3.0, -spd * 0.85, stats.damage, 0.65, false, 2.0, true);
        }
        break;
      }
      case 'plasma': {
        this.spawnPlayerProjectile('plasma', px, pz - 1.35, 0, -spd, stats.damage, 0.85, false, 3.2, false);
        if (this.extraShots > 0) {
          this.spawnPlayerProjectile('plasma', px - 1.56, pz - 0.95, -5, -spd * 0.95, stats.damage * 0.7, 0.65, false, 2.4, false);
          this.spawnPlayerProjectile('plasma', px + 1.56, pz - 0.95, 5, -spd * 0.95, stats.damage * 0.7, 0.65, false, 2.4, false);
        }
        this.camShakeTrauma = Math.min(1, this.camShakeTrauma + 0.14);
        break;
      }
      case 'spread': {
        const total = 5 + Math.min(4, this.extraShots * 2);
        const arc = 0.68;
        for (let i = 0; i < total; i++) {
          const ang = -arc / 2 + (i / (total - 1)) * arc;
          this.spawnPlayerProjectile(
            'spread',
            px,
            pz - 0.9,
            Math.sin(ang) * spd,
            -Math.cos(ang) * spd,
            stats.damage,
            0.42,
            false,
            0,
            false,
          );
        }
        break;
      }
      case 'electric': {
        this.fireElectricArc(stats.damage);
        break;
      }
      default:
        break;
    }
    this.hudDirty = true;
  }

  private fireElectricArc(damage: number): void {
    const targets: Array<{ x: number; z: number; apply: () => void }> = [];
    for (const e of this.enemies) {
      targets.push({ x: e.x, z: e.z, apply: () => this.damageEnemy(e, damage, false) });
    }
    if (this.boss && !this.boss.dying) {
      targets.push({ x: this.boss.x, z: this.boss.z, apply: () => this.damageBoss(damage) });
    }

    if (targets.length === 0) {
      this.effects.spawnArc(this.playerX, this.playerZ - 1.2, this.playerX + (Math.random() - 0.5) * 2.5, this.playerZ - 14, 0x88d4ff, 0.12);
      return;
    }

    const hitSet = new Set<number>();
    let curX = this.playerX;
    let curZ = this.playerZ - 1.0;
    const maxChains = 3 + this.extraShots;

    for (let chain = 0; chain < maxChains; chain++) {
      let bestIdx = -1;
      let bestDist = 18 * 18;
      for (let i = 0; i < targets.length; i++) {
        if (hitSet.has(i)) continue;
        const dx = targets[i].x - curX;
        const dz = targets[i].z - curZ;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDist) {
          bestDist = d2;
          bestIdx = i;
        }
      }
      if (bestIdx < 0) break;
      hitSet.add(bestIdx);
      const t = targets[bestIdx];
      this.effects.spawnArc(curX, curZ, t.x, t.z, 0x88d4ff, 0.18);
      this.effects.spawnBurst(t.x, t.z, 0x88d4ff, 5, 6, 0.55, 0.22);
      t.apply();
      curX = t.x;
      curZ = t.z;
    }
  }

  private spawnPlayerProjectile(
    weaponId: WeaponId,
    x: number,
    z: number,
    vx: number,
    vz: number,
    damage: number,
    radius: number,
    piercing: boolean,
    splashRadius: number,
    homing: boolean,
  ): void {
    const geo =
      weaponId === 'laser'
        ? this.projGeos.laser
        : weaponId === 'homing'
        ? this.projGeos.missile
        : weaponId === 'plasma'
        ? this.projGeos.plasma
        : this.projGeos.bolt;

    const mat = this.projMats[weaponId];
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.12, z);
    const angle = Math.atan2(vx, vz);
    mesh.rotation.y = angle;
    this.world.scene.add(mesh);

    this.projectiles.push({
      active: true,
      fromPlayer: true,
      weaponId,
      x,
      z,
      vx,
      vz,
      angle,
      damage,
      radius,
      life: homing ? 3.8 : 1.7,
      piercing,
      splashRadius,
      homing,
      hitIds: new Set<number>(),
      mesh,
    });
  }

  private spawnEnemyProjectile(
    x: number,
    z: number,
    vx: number,
    vz: number,
    damage: number,
    sniper = false,
  ): void {
    const mesh = new THREE.Mesh(
      this.projGeos.enemyOrb,
      sniper ? this.enemySniperMat : this.enemyShotMat,
    );
    mesh.position.set(x, 0.15, z);
    if (sniper) mesh.scale.set(0.85, 0.85, 1.85);
    this.world.scene.add(mesh);
    this.projectiles.push({
      active: true,
      fromPlayer: false,
      weaponId: 'machine_gun',
      x,
      z,
      vx,
      vz,
      angle: Math.atan2(vx, vz),
      damage,
      radius: sniper ? 0.36 : 0.34,
      life: 4.5,
      piercing: false,
      splashRadius: 0,
      homing: false,
      hitIds: new Set<number>(),
      mesh,
    });
  }

  // ---------- Wave & Boss Spawning ----------

  private updateWavesAndBoss(dt: number): void {
    const m = this.currentMission;

    // Periodic asteroid hazards in dense sectors
    if (m.hazardChance > 0.05) {
      this.hazardSpawnTimer -= dt;
      if (this.hazardSpawnTimer <= 0) {
        this.hazardSpawnTimer = (2.8 - m.asteroidDensity * 1.45) + Math.random() * 1.4;
        if (Math.random() < m.hazardChance && this.hazards.length < 7) {
          this.spawnHazardAsteroid();
        }
      }
    }

    const prog = stepWaveProgression({
      state: {
        waveIndex: this.waveIndex,
        waveSpawned: this.waveSpawned,
        waveDelayTimer: this.waveDelayTimer,
        bossWarningTimer: this.bossWarningTimer,
        bossSpawned: this.bossSpawned,
      },
      dt,
      totalWaves: m.waves.length,
      waveDelays: m.waves.map((w) => w.delay),
      hasBoss: Boolean(m.boss),
      enemiesRemaining: this.enemies.length,
      bossActive: Boolean(this.boss),
    });

    const prevWaveIndex = this.waveIndex;
    this.waveIndex = prog.state.waveIndex;
    this.waveSpawned = prog.state.waveSpawned;
    this.waveDelayTimer = prog.state.waveDelayTimer;
    this.bossWarningTimer = prog.state.bossWarningTimer;
    this.bossSpawned = prog.state.bossSpawned;
    if (this.waveIndex !== prevWaveIndex) this.hudDirty = true;

    if (prog.action === 'spawn_wave') {
      const wave = m.waves[this.waveIndex];
      if (wave) {
        this.spawnWave(wave.enemyType, wave.count, wave.pattern, wave.spawnSide, wave.hpScale ?? 1, wave.speedScale ?? 1);
        if (wave.escortType && wave.escortCount) {
          this.spawnWave(wave.escortType, wave.escortCount, 'sine', 'sides', wave.hpScale ?? 1, wave.speedScale ?? 1);
        }
        this.hudDirty = true;
      }
    } else if (prog.action === 'start_boss_warning' && m.boss) {
      this.audio.playBossWarning();
      this.showToast(`WARNING · ${BOSSES[m.boss].name}`, '#f25555');
      this.hudDirty = true;
    } else if (prog.action === 'spawn_boss' && m.boss) {
      this.spawnBoss(m.boss);
    } else if (prog.action === 'complete_mission') {
      this.completeMission();
    }
  }

  private spawnWave(
    type: EnemyTypeId,
    count: number,
    pattern: MovementPattern,
    side: 'top' | 'left' | 'right' | 'sides' | 'spread',
    hpScale: number,
    speedScale: number,
  ): void {
    const def = ENEMIES[type];
    const diff = getDifficultyMultipliers(this.saveData.settings.difficulty);
    const m = this.currentMission;

    for (let i = 0; i < count; i++) {
      let sx = 0;
      let sz = -13.5 - i * 0.65;
      const frac = count === 1 ? 0.5 : i / (count - 1);

      if (side === 'top') {
        sx = THREE.MathUtils.lerp(-10.5, 10.5, frac);
        sz = -13 - Math.sin(frac * Math.PI) * 2.2;
      } else if (side === 'left') {
        sx = -15.5 - i * 1.4;
        sz = -8 + frac * 6;
      } else if (side === 'right') {
        sx = 15.5 + i * 1.4;
        sz = -8 + frac * 6;
      } else if (side === 'sides') {
        sx = i % 2 === 0 ? -15 - Math.floor(i / 2) * 1.2 : 15 + Math.floor(i / 2) * 1.2;
        sz = -9 + frac * 7;
      } else {
        sx = (Math.random() - 0.5) * 24;
        sz = -13.5 - Math.random() * 5;
      }

      const anchorX = THREE.MathUtils.lerp(-10.5, 10.5, frac);
      const anchorZ = -7.5 + (i % 2) * 2.5;
      const maxHp = Math.round(def.maxHp * m.hpMultiplier * diff.enemyHp * hpScale);
      const maxShield = Math.round(def.shield * m.hpMultiplier * diff.enemyHp);
      const rig = createEnemyRigInstance(type, this.textures);
      rig.group.position.set(sx, 0, sz);
      this.world.scene.add(rig.group);

      this.enemies.push({
        id: this.nextEnemyId++,
        type,
        x: sx,
        z: sz,
        vx: 0,
        vz: 0,
        anchorX,
        anchorZ,
        hp: maxHp,
        maxHp,
        shield: maxShield,
        maxShield,
        speed: def.speed * diff.enemySpeed * speedScale,
        damage: Math.round(def.damage * m.damageMultiplier * diff.enemyDamage),
        fireTimer: (0.9 + Math.random() * def.fireInterval) / diff.enemyFireRate,
        fireInterval: def.fireInterval / diff.enemyFireRate,
        telegraphTimer: 0,
        projSpeed: def.projectileSpeed,
        score: def.score,
        radius: def.radius,
        dropChance: Math.min(0.85, def.dropChance * m.dropRateMultiplier),
        pattern,
        age: 0,
        phaseOffset: i * 0.85 + Math.random() * 0.8,
        hitFlash: 0,
        rig,
      });
    }
  }

  private spawnBoss(type: BossTypeId): void {
    const def = BOSSES[type];
    const diff = getDifficultyMultipliers(this.saveData.settings.difficulty);
    const rig = createBossRigInstance(type, this.textures);
    rig.group.position.set(0, 0, -16);
    this.world.scene.add(rig.group);

    const maxHp = Math.round(def.maxHp * this.currentMission.hpMultiplier * diff.enemyHp);
    this.boss = {
      type,
      x: 0,
      z: -16,
      hp: maxHp,
      maxHp,
      phase: 1,
      phases: def.phases,
      radius: def.radius,
      age: 0,
      entering: true,
      dying: false,
      deathTimer: 0,
      attackTimer: 1.6,
      patternIndex: 0,
      telegraphTimer: 0,
      hitFlash: 0,
      rig,
    };
    this.hudDirty = true;
    this.emitHud(true);
  }

  private spawnHazardAsteroid(): void {
    const radius = 0.9 + Math.random() * 0.85;
    const mesh = new THREE.Mesh(this.projGeos.asteroid, this.asteroidMat);
    const x = (Math.random() - 0.5) * 24;
    const z = -15.5;
    mesh.scale.setScalar(radius);
    mesh.position.set(x, 0, z);
    this.world.scene.add(mesh);

    this.hazards.push({
      x,
      z,
      vx: (Math.random() - 0.5) * 2.2,
      vz: 4.5 + Math.random() * 3.8,
      rx: Math.random() * Math.PI,
      ry: Math.random() * Math.PI,
      vrx: (Math.random() - 0.5) * 1.4,
      vry: (Math.random() - 0.5) * 1.8,
      radius: radius * 0.92,
      hp: Math.round(55 + radius * 45),
      mesh,
    });
  }

  // ---------- Enemy & Boss Updates ----------

  private updateEnemies(dt: number): void {
    let activeShooters = 0;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.age += dt;

      // Distinct movement AI policies
      let targetX = e.anchorX;
      let targetZ = e.anchorZ;
      if (e.pattern === 'formation') {
        targetX = e.anchorX + Math.sin(e.age * 1.4 + e.phaseOffset) * 2.8;
        targetZ = e.anchorZ + Math.cos(e.age * 0.9 + e.phaseOffset) * 1.1;
      } else if (e.pattern === 'sweep_h') {
        targetX = Math.sin(e.age * 1.35 + e.phaseOffset) * 11.2;
        targetZ = Math.min(1.2, -8.5 + e.age * 0.55);
      } else if (e.pattern === 'sine') {
        targetX = e.anchorX + Math.sin(e.age * 2.4 + e.phaseOffset) * 5.2;
        targetZ = -10.5 + e.age * (e.speed * 0.28);
      } else if (e.pattern === 'dive_v') {
        targetX = e.anchorX + Math.sin(e.age * 2.1 + e.phaseOffset) * 2.0;
        targetZ = -12 + e.age * e.speed * 0.85;
      } else if (e.pattern === 'circle') {
        targetX = Math.cos(e.age * 1.7 + e.phaseOffset) * 7.8;
        targetZ = -3.8 + Math.sin(e.age * 1.7 + e.phaseOffset) * 4.2;
      } else if (e.pattern === 'hover_snipe') {
        targetX = THREE.MathUtils.lerp(e.x, this.playerX * 0.72 + Math.sin(e.phaseOffset) * 4, dt * 1.6);
        targetZ = -6.8 + Math.sin(e.age * 1.1 + e.phaseOffset) * 1.4;
      } else if (e.pattern === 'chase' || e.type === 'kamikaze') {
        const dx = this.playerX - e.x;
        const dz = this.playerZ - e.z;
        const d = Math.max(0.01, Math.hypot(dx, dz));
        e.vx = THREE.MathUtils.lerp(e.vx, (dx / d) * e.speed * 1.12, dt * 3.5);
        e.vz = THREE.MathUtils.lerp(e.vz, (dz / d) * e.speed * 1.12, dt * 3.5);
        e.x += e.vx * dt;
        e.z += e.vz * dt;
      }

      if (e.pattern !== 'chase' && e.type !== 'kamikaze') {
        const dx = targetX - e.x;
        const dz = targetZ - e.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.05) {
          const step = Math.min(dist, e.speed * dt);
          e.x += (dx / dist) * step;
          e.z += (dz / dist) * step;
          e.vx = dt > 0.0001 ? ((dx / dist) * step) / dt : 0;
        }
      }

      // Wrap enemies that dive past bottom back to top so player never soft-locks
      if (e.z > PLAYFIELD_BOUNDS.maxZ + 3.2) {
        e.z = -14.2;
        e.age = Math.min(e.age, 1.0);
        e.x = (Math.random() - 0.5) * 18;
      }

      e.rig.group.position.set(e.x, 0, e.z);
      e.rig.group.rotation.z = THREE.MathUtils.clamp(-e.vx * 0.04, -0.4, 0.4);

      // Animate enemy limbs
      if (e.type === 'insect' || e.type === 'drone') {
        const flap = Math.sin(e.age * 16 + e.phaseOffset) * 0.35;
        if (e.rig.limbs[0]) e.rig.limbs[0].rotation.z = flap;
        if (e.rig.limbs[1]) e.rig.limbs[1].rotation.z = -flap;
      } else if (e.type === 'heavy' || e.type === 'shielded' || e.type === 'kamikaze') {
        if (e.rig.limbs[0]) e.rig.limbs[0].rotation.z += dt * 2.2;
      } else if (e.type === 'elite' && e.rig.limbs[4]) {
        e.rig.limbs[4].rotation.z += dt * 2.4;
      }

      // Hit flash decay (reset body armor back to unlit, keep trim glowing)
      if (e.hitFlash > 0) {
        e.hitFlash = Math.max(0, e.hitFlash - dt * 8);
        const flashing = e.hitFlash > 0.2;
        for (let mIdx = 0; mIdx < e.rig.flashMaterials.length; mIdx++) {
          const mat = e.rig.flashMaterials[mIdx];
          if (flashing) {
            mat.emissive.setHex(0xffffff);
            mat.emissiveIntensity = 1.8;
          } else if (mIdx === 0) {
            mat.emissive.setHex(0x000000);
            mat.emissiveIntensity = 0;
          } else {
            mat.emissive.setHex(ENEMIES[e.type].hexColor);
            mat.emissiveIntensity = 0.65;
          }
        }
      }

      // Enemy shield visibility
      if (e.rig.shieldShell) {
        e.rig.shieldShell.visible = e.shield > 0;
        if (e.shield > 0) {
          e.rig.shieldShell.rotation.y += dt * 1.1;
        }
      }

      // Enemy firing with attack token pool & windup telegraph
      if (e.type !== 'kamikaze' && e.z > -11 && e.z < 5.5) {
        if (e.telegraphTimer > 0) {
          e.telegraphTimer -= dt;
          if (e.rig.telegraphMat) {
            e.rig.telegraphMat.emissive.setHex(0xffffff);
            e.rig.telegraphMat.emissiveIntensity = 2.0;
          }
          if (e.telegraphTimer <= 0) {
            this.fireEnemyWeapon(e);
          }
        } else {
          e.fireTimer -= dt;
          if (e.fireTimer <= 0 && activeShooters < 4) {
            activeShooters++;
            e.telegraphTimer = e.type === 'sniper' ? 0.42 : 0.22;
            e.fireTimer = e.fireInterval * (0.85 + Math.random() * 0.4);
          }
        }
      }

      // Collision with player ship
      if (circleCollision(e.x, e.z, e.radius * 0.85, this.playerX, this.playerZ, 0.95)) {
        this.applyDamageToPlayer(e.damage);
        if (e.type === 'kamikaze') {
          this.killEnemy(e, i, false);
        }
      }
    }
  }

  private fireEnemyWeapon(e: EnemyEntity): void {
    const dx = this.playerX - e.x;
    const dz = this.playerZ - e.z;
    const dist = Math.max(0.01, Math.hypot(dx, dz));
    const speed = e.projSpeed;
    this.audio.playEnemyShot();

    if (e.type === 'heavy') {
      const baseAng = Math.atan2(dx, dz);
      for (const offset of [-0.24, 0, 0.24]) {
        this.spawnEnemyProjectile(e.x, e.z + 0.8, Math.sin(baseAng + offset) * speed, Math.cos(baseAng + offset) * speed, e.damage * 0.85);
      }
    } else if (e.type === 'elite') {
      for (let k = 0; k < 5; k++) {
        const ang = (k - 2) * 0.28 + Math.atan2(dx, dz);
        this.spawnEnemyProjectile(e.x, e.z + 0.6, Math.sin(ang) * speed, Math.cos(ang) * speed, e.damage * 0.8);
      }
    } else if (e.type === 'sniper') {
      this.spawnEnemyProjectile(e.x, e.z + 1.0, (dx / dist) * speed, (dz / dist) * speed, e.damage, true);
    } else {
      this.spawnEnemyProjectile(e.x, e.z + 0.6, (dx / dist) * speed, (dz / dist) * speed, e.damage);
    }
  }

  private updateBoss(dt: number): void {
    const b = this.boss;
    if (!b) return;
    b.age += dt;

    if (b.dying) {
      b.deathTimer -= dt;
      if (Math.random() < dt * 16) {
        const rx = b.x + (Math.random() - 0.5) * 5.2;
        const rz = b.z + (Math.random() - 0.5) * 3.8;
        this.effects.spawnBurst(rx, rz, 0xffaa44, 14, 14, 1.1, 0.55);
        this.effects.spawnRing(rx, rz, 0xffdd66, 4.2, 0.35);
        this.audio.playExplosion(false);
        this.camShakeTrauma = Math.min(1, this.camShakeTrauma + 0.25);
      }
      b.rig.group.rotation.z = Math.sin(b.age * 24) * 0.14;
      b.rig.group.scale.setScalar(Math.max(0.1, b.deathTimer / 1.8));
      if (b.deathTimer <= 0) {
        this.effects.spawnBurst(b.x, b.z, 0x5ef28e, 48, 22, 1.5, 0.85);
        this.effects.spawnRing(b.x, b.z, 0xffe073, 18, 0.7);
        this.audio.playExplosion(true);
        this.addScore(BOSSES[b.type].score);
        this.kills++;
        this.world.scene.remove(b.rig.group);
        for (const m of b.rig.flashMaterials) m.dispose();
        this.boss = null;
        this.completeMission();
      }
      return;
    }

    if (b.entering) {
      b.z = THREE.MathUtils.damp(b.z, -6.4, 2.2, dt);
      if (Math.abs(b.z - -6.4) < 0.25) b.entering = false;
    } else {
      const swaySpeed = 0.65 + (b.phase - 1) * 0.22;
      const targetX = Math.sin(b.age * swaySpeed) * (8.2 - Math.min(2, b.phase * 0.2));
      const targetZ = -6.2 + Math.cos(b.age * swaySpeed * 0.7) * 1.4;
      b.x = THREE.MathUtils.damp(b.x, targetX, 3.5, dt);
      b.z = THREE.MathUtils.damp(b.z, targetZ, 3.5, dt);
    }

    b.rig.group.position.set(b.x, 0, b.z);
    b.rig.shieldRing.rotation.z += dt * (0.9 + b.phase * 0.4);
    b.rig.coreMesh.scale.setScalar(1 + Math.sin(b.age * (4 + b.phase * 2)) * 0.12);

    for (let i = 0; i < b.rig.limbs.length; i++) {
      const limb = b.rig.limbs[i];
      const side = i % 2 === 0 ? 1 : -1;
      limb.rotation.y = Math.sin(b.age * 2.5 + i * 0.9) * 0.26 * side;
    }

    // Rotate turrets toward player
    for (const t of b.rig.turrets) {
      const ang = Math.atan2(this.playerX - b.x, this.playerZ - b.z);
      t.rotation.y = ang;
    }

    if (b.hitFlash > 0) {
      b.hitFlash = Math.max(0, b.hitFlash - dt * 7);
      const flashing = b.hitFlash > 0.2;
      for (let mIdx = 0; mIdx < b.rig.flashMaterials.length; mIdx++) {
        const m = b.rig.flashMaterials[mIdx];
        if (flashing) {
          m.emissive.setHex(0xffffff);
          m.emissiveIntensity = 1.8;
        } else if (mIdx === 0) {
          m.emissive.setHex(0x000000);
          m.emissiveIntensity = 0;
        } else {
          m.emissive.setHex(b.type === 'overlord' ? 0xc2351b : 0x169c52);
          m.emissiveIntensity = 1.25;
        }
      }
    }

    // Boss attacks scaled by phase
    if (!b.entering) {
      const diff = getDifficultyMultipliers(this.saveData.settings.difficulty);
      b.attackTimer -= dt * diff.enemyFireRate;
      if (b.attackTimer <= 0) {
        const pattern = b.patternIndex % 3;
        b.patternIndex++;
        const baseInterval = Math.max(1.0, 2.2 - b.phase * 0.26);
        b.attackTimer = baseInterval;
        this.audio.playEnemyShot();

        if (pattern === 0) {
          // Aimed fan volley
          const count = 4 + b.phase * 2;
          const baseAng = Math.atan2(this.playerX - b.x, this.playerZ - b.z);
          for (let i = 0; i < count; i++) {
            const ang = baseAng + (i - (count - 1) / 2) * 0.2;
            const spd = 15 + b.phase * 1.5;
            this.spawnEnemyProjectile(b.x, b.z + 1.8, Math.sin(ang) * spd, Math.cos(ang) * spd, 20 * diff.enemyDamage);
          }
        } else if (pattern === 1) {
          // Radial spiral ring
          const count = 10 + b.phase * 2;
          for (let i = 0; i < count; i++) {
            const ang = (i / count) * Math.PI * 2 + b.age * 0.5;
            const spd = 12 + b.phase * 1.2;
            this.spawnEnemyProjectile(b.x, b.z, Math.sin(ang) * spd, Math.cos(ang) * spd, 18 * diff.enemyDamage);
          }
        } else if (this.enemies.length < 4) {
          // Summon small reinforcement escort + twin sniper bolts
          this.spawnWave(b.type === 'overlord' ? 'kamikaze' : 'insect', 2 + Math.min(2, b.phase - 1), 'chase', 'sides', 0.65, 1.0);
          for (const side of [-1.8, 1.8]) {
            const dx = this.playerX - (b.x + side);
            const dz = this.playerZ - b.z;
            const d = Math.max(0.01, Math.hypot(dx, dz));
            this.spawnEnemyProjectile(b.x + side, b.z + 1.4, (dx / d) * 20, (dz / d) * 20, 22 * diff.enemyDamage, true);
          }
        }
      }
    }

    if (circleCollision(b.x, b.z, b.radius * 0.85, this.playerX, this.playerZ, 1.0)) {
      this.applyDamageToPlayer(32);
    }
  }

  private damageEnemy(e: EnemyEntity, dmg: number, fromNova: boolean): void {
    e.hitFlash = 1.0;
    let remaining = dmg;
    if (e.shield > 0) {
      const absorbed = Math.min(e.shield, remaining);
      e.shield -= absorbed;
      remaining -= absorbed;
      if (absorbed > 0 && !fromNova) {
        this.effects.spawnBurst(e.x, e.z, 0x48d9f2, 3, 5, 0.45, 0.2);
      }
    }
    e.hp -= remaining;
    if (e.hp <= 0) {
      const idx = this.enemies.indexOf(e);
      if (idx >= 0) this.killEnemy(e, idx, true);
    } else if (!fromNova) {
      this.audio.playHit();
    }
  }

  private killEnemy(e: EnemyEntity, idx: number, awardScore: boolean): void {
    this.enemies.splice(idx, 1);
    this.world.scene.remove(e.rig.group);
    // Per-instance materials (hit flash / telegraph) must be freed — geometries are
    // shared with the rig template and stay alive.
    for (const m of e.rig.flashMaterials) m.dispose();
    const large = e.type === 'heavy' || e.type === 'elite' || e.type === 'shielded';
    this.effects.spawnBurst(e.x, e.z, ENEMIES[e.type].hexColor, large ? 22 : 12, large ? 13 : 9, large ? 1.0 : 0.72, large ? 0.55 : 0.4);
    this.effects.spawnRing(e.x, e.z, ENEMIES[e.type].hexColor, large ? 3.8 : 2.2, 0.34);
    this.audio.playExplosion(large);

    if (large) {
      this.camShakeTrauma = Math.min(1, this.camShakeTrauma + 0.36);
      this.hitstopTimer = 0.032;
    }

    if (awardScore) {
      this.kills++;
      this.addScore(e.score);
      if (Math.random() < e.dropChance) {
        const dropType = selectRandomPowerUp(this.currentMission.id, this.unlockedWeapons);
        this.spawnPowerUp(dropType, e.x, e.z);
      }
    }
    this.hudDirty = true;
  }

  private damageBoss(dmg: number): void {
    const b = this.boss;
    if (!b || b.dying) return;
    b.hp = Math.max(0, b.hp - dmg);
    b.hitFlash = 1.0;

    const newPhase = getBossPhase(b.hp, b.maxHp, b.phases);
    if (newPhase > b.phase) {
      b.phase = newPhase;
      this.camShakeTrauma = Math.min(1, this.camShakeTrauma + 0.65);
      this.hitstopTimer = 0.05;
      this.effects.spawnRing(b.x, b.z, 0xffe073, 10, 0.55);
      this.effects.spawnBurst(b.x, b.z, 0xff9944, 24, 15, 1.15, 0.55);
      this.audio.playExplosion(true);
      this.showToast(`${BOSSES[b.type].name} · PHASE ${b.phase}`, '#f5b942');
      // Drop generous recovery pickups on phase break
      this.spawnPowerUp('shield_restore', b.x - 2.2, b.z + 1.5);
      this.spawnPowerUp('health_restore', b.x + 2.2, b.z + 1.5);
    }

    if (b.hp <= 0) {
      b.dying = true;
      b.deathTimer = 1.8;
      this.showToast(`${BOSSES[b.type].name} DESTROYED`, '#38f29c');
      // Clear enemy shots on boss kill
      for (const p of this.projectiles) {
        if (p.active && !p.fromPlayer) this.removeProjectileMesh(p);
      }
      this.projectiles = this.projectiles.filter((p) => p.active);
    }
    this.hudDirty = true;
  }

  // ---------- Projectiles, Power-Ups, Hazards ----------

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (!p.active) {
        this.projectiles.splice(i, 1);
        continue;
      }
      p.life -= dt;
      if (p.life <= 0) {
        this.removeProjectileMesh(p);
        this.projectiles.splice(i, 1);
        continue;
      }

      // Homing missile tracking
      if (p.homing && p.fromPlayer) {
        let tx = 0;
        let tz = -15;
        let bestD2 = Infinity;
        for (const e of this.enemies) {
          const d2 = (e.x - p.x) ** 2 + (e.z - p.z) ** 2;
          if (d2 < bestD2) {
            bestD2 = d2;
            tx = e.x;
            tz = e.z;
          }
        }
        if (this.boss && !this.boss.dying) {
          const d2 = (this.boss.x - p.x) ** 2 + (this.boss.z - p.z) ** 2;
          if (d2 < bestD2) {
            bestD2 = d2;
            tx = this.boss.x;
            tz = this.boss.z;
          }
        }
        if (bestD2 < Infinity) {
          p.angle = steerAngle(p.angle, p.x, p.z, tx, tz, 6.2, dt);
          const spd = Math.hypot(p.vx, p.vz);
          p.vx = Math.sin(p.angle) * spd;
          p.vz = Math.cos(p.angle) * spd;
          p.mesh.rotation.y = p.angle;
        }
        if (Math.random() < 0.65) {
          this.effects.spawnTrail(p.x, p.z, 0xf5b942, 0.34, 0.25);
        }
      }

      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, 0.14, p.z);

      const cullHalfX = Math.max(22, this.getPlayerBounds(p.z).maxX + 4.5);
      if (p.x < -cullHalfX || p.x > cullHalfX || p.z < -19 || p.z > 16.5) {
        this.removeProjectileMesh(p);
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.fromPlayer) {
        let consumed = false;

        // Hit enemies
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const e = this.enemies[j];
          if (p.hitIds.has(e.id)) continue;
          if (circleCollision(p.x, p.z, p.radius, e.x, e.z, e.radius)) {
            if (p.splashRadius > 0) {
              this.applySplashDamage(p.x, p.z, p.splashRadius, p.damage, WEAPONS[p.weaponId].hexColor);
            } else {
              this.damageEnemy(e, p.damage, false);
              this.effects.spawnBurst(p.x, p.z, WEAPONS[p.weaponId].hexColor, 4, 6, 0.4, 0.18);
            }
            if (p.piercing) {
              p.hitIds.add(e.id);
            } else {
              consumed = true;
              break;
            }
          }
        }

        // Hit boss
        if (!consumed && this.boss && !this.boss.dying && !p.hitIds.has(-99)) {
          if (circleCollision(p.x, p.z, p.radius, this.boss.x, this.boss.z, this.boss.radius)) {
            this.damageBoss(p.damage);
            this.effects.spawnBurst(p.x, p.z, WEAPONS[p.weaponId].hexColor, 6, 7, 0.52, 0.24);
            if (p.piercing) {
              p.hitIds.add(-99);
            } else {
              consumed = true;
            }
          }
        }

        // Hit asteroid hazards
        if (!consumed) {
          for (let hIdx = this.hazards.length - 1; hIdx >= 0; hIdx--) {
            const ast = this.hazards[hIdx];
            if (circleCollision(p.x, p.z, p.radius, ast.x, ast.z, ast.radius)) {
              ast.hp -= p.damage;
              this.effects.spawnBurst(p.x, p.z, 0xc9b59d, 4, 5, 0.42, 0.2);
              if (ast.hp <= 0) {
                this.world.scene.remove(ast.mesh);
                this.hazards.splice(hIdx, 1);
                this.effects.spawnBurst(ast.x, ast.z, 0xc99c6b, 14, 10, 0.85, 0.42);
                this.audio.playExplosion(false);
                this.addScore(90);
                if (Math.random() < 0.22) this.spawnPowerUp('energy', ast.x, ast.z);
              }
              if (!p.piercing) {
                consumed = true;
                break;
              }
            }
          }
        }

        if (consumed) {
          this.removeProjectileMesh(p);
          this.projectiles.splice(i, 1);
        }
      } else {
        // Enemy shot vs Player
        if (circleCollision(p.x, p.z, p.radius, this.playerX, this.playerZ, 0.88)) {
          this.applyDamageToPlayer(p.damage);
          this.removeProjectileMesh(p);
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  private applySplashDamage(x: number, z: number, radius: number, dmg: number, hexColor: number): void {
    this.effects.spawnRing(x, z, hexColor, radius * 1.15, 0.3);
    this.effects.spawnBurst(x, z, hexColor, 10, 9, 0.65, 0.32);
    this.audio.playExplosion(false);
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (circleCollision(x, z, radius, e.x, e.z, e.radius)) {
        this.damageEnemy(e, dmg, false);
      }
    }
    if (this.boss && !this.boss.dying && circleCollision(x, z, radius, this.boss.x, this.boss.z, this.boss.radius)) {
      this.damageBoss(dmg);
    }
  }

  private spawnPowerUp(type: PowerUpType, x: number, z: number): void {
    const mesh = createPowerUpMeshInstance(type);
    mesh.position.set(x, 0.25, z);
    this.world.scene.add(mesh);
    this.powerUps.push({
      type,
      x,
      z,
      vx: (Math.random() - 0.5) * 1.6,
      vz: 3.1 + Math.random() * 0.9,
      age: 0,
      mesh,
    });
  }

  private updatePowerUps(dt: number): void {
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const pu = this.powerUps[i];
      pu.age += dt;
      pu.x += pu.vx * dt;
      pu.vx *= 0.97;
      pu.z += pu.vz * dt;

      // Subtle short-range pull only once player navigates close
      const dx = this.playerX - pu.x;
      const dz = this.playerZ - pu.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 3.4 && dist > 0.01) {
        pu.x += (dx / dist) * 7.5 * dt;
        pu.z += (dz / dist) * 7.5 * dt;
      }

      pu.mesh.position.set(pu.x, 0.25 + Math.sin(pu.age * 4.5) * 0.14, pu.z);
      pu.mesh.rotation.y += dt * 2.4;

      if (circleCollision(pu.x, pu.z, 1.0, this.playerX, this.playerZ, 1.05)) {
        this.collectPowerUp(pu.type);
        this.world.scene.remove(pu.mesh);
        this.powerUps.splice(i, 1);
        continue;
      }

      if (pu.z > PLAYFIELD_BOUNDS.maxZ + 3.0) {
        this.world.scene.remove(pu.mesh);
        this.powerUps.splice(i, 1);
      }
    }
  }

  private collectPowerUp(type: PowerUpType): void {
    const def = POWERUPS[type];
    this.audio.playPickup();
    this.effects.spawnBurst(this.playerX, this.playerZ, def.hexColor, 10, 7, 0.65, 0.35);
    this.effects.spawnRing(this.playerX, this.playerZ, def.hexColor, 2.5, 0.32);
    this.showToast(def.label.toUpperCase(), def.color);

    switch (type) {
      case 'weapon_laser':
        this.unlockedWeapons.laser = true;
        this.weaponLevels.laser = Math.min(4, this.weaponLevels.laser + 1);
        this.activeWeapon = 'laser';
        break;
      case 'weapon_homing':
        this.unlockedWeapons.homing = true;
        this.weaponAmmo.homing = Math.min(WEAPONS.homing.maxAmmo + 18, this.weaponAmmo.homing + 14);
        this.activeWeapon = 'homing';
        break;
      case 'weapon_plasma':
        this.unlockedWeapons.plasma = true;
        this.weaponLevels.plasma = Math.min(4, this.weaponLevels.plasma + 1);
        this.activeWeapon = 'plasma';
        break;
      case 'weapon_spread':
        this.unlockedWeapons.spread = true;
        this.weaponLevels.spread = Math.min(4, this.weaponLevels.spread + 1);
        this.activeWeapon = 'spread';
        break;
      case 'weapon_electric':
        this.unlockedWeapons.electric = true;
        this.weaponLevels.electric = Math.min(4, this.weaponLevels.electric + 1);
        this.activeWeapon = 'electric';
        break;
      case 'weapon_nova':
      case 'special_charge':
        this.weaponAmmo.nova = Math.min(5, this.weaponAmmo.nova + 1);
        break;
      case 'upgrade_damage':
        this.tempDamageBonus = Math.min(1.5, this.tempDamageBonus + 0.18);
        break;
      case 'upgrade_firerate':
        this.tempFireRateBonus = Math.min(1.2, this.tempFireRateBonus + 0.14);
        break;
      case 'upgrade_multishot':
        this.extraShots = Math.min(2, this.extraShots + 1);
        break;
      case 'upgrade_speed':
        this.tempFireRateBonus = Math.min(1.2, this.tempFireRateBonus + 0.08);
        break;
      case 'upgrade_ammo':
        this.weaponAmmo.homing = Math.min(WEAPONS.homing.maxAmmo + 24, this.weaponAmmo.homing + 16);
        break;
      case 'shield_restore':
        this.shield = Math.min(this.maxShield, this.shield + this.maxShield * 0.55);
        break;
      case 'health_restore':
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.45);
        break;
      case 'invulnerable':
        this.invulnTimer = Math.max(this.invulnTimer, 5.0);
        break;
      case 'armor_up':
        this.armor = Math.min(0.55, this.armor + 0.06);
        break;
      case 'extra_life':
        this.lives = Math.min(this.maxLives, this.lives + 1);
        break;
      case 'energy':
        this.energy = Math.min(this.maxEnergy, this.energy + 48);
        break;
      case 'score_bonus':
        this.addScore(500);
        break;
    }
    this.hudDirty = true;
  }

  private updateHazards(dt: number): void {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.x += h.vx * dt;
      h.z += h.vz * dt;
      h.rx += h.vrx * dt;
      h.ry += h.vry * dt;
      h.mesh.position.set(h.x, 0, h.z);
      h.mesh.rotation.set(h.rx, h.ry, 0);

      if (circleCollision(h.x, h.z, h.radius, this.playerX, this.playerZ, 0.95)) {
        this.applyDamageToPlayer(24);
        this.effects.spawnBurst(h.x, h.z, 0xc99c6b, 14, 11, 0.85, 0.42);
        this.world.scene.remove(h.mesh);
        this.hazards.splice(i, 1);
        continue;
      }

      if (h.z > PLAYFIELD_BOUNDS.maxZ + 4.5) {
        this.world.scene.remove(h.mesh);
        this.hazards.splice(i, 1);
      }
    }
  }

  private applyDamageToPlayer(rawDamage: number): void {
    const res = applyPlayerDamage(
      {
        hp: this.hp,
        maxHp: this.maxHp,
        shield: this.shield,
        maxShield: this.maxShield,
        armor: this.armor,
        lives: this.lives,
        invulnTimer: this.invulnTimer,
      },
      rawDamage,
    );
    if (res.shieldAbsorbed === 0 && res.hullDamage === 0 && !res.lifeLost) return;

    this.hp = res.hp;
    this.shield = res.shield;
    this.lives = res.lives;
    this.invulnTimer = res.invulnTimer;
    this.shieldRegenDelay = 3.2;
    this.damageTaken += Math.round(res.hullDamage + res.shieldAbsorbed);

    if (res.shieldAbsorbed > 0) {
      this.shieldFlash = 1.0;
      this.audio.playShieldHit();
    }
    if (res.hullDamage > 0) {
      this.camShakeTrauma = Math.min(1, this.camShakeTrauma + 0.45);
      this.audio.playPlayerHurt();
      this.effects.spawnBurst(this.playerX, this.playerZ, 0xf25555, 10, 9, 0.72, 0.36);
    }

    if (res.destroyed) {
      this.effects.spawnBurst(this.playerX, this.playerZ, 0xff8844, 38, 18, 1.35, 0.78);
      this.effects.spawnRing(this.playerX, this.playerZ, 0xf25555, 8.5, 0.55);
      this.audio.playExplosion(true);
      this.playerRig.group.visible = false;
      this.screen = 'game_over';
      this.audio.setMusicPlaying(false);
      this.audio.playGameOver();
      this.persistHighScore();
      this.syncBodyDataset();
    } else if (res.lifeLost) {
      this.effects.spawnBurst(this.playerX, this.playerZ, 0xff9944, 24, 14, 1.1, 0.6);
      this.effects.spawnRing(this.playerX, this.playerZ, 0x3ef0ff, 6.0, 0.45);
      this.audio.playExplosion(true);
      this.showToast('HULL BREACHED · BACKUP ENGAGED', '#f5b942');
    }
    this.hudDirty = true;
    this.emitHud(true);
  }

  private addScore(basePoints: number): void {
    const gain = computeScoreGain(basePoints, this.combo, this.saveData.settings.difficulty);
    this.score += gain;
    this.combo = Math.min(20, this.combo + 1);
    this.comboTimer = 3.2;
    if (this.score > this.saveData.highScore) {
      this.saveData = { ...this.saveData, highScore: this.score };
    }
  }

  private persistHighScore(): void {
    SaveManager.save(this.saveData);
  }

  private completeMission(): void {
    if (this.screen !== 'playing') return;
    const m = this.currentMission;
    this.addScore(m.rewardScore);
    this.lastRewardScore = m.rewardScore;

    const alreadyDone = this.saveData.completedMissions.includes(m.id);
    const awardedPoints = alreadyDone ? Math.ceil(m.rewardUpgradePoints * 0.5) : m.rewardUpgradePoints;
    this.lastRewardPoints = awardedPoints;
    const completed = alreadyDone
      ? this.saveData.completedMissions
      : [...this.saveData.completedMissions, m.id].sort((a, b) => a - b);
    const nextUnlock = Math.min(MISSIONS.length, Math.max(this.saveData.unlockedMission, m.id + 1));
    this.unlockedNextMission = nextUnlock > this.saveData.unlockedMission;

    this.saveData = {
      ...this.saveData,
      highScore: Math.max(this.saveData.highScore, this.score),
      unlockedMission: nextUnlock,
      completedMissions: completed,
      upgradePoints: this.saveData.upgradePoints + awardedPoints,
    };
    SaveManager.save(this.saveData);

    this.audio.setMusicPlaying(false);
    this.audio.playVictory();
    this.screen = m.id === MISSIONS.length ? 'campaign_complete' : 'mission_complete';
    this.syncBodyDataset();
    this.emitHud(true);
  }

  private showToast(text: string, color: string): void {
    this.toastText = text;
    this.toastColor = color;
    this.toastTimer = 2.0;
    this.hudDirty = true;
  }

  private emitHud(force: boolean): void {
    if (!force && !this.hudDirty && this.hudEmitTimer < 0.085) return;
    this.hudEmitTimer = 0;
    this.hudDirty = false;

    const m = this.currentMission;
    const totalSteps = m.waves.length + (m.boss ? 1 : 0);
    const doneSteps = Math.min(this.waveIndex, m.waves.length) + (this.boss && this.boss.dying ? 1 : 0);
    const progressRatio = Math.max(0, Math.min(1, doneSteps / Math.max(1, totalSteps)));

    const weaponsHud: WeaponHudState[] = WEAPON_ORDER.map((id) => {
      const def = WEAPONS[id];
      return {
        id,
        keyIndex: def.keyIndex,
        name: def.name,
        shortName: def.shortName,
        role: def.role,
        unlocked: this.unlockedWeapons[id],
        level: this.weaponLevels[id],
        ammo: this.weaponAmmo[id],
        maxAmmo: def.maxAmmo,
        cooldownRatio:
          id === this.activeWeapon && def.cooldown > 0
            ? Math.min(1, this.weaponCooldown / def.cooldown)
            : 0,
        color: def.color,
        usesAmmo: def.usesAmmo,
        energyCost: def.energyCost,
      };
    });

    this.onHudUpdate({
      screen: this.screen,
      score: Math.round(this.score),
      highScore: Math.round(this.saveData.highScore),
      combo: this.combo,
      comboTimer: Math.max(0, Math.min(1, this.comboTimer / 3.2)),
      hp: Math.round(this.hp),
      maxHp: Math.round(this.maxHp),
      hpGhost: Math.round(this.hpGhost),
      shield: Math.round(this.shield),
      maxShield: Math.round(this.maxShield),
      armor: Math.round(this.armor * 100),
      energy: Math.round(this.energy),
      maxEnergy: Math.round(this.maxEnergy),
      lives: this.lives,
      maxLives: this.maxLives,
      invulnTimer: this.invulnTimer,
      boostCooldownRatio: Math.max(0, Math.min(1, this.boostCooldown / 2.4)),
      specialCharges: this.weaponAmmo.nova,
      activeWeapon: this.activeWeapon,
      weapons: weaponsHud,
      missionId: m.id,
      missionName: m.name,
      missionCode: m.code,
      objectiveText: m.objectiveText,
      waveIndex: Math.min(this.waveIndex + 1, m.waves.length),
      totalWaves: m.waves.length,
      progressRatio,
      enemiesRemaining: this.enemies.length + (this.boss && !this.boss.dying ? 1 : 0),
      bossActive: Boolean(this.boss),
      bossName: this.boss ? BOSSES[this.boss.type].name : '',
      bossSubtitle: this.boss ? BOSSES[this.boss.type].subtitle : '',
      bossHp: this.boss ? Math.round(this.boss.hp) : 0,
      bossMaxHp: this.boss ? Math.round(this.boss.maxHp) : 1,
      bossPhase: this.boss ? this.boss.phase : 1,
      bossPhases: this.boss ? this.boss.phases : 1,
      bossWarningTimer: this.bossWarningTimer,
      toastText: this.toastText,
      toastColor: this.toastColor,
      runTimeSec: Math.round(this.runTimeSec),
      kills: this.kills,
      damageTaken: this.damageTaken,
      lastRewardPoints: this.lastRewardPoints,
      lastRewardScore: this.lastRewardScore,
      unlockedNextMission: this.unlockedNextMission,
      muted: this.saveData.settings.muted,
    });
  }

  dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMoveBound);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDownBound);
    window.removeEventListener('pointerup', this.handlePointerUpBound);
    this.renderer.domElement.removeEventListener('wheel', this.handleWheelBound);
    window.removeEventListener('blur', this.handleBlurBound);
    document.removeEventListener('visibilitychange', this.handleVisibilityBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestoredBound);

    this.clearBattlefield();
    this.audio.dispose();
    this.effects.dispose();
    this.world.dispose();
    this.textures.dispose();
    Object.values(this.projGeos).forEach((g) => g.dispose());
    this.enemyShotMat.dispose();
    this.enemySniperMat.dispose();
    this.asteroidMat.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
