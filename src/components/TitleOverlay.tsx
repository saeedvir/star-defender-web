import { Maximize2, Minimize2, RotateCw } from 'lucide-react';
import { TitleLogoSvg } from './HudIcons';

interface TitleOverlayProps {
  highScore: number;
  unlockedMission: number;
  upgradePoints: number;
  isFullscreen: boolean;
  isPortraitMobile: boolean;
  onStart: () => void;
  onOpenMissions: () => void;
  onOpenUpgrades: () => void;
  onOpenSettings: () => void;
  onToggleFullscreen: () => void;
  onRotateLandscape: () => void;
}

export function TitleOverlay({
  highScore,
  unlockedMission,
  upgradePoints,
  isFullscreen,
  isPortraitMobile,
  onStart,
  onOpenMissions,
  onOpenUpgrades,
  onOpenSettings,
  onToggleFullscreen,
  onRotateLandscape,
}: TitleOverlayProps) {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-5 md:p-12 sv-safe-inset pointer-events-none">
      {/* Top-right compact viewport buttons (Fullscreen + Mobile Rotate) */}
      <div className="flex justify-end items-center gap-2 pointer-events-auto">
        {isPortraitMobile && (
          <button
            type="button"
            onClick={onRotateLandscape}
            aria-label="Rotate to landscape fullscreen"
            className="sv-btn-secondary sv-chamfer-sm px-2.5 h-9 flex items-center gap-1.5 text-[11px] font-mono uppercase whitespace-nowrap"
          >
            <RotateCw className="w-3.5 h-3.5" />
            Rotate
          </button>
        )}
        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          className="sv-btn-secondary sv-chamfer-sm px-2.5 h-9 flex items-center gap-1.5 text-[11px] font-mono uppercase whitespace-nowrap"
        >
          {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{isFullscreen ? 'Exit' : 'Fullscreen'}</span>
        </button>
      </div>

      {/* Asymmetric Left Lockup over calm negative space */}
      <div className="flex-1 flex items-center">
        <div className="w-full max-w-md pointer-events-auto">
          <TitleLogoSvg className="w-full max-w-[360px] mb-4 drop-shadow-[0_12px_32px_rgba(0,0,0,0.85)]" />

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-[#90d8b6] mb-6 pl-1">
            <span className="tabular-nums">HIGH SCORE {highScore.toLocaleString()}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">SECTOR {unlockedMission}/10</span>
            {upgradePoints > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#f5b942] tabular-nums">{upgradePoints} UPGRADE PT</span>
              </>
            )}
          </div>

          <div className="flex flex-col gap-2.5 max-w-[260px]">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="sv-btn-primary sv-chamfer py-3.5 px-6 text-base uppercase whitespace-nowrap"
            >
              {unlockedMission > 1 ? `Play Mission ${unlockedMission}` : 'Start Campaign'}
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onOpenMissions}
                className="sv-btn-secondary sv-chamfer-sm py-2.5 px-3 text-xs uppercase whitespace-nowrap"
              >
                Missions
              </button>
              <button
                type="button"
                onClick={onOpenUpgrades}
                className="sv-btn-secondary sv-chamfer-sm py-2.5 px-3 text-xs uppercase whitespace-nowrap"
              >
                Upgrades
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenSettings}
              className="sv-btn-secondary sv-chamfer-sm py-2 px-3 text-xs uppercase whitespace-nowrap"
            >
              Settings
            </button>
          </div>
        </div>
      </div>

      {/* Single flat control hint line in bottom safe margin */}
      <div className="text-center md:text-left text-[11px] font-mono tracking-wider text-[#95c9b0]/85">
        WASD / Mouse Move · Space / Click Fire · 1-6 Weapons · Q/E Cycle · Shift Nova · F Fullscreen · Esc Pause
      </div>
    </div>
  );
}
