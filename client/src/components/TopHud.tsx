import React from 'react';
import { GameIcon } from './GameIcon';
import { useGameStore } from '../store/gameStore';

interface TopHudProps {
  onToggleRecipeBook: () => void;
  onOpenIntro: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onOpenPause: () => void;
  onFinishEarly: () => void;
}

export const TopHud: React.FC<TopHudProps> = ({
  onToggleRecipeBook,
  onOpenIntro,
  onToggleMute,
  onToggleFullscreen,
  onOpenPause,
  onFinishEarly,
}) => {
  const snapshot = useGameStore((s) => s.snapshot);
  const muted = useGameStore((s) => s.muted);
  const showRecipeHints = useGameStore((s) => s.showRecipeHints);
  const toggleRecipeHints = useGameStore((s) => s.toggleRecipeHints);
  const praiseToast = useGameStore((s) => s.praiseToast);
  if (!snapshot) return null;

  const isTutorial = snapshot.mode === 'tutorial';
  const s0 = snapshot.sides[0];
  const s1 = snapshot.sides[1];
  const shiftDur = Math.max(1, snapshot.shiftDurationSec || snapshot.dayDuration || 120);
  const secs = Math.ceil(snapshot.dayTimeRemaining);
  const mm = String(Math.floor(secs / 60)).padStart(2, '0');
  const ss = String(secs % 60).padStart(2, '0');
  const pct = Math.max(0, Math.min(100, (snapshot.dayTimeRemaining / shiftDur) * 100));

  return (
    <>
      <div className="top-hud">
        <div className="hud-group">
          <div className="hud-pill">
            <GameIcon name="award" size={18} className="icon-tint-sky" />
            <span>
              {isTutorial
                ? 'Ngày 0 — Bếp Tập Sự'
                : snapshot.endless
                ? `Ngày ${snapshot.day} (Endless)`
                : `Ngày ${snapshot.day}/15`}
            </span>
          </div>

          <div className={`hud-pill ${!isTutorial && s0.hearts <= 1 ? 'alert' : ''}`}>
            <GameIcon name="emote_heart" size={18} />
            <span>
              {isTutorial ? (
                'Bất tử'
              ) : snapshot.mode === 'versus' && s1 ? (
                <>
                  <span style={{ color: 'var(--ui-p1)' }}>P1 {s0.hearts}</span>
                  <span style={{ color: 'var(--ui-text-muted)', margin: '0 4px' }}>|</span>
                  <span style={{ color: 'var(--ui-p2)' }}>P2 {s1.hearts}</span>
                </>
              ) : (
                `${s0.hearts}/${s0.maxHearts}`
              )}
            </span>
          </div>

          <div className="hud-pill coin-pill">
            <GameIcon name="coin" size={18} className="icon-tint-gold" />
            <span>{s0.coins} xu</span>
          </div>

          {!isTutorial && s0.combo >= 2 && (
            <div className="hud-pill combo-hot">
              <GameIcon name="fire" size={18} className="icon-tint-amber" />
              <span>Combo x{s0.combo}</span>
            </div>
          )}
        </div>

        <div className="hud-group">
          {snapshot.phase === 'day' && !isTutorial && (
            <div className={`hud-pill shift-timer-pill ${secs <= 12 ? 'alert' : ''}`}>
              <GameIcon name="hourglass" size={16} className={secs <= 12 ? 'icon-tint-rose' : 'icon-tint-sky'} />
              <div className="shift-bar-track">
                <div
                  className="shift-bar-fill"
                  style={{
                    width: `${pct}%`,
                    background: secs <= 12 ? '#fb7185' : pct > 40 ? '#2dd4bf' : '#fbbf24',
                  }}
                />
              </div>
              <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                {mm}:{ss}
              </span>
            </div>
          )}

          {(snapshot.mode === 'solo' || isTutorial) && snapshot.phase === 'day' && (
            <div className={`hud-pill ${snapshot.activeSoloChefIndex === 0 ? 'p1-active' : 'p2-active'}`}>
              <GameIcon
                name="singleplayer"
                size={16}
                className={snapshot.activeSoloChefIndex === 0 ? 'icon-tint-sky' : 'icon-tint-violet'}
              />
              <span>Bếp #{snapshot.activeSoloChefIndex + 1} (Tab)</span>
            </div>
          )}

          <button
            className={`hud-icon-btn ${showRecipeHints ? 'active-hint' : ''}`}
            title="Bật/tắt gợi ý công thức trên phiếu khách"
            onClick={toggleRecipeHints}
          >
            <GameIcon name="emote_idea" size={18} />
          </button>
          <button className="hud-icon-btn" title="Hướng dẫn chơi" onClick={onOpenIntro}>
            <GameIcon name="information" size={18} />
          </button>
          <button className="hud-icon-btn" title="Sổ tay công thức (B/H)" onClick={onToggleRecipeBook}>
            <GameIcon name="book_open" size={18} />
          </button>
          <button className="hud-icon-btn" title="Âm thanh (M)" onClick={onToggleMute}>
            <GameIcon name={muted ? 'audiooff' : 'audioon'} size={18} />
          </button>
          <button className="hud-icon-btn" title="Toàn màn hình (F)" onClick={onToggleFullscreen}>
            <GameIcon name="larger" size={18} />
          </button>
          <button className="hud-icon-btn" title="Tạm dừng (Esc)" onClick={onOpenPause}>
            <GameIcon name="pause" size={18} />
          </button>
        </div>
      </div>

      {!isTutorial && snapshot.phase === 'day' && snapshot.canFinishEarly && (
        <div className="early-finish-banner">
          <GameIcon name="emote_star" size={18} />
          <span>Giỏi lắm! Đã phục vụ hết khách hôm nay!</span>
          <button className="btn-primary" style={{ padding: '5px 12px', fontSize: 12 }} onClick={onFinishEarly}>
            Xong Ca Sớm
          </button>
        </div>
      )}

      {praiseToast && (
        <div key={praiseToast.id} className="praise-toast">
          <GameIcon name="emote_stars" size={18} />
          <span>{praiseToast.text}</span>
        </div>
      )}
    </>
  );
};
