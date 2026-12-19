import { useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import {
  MissionSelectModal,
  OutcomeModal,
  PauseModal,
  SettingsModal,
  UpgradesModal,
} from './components/Modals';
import { TitleOverlay } from './components/TitleOverlay';
import { GameEngine } from './game/GameEngine';
import { createDefaultSaveData } from './game/rules';
import type { GameSettings, HudSnapshot, ModalView, SaveData, ShipUpgrades } from './game/types';
import { useViewportControls } from './hooks/useViewportControls';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const { isFullscreen, isPortraitMobile, toggleFullscreen, rotateToLandscape } =
    useViewportControls();

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [saveData, setSaveData] = useState<SaveData>(() => createDefaultSaveData());
  const [modal, setModal] = useState<ModalView>('none');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'KeyF' && !e.repeat) {
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleFullscreen]);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const params = new URLSearchParams(window.location.search);
    const autoStart = params.get('autostart') === '1';

    const engine = new GameEngine(
      mountEl,
      (snap) => {
        setHud(snap);
        if (engineRef.current) {
          setSaveData({ ...engineRef.current.getSaveData() });
        }
      },
      autoStart,
    );
    engineRef.current = engine;
    setSaveData({ ...engine.getSaveData() });

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const syncSave = () => {
    if (engineRef.current) setSaveData({ ...engineRef.current.getSaveData() });
  };

  const handleStart = () => {
    setModal('none');
    const target = Math.min(saveData.unlockedMission, 10);
    engineRef.current?.startMission(target);
  };

  const handleSelectMission = (id: number) => {
    setModal('none');
    engineRef.current?.startMission(id);
  };

  const handleSettingsChange = (partial: Partial<GameSettings>) => {
    engineRef.current?.updateSettings(partial);
    syncSave();
  };

  const handleBuyUpgrade = (key: keyof ShipUpgrades) => {
    engineRef.current?.purchaseUpgrade(key);
    syncSave();
  };

  const handleResetProgress = () => {
    const fresh = engineRef.current?.resetProgress();
    if (fresh) setSaveData({ ...fresh });
  };

  const isDesktopPlaying = hud && hud.screen !== 'title';

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#05090a]">
      {/* Isolated WebGL canvas container — reserves 220px on right flank during active gameplay on desktop */}
      <div
        ref={canvasMountRef}
        data-testid="game-canvas"
        className={`absolute inset-y-0 left-0 ${isDesktopPlaying ? 'sv-canvas-playing' : 'right-0'}`}
      />

      {/* Title Screen */}
      {hud?.screen === 'title' && modal === 'none' && (
        <TitleOverlay
          highScore={saveData.highScore}
          unlockedMission={saveData.unlockedMission}
          upgradePoints={saveData.upgradePoints}
          isFullscreen={isFullscreen}
          isPortraitMobile={isPortraitMobile}
          onStart={handleStart}
          onOpenMissions={() => setModal('missions')}
          onOpenUpgrades={() => setModal('upgrades')}
          onOpenSettings={() => setModal('settings')}
          onToggleFullscreen={toggleFullscreen}
          onRotateLandscape={rotateToLandscape}
        />
      )}

      {/* Active HUD */}
      {hud && hud.screen !== 'title' && (
        <GameHud
          hud={hud}
          isFullscreen={isFullscreen}
          isPortraitMobile={isPortraitMobile}
          onSelectWeapon={(id) => engineRef.current?.selectWeapon(id)}
          onTriggerNova={() => engineRef.current?.triggerNovaSpecial()}
          onTogglePause={() => engineRef.current?.togglePause()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onToggleFullscreen={toggleFullscreen}
          onRotateLandscape={rotateToLandscape}
          onRestart={() => engineRef.current?.restartMission()}
          onTouchMove={(dx, dz) => engineRef.current?.setTouchMove(dx, dz)}
          onTouchFire={(active) => engineRef.current?.setTouchFire(active)}
        />
      )}

      {/* Pause Modal */}
      {hud?.screen === 'paused' && modal === 'none' && (
        <PauseModal
          isFullscreen={isFullscreen}
          onResume={() => engineRef.current?.togglePause()}
          onRestart={() => engineRef.current?.restartMission()}
          onToggleFullscreen={toggleFullscreen}
          onOpenSettings={() => setModal('settings')}
          onQuitTitle={() => {
            setModal('none');
            engineRef.current?.returnToTitle();
          }}
        />
      )}

      {/* Outcome Modals (Mission Complete / Campaign Complete / Game Over) */}
      {hud &&
        (hud.screen === 'mission_complete' ||
          hud.screen === 'campaign_complete' ||
          hud.screen === 'game_over') &&
        modal === 'none' && (
          <OutcomeModal
            hud={hud}
            onPrimary={() => {
              if (hud.screen === 'mission_complete') {
                engineRef.current?.nextMission();
              } else if (hud.screen === 'campaign_complete') {
                engineRef.current?.startMission(1);
              } else {
                engineRef.current?.restartMission();
              }
            }}
            onRestart={() => engineRef.current?.restartMission()}
            onOpenUpgrades={() => setModal('upgrades')}
            onTitle={() => {
              setModal('none');
              engineRef.current?.returnToTitle();
            }}
          />
        )}

      {/* Secondary Modals */}
      {modal === 'missions' && (
        <MissionSelectModal
          saveData={saveData}
          onSelectMission={handleSelectMission}
          onClose={() => setModal('none')}
        />
      )}

      {modal === 'upgrades' && (
        <UpgradesModal
          saveData={saveData}
          onBuy={handleBuyUpgrade}
          onClose={() => setModal('none')}
        />
      )}

      {modal === 'settings' && (
        <SettingsModal
          settings={saveData.settings}
          onChange={handleSettingsChange}
          onResetProgress={handleResetProgress}
          onClose={() => setModal('none')}
        />
      )}
    </div>
  );
}
