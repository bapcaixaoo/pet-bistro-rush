import React, { useEffect, useRef } from 'react';
import { AudioManager } from './audio/AudioManager';
import { InputController } from './input/InputController';
import { GameClient } from './net/GameClient';
import { BistroScene } from './scene/BistroScene';
import { useGameStore } from './store/gameStore';
import { LobbyScreen } from './components/LobbyScreen';
import { TopHud } from './components/TopHud';
import { OrderBubbleOverlay } from './components/OrderBubbleOverlay';
import { NightShopPanel } from './components/NightShopPanel';
import { RoguelikeCardModal } from './components/RoguelikeCardModal';
import { RecipeBookModal } from './components/RecipeBookModal';
import { SummaryAndEsportsModal } from './components/SummaryAndEsportsModal';
import { GameIcon } from './components/GameIcon';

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
  const mySide = useGameStore((s) => s.mySide);

  useEffect(() => {
    const audio = new AudioManager();
    void audio.init();
    audio.setMuted(useGameStore.getState().muted);
    audioRef.current = audio;

    const client = new GameClient((events) => {
      audio.handleSimEvents(events);
    });
    clientRef.current = client;

    if (canvasRef.current) {
      const scene = new BistroScene(canvasRef.current, {
        onBubblesUpdate: (bubbles) => useGameStore.getState().setBubbles(bubbles),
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
      onEscape: () => {
        const st = useGameStore.getState();
        if (st.recipeBookOpen) st.setRecipeBookOpen(false);
        else st.setPauseMenuOpen(!st.pauseMenuOpen);
      },
    });
    inputRef.current = input;

    // Input polling at 20 Hz (sends only during Day phase)
    const inputTimer = setInterval(() => {
      const snap = useGameStore.getState().snapshot;
      if (!snap || snap.phase !== 'day') return;
      const st = useGameStore.getState();
      if (st.recipeBookOpen || st.pauseMenuOpen) {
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
    clientRef.current?.startLocal(mode, diff);
    clientRef.current?.startDay();
  };

  const handleStartOnline = (roomId: string, mode: Parameters<GameClient['startLocal']>[0], diff: Parameters<GameClient['startLocal']>[1]) => {
    audioRef.current?.unlock();
    void audioRef.current?.playBgm(mode === 'versus' ? 'bgm_rush_hour' : 'bgm_bistro_day');
    void clientRef.current?.connectOnline(roomId, mode, diff);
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
        />
      )}

      {(connectionStatus === 'waking' || connectionStatus === 'connecting' || connectionStatus === 'error') && (
        <div className="status-banner">
          <GameIcon name={connectionStatus === 'error' ? 'warning' : 'hourglass'} size={15} />
          <span>{connectionMessage}</span>
        </div>
      )}

      {!snapshot && (
        <LobbyScreen onStartLocal={handleStartLocal} onStartOnline={handleStartOnline} />
      )}

      {snapshot && snapshot.phase === 'lobby' && (
        <div className="overlay-backdrop">
          <div className="card-panel" style={{ textAlign: 'center', width: 'min(440px, 94vw)' }}>
            <div className="brand-title" style={{ fontSize: 22 }}>
              Phòng {useGameStore.getState().roomId}
            </div>
            <div className="brand-sub">
              Chế độ: {snapshot.mode.toUpperCase()} | Sẵn sàng mở quán
            </div>
            <button className="btn-primary" onClick={() => clientRef.current?.startDay()}>
              <GameIcon name="fastforward" size={18} />
              Mở Cửa Ngày 1
            </button>
          </div>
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

      {pauseMenuOpen && (
        <div className="overlay-backdrop" onClick={() => useGameStore.getState().setPauseMenuOpen(false)}>
          <div className="card-panel" style={{ width: 'min(360px, 92vw)', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
            <div className="brand-title" style={{ fontSize: 22, marginBottom: 14 }}>Tạm Dừng</div>
            <div className="row-controls" style={{ flexDirection: 'column', marginBottom: 0 }}>
              <button className="btn-primary" style={{ width: '100%' }} onClick={() => useGameStore.getState().setPauseMenuOpen(false)}>
                Tiếp Tục Chơi
              </button>
              <button className="btn-secondary" style={{ width: '100%' }} onClick={handleBackLobby}>
                <GameIcon name="home" size={16} className="icon-tint-dark" />
                Về Sảnh Chính
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
