import { Check, Lock, RotateCcw, X } from 'lucide-react';
import { MISSIONS } from '../data/missions';
import { computeUpgradeCost } from '../game/rules';
import type {
  Difficulty,
  GameSettings,
  GraphicsQuality,
  HudSnapshot,
  SaveData,
  ShipUpgrades,
} from '../game/types';

export function PauseModal({
  isFullscreen,
  onResume,
  onRestart,
  onToggleFullscreen,
  onOpenSettings,
  onQuitTitle,
}: {
  isFullscreen: boolean;
  onResume: () => void;
  onRestart: () => void;
  onToggleFullscreen: () => void;
  onOpenSettings: () => void;
  onQuitTitle: () => void;
}) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/65 p-4">
      <div className="sv-modal sv-chamfer w-full max-w-sm p-6 text-center">
        <h2 className="font-display font-bold text-2xl tracking-wider text-[#e9fff4] mb-1">
          PAUSED
        </h2>
        <p className="text-xs font-mono text-[#7ec9a4] mb-6">
          Press Escape or P to resume combat
        </p>
        <div className="flex flex-col gap-2.5">
          <button type="button" onClick={onResume} className="sv-btn-primary sv-chamfer-sm py-3 text-sm uppercase">
            Resume
          </button>
          <button type="button" onClick={onToggleFullscreen} className="sv-btn-secondary sv-chamfer-sm py-2.5 text-xs uppercase">
            {isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          </button>
          <button type="button" onClick={onRestart} className="sv-btn-secondary sv-chamfer-sm py-2.5 text-xs uppercase">
            Restart Mission
          </button>
          <button type="button" onClick={onOpenSettings} className="sv-btn-secondary sv-chamfer-sm py-2.5 text-xs uppercase">
            Settings
          </button>
          <button type="button" onClick={onQuitTitle} className="sv-btn-secondary sv-chamfer-sm py-2.5 text-xs uppercase">
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}

