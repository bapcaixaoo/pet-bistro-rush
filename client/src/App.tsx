import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DISHES, INGREDIENTS, getItemLabel } from '@pet-bistro/shared';
import { AudioManager } from './audio/AudioManager';
import { InputController } from './input/InputController';
import { GameClient } from './net/GameClient';
import { BistroScene } from './scene/BistroScene';
import { COUNTER_TOP_Y, TABLE_TOP_Y, BOARD_TOP_Y, TILE_SIZE } from './engine/assetScale';
import { useGameStore } from './store/gameStore';
import { LobbyScreen } from './components/LobbyScreen';
import { TopHud } from './components/TopHud';
import { OrderBubbleOverlay } from './components/OrderBubbleOverlay';
import { NightShopPanel } from './components/NightShopPanel';
import { RoguelikeCardModal } from './components/RoguelikeCardModal';
import { RecipeBookModal } from './components/RecipeBookModal';
import { SummaryAndEsportsModal } from './components/SummaryAndEsportsModal';
import { IntroGuideModal } from './components/IntroGuideModal';
import { TutorialHudCard } from './components/TutorialHudCard';
import { GameIcon } from './components/GameIcon';

const PRAISE_LINES = ['Ngon tuyệt!', 'Khách thích quá!', 'Tuyệt vời!', 'Đầu bếp siêu đẳng!'];

