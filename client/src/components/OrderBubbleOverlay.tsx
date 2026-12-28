import React from 'react';
import { GameIcon } from './GameIcon';
import { useGameStore } from '../store/gameStore';

export const OrderBubbleOverlay: React.FC = () => {
  const bubbles = useGameStore((s) => s.bubbles);
  const overlays = useGameStore((s) => s.stationOverlays);
  if (bubbles.length === 0 && overlays.length === 0) return null;

  return (
    <div className="order-layer">
      {overlays.map((ov) => {
        const pct = Math.round(ov.progress * 100);
        const isFire = ov.kind === 'fire';
        const isBurn = ov.kind === 'burn';
        const isDirty = ov.kind === 'dirty';
        const barColor =
          ov.kind === 'chop'
            ? '#2dd4bf'
            : ov.kind === 'cook'
            ? '#fbbf24'
            : ov.kind === 'wash'
            ? '#38bdf8'
            : ov.kind === 'extinguish'
            ? '#38bdf8'
            : '#fb7185';

        return (
          <div
            key={ov.id}
            className={`station-overlay ${isFire ? 'fire' : ''} ${isBurn ? 'burn' : ''} ${isDirty ? 'dirty' : ''}`}
            style={{ left: ov.screenX, top: ov.screenY }}
          >
            <div className="station-overlay-label">
              {isFire && <GameIcon name="fire" size={12} className="icon-tint-light" />}
              {isBurn && <GameIcon name="warning" size={12} className="icon-tint-amber" />}
              {isDirty && <GameIcon name="emote_drop" size={12} />}
              <span>{ov.label}</span>
            </div>
            {!isFire && !isDirty && (
              <div className="station-bar">
                <div className="station-bar-fill" style={{ width: `${pct}%`, background: barColor }} />
              </div>
            )}
          </div>
        );
      })}

      {bubbles.map((b) => {
        const pct = Math.round(b.patienceRatio * 100);
        const color =
          b.patienceRatio >= 0.5 ? '#2dd4bf' : b.patienceRatio >= 0.25 ? '#fbbf24' : '#fb7185';
        const isWarn = b.patienceRatio >= 0.25 && b.patienceRatio < 0.5;
        const isUrgent = b.patienceRatio < 0.25;
        return (
          <div
            key={b.id}
            className={`order-bubble ${b.isVip ? 'vip' : ''} ${isWarn ? 'warn' : ''} ${isUrgent ? 'urgent' : ''}`}
            style={{ left: b.screenX, top: b.screenY }}
          >
            <div className="order-label">
              {b.isVip && <GameIcon name="crown_a" size={13} className="icon-tint-gold" />}
              <span>{b.label}</span>
            </div>
            {b.ingredients.length > 0 && (
              <div className="order-ings">{b.ingredients.join(' + ')}</div>
            )}
            <div className="patience-track">
              <div className="patience-fill" style={{ width: `${pct}%`, background: color }} />
            </div>
          </div>
        );
      })}
    </div>
  );
};