export function MissionSelectModal({
  saveData,
  onSelectMission,
  onClose,
}: {
  saveData: SaveData;
  onSelectMission: (missionId: number) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
      <div className="sv-modal sv-chamfer w-full max-w-3xl max-h-[86vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#224236]">
          <div>
            <h2 className="font-display font-bold text-xl tracking-wider text-[#e9fff4]">
              Mission Select
            </h2>
            <p className="text-xs font-mono text-[#7dc9a4]">
              {saveData.completedMissions.length}/10 completed · Select sector to deploy
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close missions" className="w-9 h-9 flex items-center justify-center sv-btn-secondary">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto sv-scroll grid grid-cols-1 sm:grid-cols-2 gap-3">
          {MISSIONS.map((m) => {
            const locked = m.id > saveData.unlockedMission;
            const completed = saveData.completedMissions.includes(m.id);
            return (
              <button
                key={m.id}
                type="button"
                disabled={locked}
                onClick={() => onSelectMission(m.id)}
                className={`text-left p-3.5 border transition-colors ${
                  locked
                    ? 'bg-[#08100d] border-[#1a2e27] opacity-50 cursor-not-allowed'
                    : 'bg-[#0d1c17] border-[#294d3f] hover:border-[#38f29c] hover:bg-[#132922]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-mono text-xs text-[#69d6a3]">{m.code} · {m.difficultyLabel}</span>
                  {locked ? (
                    <Lock className="w-3.5 h-3.5 text-[#5b7a6f]" />
                  ) : completed ? (
                    <Check className="w-4 h-4 text-[#38f29c]" />
                  ) : null}
                </div>
                <div className="font-display font-bold text-base text-[#e9fff4]">{m.name}</div>
                <p className="text-xs text-[#94b8a8] mt-1 leading-snug">{m.description}</p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const UPGRADE_ROWS: Array<{
  key: keyof ShipUpgrades;
  label: string;
  desc: string;
}> = [
  { key: 'hullLevel', label: 'Reinforced Hull', desc: '+22 Max Hull & +5% Armor per tier' },
  { key: 'shieldLevel', label: 'Aegis Capacitor', desc: '+18 Max Shield capacity per tier' },
  { key: 'weaponLevel', label: 'Weapon Core', desc: '+14% Damage across all weapons' },
  { key: 'fireRateLevel', label: 'Autoloader', desc: '+10% Fire rate per tier' },
  { key: 'speedLevel', label: 'Ion Thrusters', desc: '+1.9 Move speed per tier' },
];

export function UpgradesModal({
  saveData,
  onBuy,
  onClose,
}: {
  saveData: SaveData;
  onBuy: (key: keyof ShipUpgrades) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
      <div className="sv-modal sv-chamfer w-full max-w-lg flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#224236]">
          <div>
            <h2 className="font-display font-bold text-xl tracking-wider text-[#e9fff4]">
              Ship Upgrades
            </h2>
            <p className="text-xs font-mono text-[#f5b942] tabular-nums">
              Available Points: {saveData.upgradePoints}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close upgrades" className="w-9 h-9 flex items-center justify-center sv-btn-secondary">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-2.5">
          {UPGRADE_ROWS.map((row) => {
            const lvl = saveData.upgrades[row.key];
            const maxed = lvl >= 5;
            const cost = computeUpgradeCost(lvl);
            const canBuy = !maxed && saveData.upgradePoints >= cost;
            return (
              <div
                key={row.key}
                className="flex items-center justify-between gap-3 p-3 bg-[#0c1914] border border-[#224236]"
              >
                <div className="min-w-0">
                  <div className="font-display font-semibold text-sm text-[#e9fff4]">
                    {row.label}{' '}
                    <span className="font-mono text-xs text-[#38f29c] tabular-nums">
                      LV {lvl}/5
                    </span>
                  </div>
                  <div className="text-xs text-[#8cb3a2]">{row.desc}</div>
                </div>
                <button
                  type="button"
                  disabled={!canBuy}
                  onClick={() => onBuy(row.key)}
                  className="sv-btn-secondary px-3 py-2 text-xs font-mono shrink-0"
                >
                  {maxed ? 'MAX' : `${cost} PT`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function SettingsModal({
  settings,
  onChange,
  onResetProgress,
  onClose,
}: {
  settings: GameSettings;
  onChange: (partial: Partial<GameSettings>) => void;
  onResetProgress: () => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
      <div className="sv-modal sv-chamfer w-full max-w-md flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#224236]">
          <h2 className="font-display font-bold text-xl tracking-wider text-[#e9fff4]">
            Settings
          </h2>
          <button type="button" onClick={onClose} aria-label="Close settings" className="w-9 h-9 flex items-center justify-center sv-btn-secondary">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-4 text-sm">
          {/* Difficulty */}
          <div>
            <div className="text-xs font-mono text-[#7dc9a4] mb-1.5">DIFFICULTY</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onChange({ difficulty: d })}
                  className={`py-2 text-xs font-display font-semibold uppercase border ${
                    settings.difficulty === d
                      ? 'bg-[#1b4635] border-[#38f29c] text-[#e9fff4]'
                      : 'bg-[#0b1713] border-[#213f34] text-[#8eb3a3]'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          {/* Quality */}
          <div>
            <div className="text-xs font-mono text-[#7dc9a4] mb-1.5">GRAPHICS QUALITY</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onChange({ quality: q })}
                  className={`py-2 text-xs font-display font-semibold uppercase border ${
                    settings.quality === q
                      ? 'bg-[#1b4635] border-[#38f29c] text-[#e9fff4]'
                      : 'bg-[#0b1713] border-[#213f34] text-[#8eb3a3]'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Audio sliders */}
          <label className="block">
            <div className="flex justify-between text-xs font-mono text-[#7dc9a4] mb-1">
              <span>MUSIC VOLUME</span>
              <span className="tabular-nums">{Math.round(settings.musicVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.musicVolume}
              onChange={(e) => onChange({ musicVolume: parseFloat(e.target.value) })}
              className="w-full accent-[#38f29c]"
            />
          </label>

          <label className="block">
            <div className="flex justify-between text-xs font-mono text-[#7dc9a4] mb-1">
              <span>SFX VOLUME</span>
              <span className="tabular-nums">{Math.round(settings.sfxVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.sfxVolume}
              onChange={(e) => onChange({ sfxVolume: parseFloat(e.target.value) })}
              className="w-full accent-[#38f29c]"
            />
          </label>

          {/* Toggles */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => onChange({ muted: !settings.muted })}
              className={`py-2 text-xs font-mono border ${
                settings.muted ? 'border-[#f25555] text-[#f28f8f]' : 'border-[#2b5244] text-[#c7ebda]'
              }`}
            >
              AUDIO: {settings.muted ? 'MUTED' : 'ON'}
            </button>
            <button
              type="button"
              onClick={() => onChange({ mouseControl: !settings.mouseControl })}
              className="py-2 text-xs font-mono border border-[#2b5244] text-[#c7ebda]"
            >
              MOUSE: {settings.mouseControl ? 'ON' : 'OFF'}
            </button>
          </div>

          <button
            type="button"
            onClick={onResetProgress}
            className="w-full py-2 text-xs font-mono flex items-center justify-center gap-2 border border-[#612c2c] bg-[#1c0c0c] text-[#f28f8f] hover:border-[#f25555]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Saved Progress
          </button>
        </div>
      </div>
    </div>
  );
}

export function OutcomeModal({
  hud,
  onPrimary,
  onRestart,
  onOpenUpgrades,
  onTitle,
}: {
  hud: HudSnapshot;
  onPrimary: () => void;
  onRestart: () => void;
  onOpenUpgrades: () => void;
  onTitle: () => void;
}) {
  const isVictory = hud.screen === 'mission_complete' || hud.screen === 'campaign_complete';
  const isCampaign = hud.screen === 'campaign_complete';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
      <div className="sv-modal sv-chamfer w-full max-w-md p-6 text-center">
        <div
          className="text-xs font-mono tracking-widest mb-1"
          style={{ color: isVictory ? '#38f29c' : '#f25555' }}
        >
          {hud.missionCode} · {hud.missionName.toUpperCase()}
        </div>
        <h2 className="font-display font-bold text-3xl tracking-wide text-[#e9fff4] mb-5">
          {isCampaign ? 'Campaign Complete' : isVictory ? 'Mission Complete' : 'Mission Failed'}
        </h2>

        <div className="grid grid-cols-3 gap-2 mb-5">
          <div className="sv-screen p-2.5">
            <div className="text-[10px] font-mono text-[#76cfa5]">SCORE</div>
            <div className="font-mono text-lg text-[#e9fff4] tabular-nums">
              {hud.score.toLocaleString()}
            </div>
          </div>
          <div className="sv-screen p-2.5">
            <div className="text-[10px] font-mono text-[#76cfa5]">KILLS</div>
            <div className="font-mono text-lg text-[#e9fff4] tabular-nums">{hud.kills}</div>
          </div>
          <div className="sv-screen p-2.5">
            <div className="text-[10px] font-mono text-[#76cfa5]">
              {isVictory ? 'TIME' : 'WAVE'}
            </div>
            <div className="font-mono text-lg text-[#e9fff4] tabular-nums">
              {isVictory ? `${hud.runTimeSec}s` : `${hud.waveIndex}/${hud.totalWaves}`}
            </div>
          </div>
        </div>

        {isVictory && (
          <div className="text-xs font-mono text-[#f5b942] mb-5">
            Reward: +{hud.lastRewardScore.toLocaleString()} score · +{hud.lastRewardPoints} upgrade points
          </div>
        )}

        <div className="flex flex-col gap-2">
          <button
            type="button"
            data-start="true"
            onClick={onPrimary}
            className="sv-btn-primary sv-chamfer-sm py-3 text-sm uppercase"
          >
            {isCampaign ? 'Play Again' : isVictory ? 'Next Mission' : 'Try Again'}
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={onOpenUpgrades} className="sv-btn-secondary sv-chamfer-sm py-2.5 text-xs uppercase">
              Upgrades
            </button>
            <button type="button" onClick={onRestart} className="sv-btn-secondary sv-chamfer-sm py-2.5 text-xs uppercase">
              Replay
            </button>
          </div>
          <button type="button" onClick={onTitle} className="sv-btn-secondary sv-chamfer-sm py-2 text-xs uppercase">
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}
