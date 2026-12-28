import React from 'react';
import { GameIcon } from './GameIcon';
import { useGameStore } from '../store/gameStore';

interface TopHudProps {
  onToggleRecipeBook: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onOpenPause: () => void;
}

export const TopHud: React.FC<TopHudProps> = ({
  onToggleRecipeBook,
  onToggleMute,
  onToggleFullscreen,
  onOpenPause,
}) => {
  const snapshot = useGameStore((s) => s.snapshot);
  const muted = useGameStore((s) => s.muted);
  if (!snapshot) return null;

  const s0 = snapshot.sides[0];
  const s1 = snapshot.sides[1];
  const secs = Math.ceil(snapshot.dayTimeRemaining);
  const mm = Math.floor(secs / 60);
  const ss = String(secs % 60).padStart(2, '0');

  return (
    <div className="top-hud">
      <div className="hud-group">
        <div className="hud-pill">
          <GameIcon name="award" size={18} className="icon-tint-amber" />
          <span>
            {snapshot.endless ? `Ngày ${snapshot.day} (Endless)` : `Ngày ${snapshot.day}/15`}
          </span>
        </div>

        <div className={`hud-pill ${s0.hearts <= 1 ? 'alert' : ''}`}>
          <GameIcon name="emote_heart" size={18} />
          <span>
            {snapshot.mode === 'versus' && s1
              ? `P1 ${s0.hearts} | P2 ${s1.hearts}`
              : `${s0.hearts}/${s0.maxHearts}`}
          </span>
        </div>

        <div className="hud-pill">
          <GameIcon name="coin" size={18} className="icon-tint-amber" />
          <span>{s0.coins} xu</span>
        </div>

        {s0.combo >= 2 && (
          <div className="hud-pill combo-hot">
            <GameIcon name="fire" size={18} className="icon-tint-amber" />
            <span>Combo x{s0.combo}</span>
          </div>
        )}
      </div>

      <div className="hud-group">
        {snapshot.phase === 'day' && (
          <div className={`hud-pill ${secs <= 12 ? 'alert' : ''}`}>
            <GameIcon name="hourglass" size={17} className="icon-tint-dark" />
            <span>
              {mm}:{ss}
            </span>
          </div>
        )}

        {snapshot.mode === 'solo' && snapshot.phase === 'day' && (
          <div className="hud-pill">
            <GameIcon name="singleplayer" size={16} className="icon-tint-dark" />
            <span>Bếp #{snapshot.activeSoloChefIndex + 1} (Tab)</span>
          </div>
        )}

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
  );
};