export const App: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<BistroScene | null>(null);
  const audioRef = useRef<AudioManager | null>(null);
  const clientRef = useRef<GameClient | null>(null);
  const inputRef = useRef<InputController | null>(null);

  const snapshot = useGameStore((s) => s.snapshot);
  const connectionStatus = useGameStore((s) => s.connectionStatus);
  const connectionMessage = useGameStore((s) => s.connectionMessage);
  const pauseMenuOpen = useGameStore((s) => s.pauseMenuOpen);
  const recipeBookOpen = useGameStore((s) => s.recipeBookOpen);
  const introOpen = useGameStore((s) => s.introOpen);
  const debugOverlayOpen = useGameStore((s) => s.debugOverlayOpen);
  const mySide = useGameStore((s) => s.mySide);
  const chefIndex = useGameStore((s) => s.chefIndex);
  const [debugStats, setDebugStats] = useState<{
    fps: number;
    qualityLevel: 'high' | 'low';
    tileSize: number;
    heights: Record<string, number>;
  } | null>(null);

  useEffect(() => {
    if (!debugOverlayOpen) return;
    const sample = () => {
      if (sceneRef.current) setDebugStats(sceneRef.current.getDebugStats());
    };
    sample();
    const id = setInterval(sample, 500);
    return () => clearInterval(id);
  }, [debugOverlayOpen]);

  const handleCloseIntro = () => {
    const st = useGameStore.getState();
    st.markIntroSeen();
    st.setIntroOpen(false);
    if (clientRef.current?.isLocal() && st.snapshot?.phase === 'lobby') {
      clientRef.current.startDay();
    }
  };

  useEffect(() => {
    clientRef.current?.setLocalPaused(introOpen || pauseMenuOpen || recipeBookOpen);
  }, [introOpen, pauseMenuOpen, recipeBookOpen]);

  const heldHint = useMemo(() => {
    if (!snapshot || snapshot.phase !== 'day') return null;
    const idx = snapshot.mode === 'solo' ? snapshot.activeSoloChefIndex : chefIndex;
    const chef = snapshot.chefs[idx];
    if (!chef?.held) return null;
    const item = chef.held;
    const name = item.label || getItemLabel(item.itemId);
    if (item.itemId === 'water_mug') {
      return {
        name,
        tip: item.hasWater ? 'Tạt vào bếp cháy bằng E' : 'Nạp lại nước tại Bình nước / Bồn rửa',
        icon: 'emote_drop',
      };
    }
    if (item.itemId === 'plate_dirty') {
      return { name, tip: 'Mang tới Bồn rửa rồi giữ E để rửa sạch', icon: 'warning' };
    }
    if (item.state === 'burnt' || item.state === 'melted') {
      return { name, tip: 'Bỏ vào Thùng rác (vẫn giữ nguyên dĩa sạch)', icon: 'trashcan' };
    }
    if (DISHES[item.itemId]) {
      return { name, tip: 'Mang giao tới bàn khách có bóng món giống vậy', icon: 'emote_star' };
    }
    if (item.itemId === 'plate_clean' || item.itemId === 'bowl_clean') {
      return { name, tip: 'Ghép nguyên liệu đã sơ chế (bấm thẳng vào thùng bánh mì cũng được!)', icon: 'card_add' };
    }
    const ing = INGREDIENTS[item.itemId];
    if (ing?.chopTo) {
      return { name, tip: 'Đặt lên Thớt rồi giữ E để thái nhanh', icon: 'wrench' };
    }
    if (ing?.cookTo) {
      const appName = ing.cookAppliance === 'pot' ? 'Nồi' : ing.cookAppliance === 'steamer' ? 'Xửng hấp' : 'Chảo';
      return { name, tip: `Đặt lên Bếp (${appName}) để nấu chín`, icon: 'fire' };
    }
    return { name, tip: 'Đặt lên Dĩa sạch hoặc ghép trực tiếp trên Quầy', icon: 'checkmark' };
  }, [snapshot, chefIndex]);

  useEffect(() => {
    const audio = new AudioManager();
    void audio.init();
    audio.setMuted(useGameStore.getState().muted);
    audioRef.current = audio;

    const client = new GameClient((events) => {
      audio.handleSimEvents(events);
      const st = useGameStore.getState();
      for (const ev of events) {
        if (ev.type === 'tutorial_step_done') {
          st.triggerTutorialFlash();
        } else if (ev.type === 'tutorial_complete') {
          st.markTutorialDone();
        } else if (st.snapshot?.difficulty === 'easy') {
          if (ev.type === 'serve') {
            st.showPraise(PRAISE_LINES[Math.floor(Math.random() * PRAISE_LINES.length)]);
          } else if (ev.type === 'day_end') {
            st.showPraise('Xong ca rồi! Lên ngày mới thôi!');
          }
        }
      }
    });
    clientRef.current = client;

    if (canvasRef.current) {
      const scene = new BistroScene(canvasRef.current, {
        onBubblesUpdate: (bubbles) => useGameStore.getState().setBubbles(bubbles),
        onStationOverlaysUpdate: (overlays) => useGameStore.getState().setStationOverlays(overlays),
        onContextPromptUpdate: (prompt) => useGameStore.getState().setContextPrompt(prompt),
        onTileClick: (tx, ty) => {
          const st = useGameStore.getState();
          const snap = st.snapshot;
          if (!snap || snap.phase !== 'night') return;
          if (st.selectedOfferId) {
            client.nightBuy(st.mySide, st.selectedOfferId, tx, ty, st.nightRotateDir);
            st.setSelectedOffer(null);
            return;
          }
          if (st.selectedTile && (st.selectedTile.x !== tx || st.selectedTile.y !== ty)) {
            const tile = snap.stations.find((x) => x.x === tx && x.y === ty);
            if (tile && tile.type === 'floor') {
              client.nightMove(st.mySide, st.selectedTile.x, st.selectedTile.y, tx, ty);
              st.setSelectedTile(null);
              return;
            }
          }
          st.setSelectedTile({ x: tx, y: ty });
        },
      });
      sceneRef.current = scene;
    }

    const input = new InputController({
      onAnyKey: () => audio.unlock(),
      onSwapSolo: () => client.swapSolo(),
      onRotateNight: () => {
        const st = useGameStore.getState();
        if (st.snapshot?.phase === 'night') {
          if (st.selectedTile) {
            client.nightRotate(st.mySide, st.selectedTile.x, st.selectedTile.y);
          } else {
            st.cycleNightDir();
          }
        }
      },
      onToggleRecipeBook: () => {
        const st = useGameStore.getState();
        st.setRecipeBookOpen(!st.recipeBookOpen);
      },
      onToggleMute: () => {
        const st = useGameStore.getState();
        st.toggleMute();
        audio.setMuted(useGameStore.getState().muted);
      },
      onToggleFullscreen: () => {
        if (!document.fullscreenElement) {
          void document.documentElement.requestFullscreen().catch(() => {});
        } else {
          void document.exitFullscreen().catch(() => {});
        }
      },
      onToggleDebug: () => {
        useGameStore.getState().toggleDebugOverlay();
      },
      onEscape: () => {
        const st = useGameStore.getState();
        if (st.introOpen) {
          st.markIntroSeen();
          st.setIntroOpen(false);
          if (clientRef.current?.isLocal() && st.snapshot?.phase === 'lobby') {
            clientRef.current.startDay();
          }
        } else if (st.recipeBookOpen) {
          st.setRecipeBookOpen(false);
        } else {
          st.setPauseMenuOpen(!st.pauseMenuOpen);
        }
      },
    });
    inputRef.current = input;

    // Input polling at 20 Hz (sends only during Day phase)
    const inputTimer = setInterval(() => {
      const snap = useGameStore.getState().snapshot;
      if (!snap || snap.phase !== 'day') return;
      const st = useGameStore.getState();
      if (st.introOpen || st.recipeBookOpen || st.pauseMenuOpen) {
        input.clearAll();
        return;
      }
      client.sendInput(input.sampleAndConsume());
    }, 50);

    // Sync Zustand snapshot to Three.js scene
    const unsub = useGameStore.subscribe((state) => {
      if (state.snapshot && sceneRef.current) {
        const activeIdx =
          state.snapshot.mode === 'solo' ? state.snapshot.activeSoloChefIndex : state.chefIndex;
        sceneRef.current.setActiveChefIndex(activeIdx);
        sceneRef.current.setSnapshot(state.snapshot);
      }
    });

    // If URL is /r/:roomId, prefill online join
    const match = window.location.pathname.match(/^\/r\/([A-Za-z0-9_-]+)/);
    if (match) {
      void client.connectOnline(match[1], 'coop', 'normal');
    }

    return () => {
      clearInterval(inputTimer);
      unsub();
      input.dispose();
      audio.disposeMatch();
      client.disconnect();
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, []);

  const handleStartLocal = (mode: Parameters<GameClient['startLocal']>[0], diff: Parameters<GameClient['startLocal']>[1]) => {
    audioRef.current?.unlock();
    void audioRef.current?.playBgm(mode === 'versus' ? 'bgm_rush_hour' : 'bgm_bistro_day');
    const st = useGameStore.getState();
    clientRef.current?.startLocal(mode, diff, {
      noFailMode: st.noFailMode,
      lightSabotage: st.lightSabotage,
    });
    if (!st.introSeen) {
      st.setIntroOpen(true);
    } else {
      clientRef.current?.startDay();
    }
  };

  const handleStartTutorial = () => {
    audioRef.current?.unlock();
    void audioRef.current?.playBgm('bgm_bistro_day');
    const st = useGameStore.getState();
    st.markIntroSeen();
    st.setIntroOpen(false);
    st.setPauseMenuOpen(false);
    sceneRef.current?.disposeMatch();
    clientRef.current?.startLocal('tutorial', 'easy', { noFailMode: true });
    clientRef.current?.startDay();
  };

  const handleStartDay1FromTutorial = () => {
    const st = useGameStore.getState();
    const targetMode = st.selectedMode === 'tutorial' ? 'solo' : st.selectedMode;
    const targetDiff = st.selectedDifficulty;
    sceneRef.current?.disposeMatch();
    st.resetMatchState();
    clientRef.current?.tutorialSkipAll(targetMode, targetDiff);
  };

  const handleStartOnline = (roomId: string, mode: Parameters<GameClient['startLocal']>[0], diff: Parameters<GameClient['startLocal']>[1]) => {
    audioRef.current?.unlock();
    void audioRef.current?.playBgm(mode === 'versus' ? 'bgm_rush_hour' : 'bgm_bistro_day');
    const st = useGameStore.getState();
    void clientRef.current?.connectOnline(roomId, mode, diff, {
      noFailMode: st.noFailMode,
      lightSabotage: st.lightSabotage,
    });
  };

  const handleBackLobby = () => {
    sceneRef.current?.disposeMatch();
    audioRef.current?.disposeMatch();
    clientRef.current?.disconnect();
    useGameStore.getState().resetMatchState();
    useGameStore.getState().setSnapshot(null);
    useGameStore.getState().setConnection('idle', '');
  };

  return (
    <div className="app-root">
      <canvas ref={canvasRef} className="bistro-canvas" />

      <OrderBubbleOverlay />

      {snapshot && (
        <TopHud
          onOpenIntro={() => useGameStore.getState().setIntroOpen(true)}
          onToggleRecipeBook={() =>
            useGameStore.getState().setRecipeBookOpen(!useGameStore.getState().recipeBookOpen)
          }
          onToggleMute={() => {
            useGameStore.getState().toggleMute();
            audioRef.current?.setMuted(useGameStore.getState().muted);
          }}
          onToggleFullscreen={() => {
            if (!document.fullscreenElement) void document.documentElement.requestFullscreen().catch(() => {});
            else void document.exitFullscreen().catch(() => {});
          }}
          onOpenPause={() =>
            useGameStore.getState().setPauseMenuOpen(!useGameStore.getState().pauseMenuOpen)
          }
          onFinishEarly={() => clientRef.current?.finishEarly()}
        />
      )}

      {snapshot && snapshot.mode === 'tutorial' && (
        <TutorialHudCard
          onResetStep={() => clientRef.current?.tutorialResetStep()}
          onSkipStep={() => clientRef.current?.tutorialSkipStep()}
          onSkipAll={handleStartDay1FromTutorial}
          onReplayTutorial={handleStartTutorial}
        />
      )}

      {(connectionStatus === 'waking' || connectionStatus === 'connecting' || connectionStatus === 'error') && (
        <div className="status-banner">
          <GameIcon name={connectionStatus === 'error' ? 'warning' : 'hourglass'} size={15} />
          <span>{connectionMessage}</span>
        </div>
      )}

      {debugOverlayOpen && debugStats && (
        <div className="debug-panel">
          <div className="debug-panel-title">[F9] Debug Scale & Perf</div>
          <div>FPS: {debugStats.fps} | Quality: {debugStats.qualityLevel}</div>
          <div>TILE_SIZE: {debugStats.tileSize.toFixed(2)}</div>
          <div>
            Y: counter={COUNTER_TOP_Y.toFixed(2)} board={BOARD_TOP_Y.toFixed(2)} table={TABLE_TOP_Y.toFixed(2)}
          </div>
          <div>
            Chef: {debugStats.heights.chef?.toFixed(2) ?? '-'}T | Pet: {debugStats.heights.petNormal?.toFixed(2) ?? '-'}T | VIP: {debugStats.heights.petVip?.toFixed(2) ?? '-'}T
          </div>
          <div>
            Plate: {debugStats.heights.plate?.toFixed(2) ?? '-'}T | Dish: {debugStats.heights.dish?.toFixed(2) ?? '-'}T | Ing: {debugStats.heights.ingredient?.toFixed(2) ?? '-'}T
          </div>
          <div>Tile ref: {TILE_SIZE.toFixed(2)}</div>
        </div>
      )}

      {!snapshot && (
        <LobbyScreen
          onStartLocal={handleStartLocal}
          onStartTutorial={handleStartTutorial}
          onStartOnline={handleStartOnline}
          onOpenIntro={() => useGameStore.getState().setIntroOpen(true)}
        />
      )}

      {snapshot && snapshot.phase === 'lobby' && !introOpen && (
        <div className="overlay-backdrop">
          <div className="card-panel" style={{ textAlign: 'center', width: 'min(440px, 94vw)' }}>
            <div className="brand-title" style={{ fontSize: 22 }}>
              Phòng {useGameStore.getState().roomId}
            </div>
            <div className="brand-sub">
              Chế độ: {snapshot.mode.toUpperCase()} | Sẵn sàng mở quán
            </div>
            <div className="row-controls" style={{ marginBottom: 0 }}>
              <button className="btn-primary" onClick={() => clientRef.current?.startDay()}>
                <GameIcon name="fastforward" size={18} />
                Mở Cửa Ngày 1
              </button>
              <button className="btn-secondary" onClick={() => useGameStore.getState().setIntroOpen(true)}>
                <GameIcon name="information" size={16} className="icon-tint-sky" />
                Hướng dẫn
              </button>
            </div>
          </div>
        </div>
      )}

      {snapshot && snapshot.phase === 'day' && heldHint && (
        <div className="held-hint-pill">
          <GameIcon
            name={heldHint.icon}
            size={15}
            className={
              heldHint.icon.startsWith('emote_')
                ? undefined
                : heldHint.icon === 'trashcan' || heldHint.icon === 'warning'
                ? 'icon-tint-rose'
                : heldHint.icon === 'fire'
                ? 'icon-tint-amber'
                : 'icon-tint-sky'
            }
          />
          <strong>Đang cầm: {heldHint.name}</strong>
          <span style={{ opacity: 0.75 }}>—</span>
          <span>{heldHint.tip}</span>
        </div>
      )}

      {snapshot && snapshot.phase === 'day' && (
        <div className="key-hint-strip">
          <span><span className="key-cap">WASD</span>Di chuyển</span>
          <span><span className="key-cap">E/Space</span>Tương tác/Giữ thái</span>
          <span><span className="key-cap">Q</span>Ném</span>
          <span><span className="key-cap">Shift</span>Lướt</span>
          {snapshot.mode === 'solo' && <span><span className="key-cap">Tab</span>Đổi bếp</span>}
          <span><span className="key-cap">B</span>Công thức</span>
        </div>
      )}

      <NightShopPanel
        onReroll={() => clientRef.current?.nightReroll(mySide)}
        onRotateSelected={() => {
          const tile = useGameStore.getState().selectedTile;
          if (tile) clientRef.current?.nightRotate(mySide, tile.x, tile.y);
        }}
        onSellSelected={() => {
          const tile = useGameStore.getState().selectedTile;
          if (tile) {
            clientRef.current?.nightSell(mySide, tile.x, tile.y);
            useGameStore.getState().setSelectedTile(null);
          }
        }}
        onOpenDay={() => clientRef.current?.nightReady(mySide)}
      />

      <RoguelikeCardModal onPickCard={(id) => clientRef.current?.pickCard(id)} />

      <SummaryAndEsportsModal
        onProceedSummary={() => clientRef.current?.proceedSummary()}
        onContinueEndless={() => clientRef.current?.continueEndless()}
        onRematch={() => clientRef.current?.rematch()}
        onBackLobby={handleBackLobby}
      />

      <RecipeBookModal onClose={() => useGameStore.getState().setRecipeBookOpen(false)} />

      {introOpen && <IntroGuideModal onClose={handleCloseIntro} onStartTutorial={handleStartTutorial} />}

      {pauseMenuOpen && (
        <div className="overlay-backdrop" onClick={() => useGameStore.getState().setPauseMenuOpen(false)}>
          <div className="card-panel" style={{ width: 'min(360px, 92vw)', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
            <div className="brand-title" style={{ fontSize: 22, marginBottom: 14 }}>Tạm Dừng</div>
            <div className="row-controls" style={{ flexDirection: 'column', marginBottom: 0 }}>
              <button className="btn-primary" style={{ width: '100%' }} onClick={() => useGameStore.getState().setPauseMenuOpen(false)}>
                Tiếp Tục Chơi
              </button>
              <button
                className="btn-secondary"
                style={{ width: '100%' }}
                onClick={() => {
                  useGameStore.getState().setPauseMenuOpen(false);
                  useGameStore.getState().setIntroOpen(true);
                }}
              >
                <GameIcon name="information" size={16} className="icon-tint-sky" />
                Xem Hướng Dẫn
              </button>
              <button className="btn-secondary" style={{ width: '100%' }} onClick={handleBackLobby}>
                <GameIcon name="home" size={16} className="icon-tint-sky" />
                Về Sảnh Chính
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
