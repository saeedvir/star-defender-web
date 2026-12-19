import { Maximize2, Minimize2, Pause, RotateCcw, RotateCw, Volume2, VolumeX, Zap } from 'lucide-react';
import { useRef, useState } from 'react';
import type { HudSnapshot, WeaponId } from '../game/types';
import { ShipLifePip, WeaponIcon } from './HudIcons';

interface GameHudProps {
  hud: HudSnapshot;
  isFullscreen: boolean;
  isPortraitMobile: boolean;
  onSelectWeapon: (id: WeaponId) => void;
  onTriggerNova: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onRotateLandscape: () => void;
  onRestart: () => void;
  onTouchMove: (dx: number, dz: number) => void;
  onTouchFire: (active: boolean) => void;
}

export function GameHud({
  hud,
  isFullscreen,
  isPortraitMobile,
  onSelectWeapon,
  onTriggerNova,
  onTogglePause,
  onToggleMute,
  onToggleFullscreen,
  onRotateLandscape,
  onRestart,
  onTouchMove,
  onTouchFire,
}: GameHudProps) {
  const joyOriginRef = useRef<{ x: number; y: number } | null>(null);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const lowHp = hud.hp > 0 && hud.hp / Math.max(1, hud.maxHp) < 0.3;

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const hpGhostPct = Math.max(hpPct, Math.min(100, (hud.hpGhost / Math.max(1, hud.maxHp)) * 100));
  const shieldPct = Math.max(0, Math.min(100, (hud.shield / Math.max(1, hud.maxShield)) * 100));
  const energyPct = Math.max(0, Math.min(100, (hud.energy / Math.max(1, hud.maxEnergy)) * 100));
  const bossPct = Math.max(0, Math.min(100, (hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100));

  const handleJoyStart = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    joyOriginRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    e.currentTarget.setPointerCapture(e.pointerId);
    updateJoy(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyOriginRef.current) return;
    updateJoy(e.clientX, e.clientY);
  };

  const handleJoyEnd = () => {
    joyOriginRef.current = null;
    setJoyKnob({ x: 0, y: 0 });
    onTouchMove(0, 0);
  };

  const updateJoy = (cx: number, cy: number) => {
    if (!joyOriginRef.current) return;
    const rawX = cx - joyOriginRef.current.x;
    const rawY = cy - joyOriginRef.current.y;
    const dist = Math.hypot(rawX, rawY);
    const maxR = 26;
    const scale = dist > maxR ? maxR / dist : 1;
    const kx = rawX * scale;
    const ky = rawY * scale;
    setJoyKnob({ x: kx, y: ky });
    onTouchMove(kx / maxR, ky / maxR);
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex">
      {/* Low hull peripheral vignette */}
      {lowHp && (
        <div
          className="fixed inset-0 sv-lowhp-overlay pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 90px rgba(242, 85, 85, 0.38)',
          }}
        />
      )}

      {/* Playfield overlays (Boss Bar + Toast + Mobile Controls) */}
      <div className="relative flex-1 flex flex-col justify-between p-3 md:p-5 sv-safe-inset">
        {/* Top battlefield bar: Mobile telemetry OR Boss HP bar */}
        <div className="flex flex-col items-center gap-2">
          {/* Mobile compact header strip */}
          <div className="w-full sv-hud-mobile items-center justify-between gap-2 px-2.5 py-1.5 sv-screen sv-chamfer-sm pointer-events-auto">
            <div className="flex flex-col leading-tight min-w-0">
              <span className="text-[10px] font-mono text-[#7ed6ac] uppercase truncate">
                {hud.missionCode} · W{hud.waveIndex}/{hud.totalWaves}
              </span>
              <span className="text-base font-mono text-[#e9fff4] tabular-nums">
                {hud.score.toLocaleString()}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="w-14 sm:w-20 space-y-1 mr-0.5">
                <div className="h-1.5 bg-[#081510] border border-[#234739]">
                  <div className="h-full bg-[#38f29c]" style={{ width: `${hpPct}%` }} />
                </div>
                <div className="h-1 bg-[#081510] border border-[#1d3e4a]">
                  <div className="h-full bg-[#48d9f2]" style={{ width: `${shieldPct}%` }} />
                </div>
              </div>
              {isPortraitMobile && (
                <button
                  type="button"
                  aria-label="Rotate to landscape fullscreen"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onRotateLandscape();
                  }}
                  tabIndex={-1}
                  className="w-9 h-9 flex items-center justify-center sv-btn-secondary"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleFullscreen();
                }}
                tabIndex={-1}
                className="w-9 h-9 flex items-center justify-center sv-btn-secondary"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                aria-label="Pause game"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTogglePause();
                }}
                tabIndex={-1}
                className="w-9 h-9 flex items-center justify-center sv-btn-secondary"
              >
                <Pause className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                tabIndex={-1}
                className="w-9 h-9 flex items-center justify-center sv-btn-secondary"
              >
                {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Boss health bar across top of battlefield */}
          {hud.bossActive && (
            <div className="w-full max-w-lg sv-screen sv-chamfer-sm px-4 py-2">
              <div className="flex items-baseline justify-between mb-1">
                <div className="flex items-baseline gap-2">
                  <span className="font-display font-bold text-sm tracking-wider text-[#ff705c]">
                    {hud.bossName}
                  </span>
                  <span className="text-[11px] font-mono text-[#a6c9b8]">
                    PHASE {hud.bossPhase}/{hud.bossPhases}
                  </span>
                </div>
                <span className="font-mono text-xs text-[#e9fff4] tabular-nums">
                  {hud.bossHp.toLocaleString()} / {hud.bossMaxHp.toLocaleString()}
                </span>
              </div>
              <div className="h-2.5 w-full bg-[#1a0909] border border-[#612727] overflow-hidden">
                <div
                  className="h-full transition-[width] duration-100"
                  style={{
                    width: `${bossPct}%`,
                    background: 'linear-gradient(90deg, #ff5142 0%, #ffa84a 100%)',
                  }}
                />
              </div>
            </div>
          )}

          {/* Event toast banner */}
          {hud.toastText && (
            <div
              className="px-4 py-1 text-xs font-display font-semibold tracking-widest uppercase sv-text-shadow"
              style={{ color: hud.toastColor }}
            >
              {hud.toastText}
            </div>
          )}
        </div>

        {/* Mobile bottom touch controls */}
        <div className="sv-hud-mobile items-end justify-between gap-2 pb-1">
          <div className="flex items-end gap-2">
            {/* Dynamic Virtual Thumbstick */}
            <div
              onPointerDown={handleJoyStart}
              onPointerMove={handleJoyMove}
              onPointerUp={handleJoyEnd}
              onPointerCancel={handleJoyEnd}
              className="sv-mobile-joy pointer-events-auto w-22 h-22 rounded-full border-2 border-[#38f29c]/55 bg-[#071510]/65 flex items-center justify-center touch-none shrink-0"
              aria-label="Movement joystick"
            >
              <div
                className="sv-joystick-knob w-9 h-9 rounded-full bg-[#38f29c]/45 border border-[#38f29c]"
                style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
              />
            </div>

            {/* Mobile weapon quick-select strip */}
            <div className="sv-mobile-weapons pointer-events-auto flex items-center gap-1.5 overflow-x-auto max-w-[155px] pb-0.5">
              {hud.weapons
                .filter((w) => w.unlocked && w.id !== 'nova')
                .map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onSelectWeapon(w.id)}
                    aria-label={`Select ${w.name}`}
                    className={`w-9 h-9 shrink-0 flex flex-col items-center justify-center border ${
                      hud.activeWeapon === w.id
                        ? 'bg-[#173d2d] border-[#38f29c]'
                        : 'bg-[#091511]/85 border-[#254538]'
                    }`}
                  >
                    <WeaponIcon id={w.id} color={w.color} />
                  </button>
                ))}
            </div>
          </div>

          {/* Fire + Nova buttons */}
          <div className="pointer-events-auto flex flex-col gap-1.5 items-end">
            <button
              type="button"
              onClick={onTriggerNova}
              disabled={hud.specialCharges <= 0}
              aria-label="Activate Orbital Nova"
              className="px-2.5 h-8 text-[11px] font-display font-bold uppercase border border-[#ffe073]/75 bg-[#2a2209]/90 text-[#ffe073] disabled:opacity-35"
            >
              NOVA ({hud.specialCharges})
            </button>
            <button
              type="button"
              onPointerDown={() => onTouchFire(true)}
              onPointerUp={() => onTouchFire(false)}
              onPointerCancel={() => onTouchFire(false)}
              aria-label="Fire weapon"
              className="sv-mobile-fire w-18 h-18 rounded-full border-2 border-[#38f29c] bg-[#0f3626]/85 text-[#eafff5] font-display font-bold text-xs tracking-wider"
            >
              FIRE
            </button>
          </div>
        </div>
      </div>

      {/* Desktop Right-Flank Mechanical Emerald Status Panel (220px) */}
      <aside className="sv-hud-desktop w-[220px] shrink-0 h-full sv-console-panel pointer-events-auto flex-col justify-between p-3 gap-2.5 overflow-y-auto sv-scroll">
        <div className="flex flex-col gap-2.5">
          {/* Mission & Utility Row */}
          <div className="flex flex-col gap-1.5 border-b border-[#213e33] pb-2">
            <div className="leading-tight min-w-0">
              <div className="text-[10px] font-mono text-[#6bc79c] tracking-widest">
                {hud.missionCode}
              </div>
              <div className="font-display font-bold text-xs text-[#e5faf0] truncate">
                {hud.missionName}
              </div>
            </div>
            <div className="grid grid-cols-4 gap-1">
              <button
                type="button"
                tabIndex={-1}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleFullscreen();
                }}
                className="h-7 flex items-center justify-center sv-btn-secondary"
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                className="h-7 flex items-center justify-center sv-btn-secondary"
              >
                {hud.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Pause game"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTogglePause();
                }}
                className="h-7 flex items-center justify-center sv-btn-secondary"
              >
                <Pause className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Restart mission"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestart();
                }}
                className="h-7 flex items-center justify-center sv-btn-secondary"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Score Screen */}
          <div className="sv-screen sv-chamfer-sm p-2.5">
            <div className="flex items-center justify-between text-[10px] font-mono text-[#6ccfa0]">
              <span>SCORE</span>
              <span className="tabular-nums">
                {hud.combo > 1 ? `x${hud.combo}` : ''}
              </span>
            </div>
            <div
              data-testid="hud-score"
              className="font-mono text-2xl leading-none text-[#38f29c] tabular-nums mt-0.5"
            >
              {hud.score.toLocaleString()}
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-[#7fa896] mt-1.5">
              <span>BEST</span>
              <span className="tabular-nums">{hud.highScore.toLocaleString()}</span>
            </div>
          </div>

          {/* Defense Telemetry */}
          <div className="sv-screen sv-chamfer-sm p-2.5 space-y-2">
            {/* Hull with trailing ghost bar */}
            <div>
              <div className="flex justify-between text-[10px] font-mono mb-0.5">
                <span className="text-[#8ad9b4]">HULL</span>
                <span className="text-[#e4f7ee] tabular-nums">
                  {hud.hp}/{hud.maxHp}
                </span>
              </div>
              <div className="relative h-2 bg-[#07110e] border border-[#234739] overflow-hidden">
                <div
                  className="absolute inset-y-0 left-0 bg-[#f25555]/75"
                  style={{ width: `${hpGhostPct}%` }}
                />
                <div
                  className="absolute inset-y-0 left-0"
                  style={{
                    width: `${hpPct}%`,
                    backgroundColor: lowHp ? '#f25555' : '#38f29c',
                  }}
                />
              </div>
            </div>

            {/* Shield */}
            <div>
              <div className="flex justify-between text-[10px] font-mono mb-0.5">
                <span className="text-[#7fdaf2]">SHIELD</span>
                <span className="text-[#e4f7ee] tabular-nums">
                  {hud.shield}/{hud.maxShield}
                </span>
              </div>
              <div className="h-1.5 bg-[#07110e] border border-[#1d3e4a] overflow-hidden">
                <div className="h-full bg-[#48d9f2]" style={{ width: `${shieldPct}%` }} />
              </div>
            </div>

            {/* Energy */}
            <div>
              <div className="flex justify-between text-[10px] font-mono mb-0.5">
                <span className="text-[#a8e675]">ENERGY</span>
                <span className="text-[#e4f7ee] tabular-nums">
                  {hud.energy}%
                </span>
              </div>
              <div className="h-1.5 bg-[#07110e] border border-[#2a4723] overflow-hidden">
                <div className="h-full bg-[#a3f74d]" style={{ width: `${energyPct}%` }} />
              </div>
            </div>

            {/* Lives & Armor */}
            <div className="flex items-center justify-between pt-1 border-t border-[#1c362c]">
              <div className="flex items-center gap-0.5" aria-label={`Lives remaining: ${hud.lives}`}>
                {Array.from({ length: hud.maxLives }).map((_, i) => (
                  <ShipLifePip key={i} filled={i < hud.lives} />
                ))}
              </div>
              <span className="text-[10px] font-mono text-[#98b8ad] tabular-nums">
                ARM {hud.armor}%
              </span>
            </div>
          </div>

          {/* Weapon Selector */}
          <div className="sv-screen sv-chamfer-sm p-2">
            <div className="flex items-center justify-between text-[10px] font-mono text-[#6ccfa0] mb-1.5 px-0.5">
              <span>WEAPONS</span>
              <span>[1–6 / Q·E]</span>
            </div>
            <div className="flex flex-col gap-1">
              {hud.weapons
                .filter((w) => w.id !== 'nova')
                .map((w) => {
                  const active = hud.activeWeapon === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      disabled={!w.unlocked}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onSelectWeapon(w.id);
                      }}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 text-left border transition-colors ${
                        active
                          ? 'bg-[#173a2c] border-[#38f29c] text-[#f0fff7]'
                          : w.unlocked
                          ? 'bg-[#091411] border-[#1f3d32] text-[#a9ccb9] hover:border-[#38f29c]/60'
                          : 'bg-[#070d0b] border-[#15241f] text-[#456358] opacity-65 cursor-not-allowed'
                      }`}
                    >
                      <span className="font-mono text-[10px] w-3 text-[#6eb595]">{w.keyIndex}</span>
                      <WeaponIcon id={w.id} color={w.unlocked ? w.color : '#385249'} />
                      <div className="flex-1 min-w-0 leading-tight">
                        <div className="text-[11px] font-display font-semibold truncate">
                          {w.shortName}
                        </div>
                        <div className="text-[9px] font-mono text-[#6d9e89] truncate">
                          {w.unlocked
                            ? w.usesAmmo
                              ? `${w.ammo} RDS`
                              : w.energyCost > 0
                              ? `${w.energyCost} EN`
                              : 'INF'
                            : 'LOCKED'}
                        </div>
                      </div>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>

        {/* Bottom Panel: Special Nova + Mission Objective */}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            disabled={hud.specialCharges <= 0}
            onClick={(e) => {
              e.currentTarget.blur();
              onTriggerNova();
            }}
            className="w-full py-2 px-2.5 flex items-center justify-between border border-[#c9a342] bg-[#211a08] text-[#ffe073] hover:bg-[#33270a] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <span className="flex items-center gap-1.5 font-display font-bold text-xs tracking-wider">
              <Zap className="w-3.5 h-3.5" />
              NOVA [SHIFT]
            </span>
            <span className="font-mono text-xs tabular-nums">x{hud.specialCharges}</span>
          </button>

          <div className="sv-screen sv-chamfer-sm p-2 text-[10px] font-mono">
            <div className="flex justify-between text-[#6ccfa0] mb-0.5">
              <span>OBJECTIVE</span>
              <span className="tabular-nums">
                W{hud.waveIndex}/{hud.totalWaves}
              </span>
            </div>
            <div className="text-[#dcefe6] truncate">{hud.objectiveText}</div>
            <div className="h-1.5 bg-[#06100c] border border-[#1f4234] mt-1.5 overflow-hidden">
              <div
                className="h-full bg-[#38f29c] transition-[width] duration-200"
                style={{ width: `${Math.round(hud.progressRatio * 100)}%` }}
              />
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
