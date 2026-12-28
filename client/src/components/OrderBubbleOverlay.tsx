import React from 'react';
import { GameIcon } from './GameIcon';
import { useGameStore } from '../store/gameStore';

export const OrderBubbleOverlay: React.FC = () => {
  const bubbles = useGameStore((s) => s.bubbles);
  if (bubbles.length === 0) return null;

  return (
    <div className="order-layer">
      {bubbles.map((b) => {
        const pct = Math.round(b.patienceRatio * 100);
        const color =
          b.patienceRatio >= 0.5 ? '#3fa156' : b.patienceRatio >= 0.2 ? '#e59a24' : '#d94a3d';
        return (
          <div
            key={b.id}
            className={`order-bubble ${b.isVip ? 'vip' : ''} ${b.patienceRatio < 0.2 ? 'urgent' : ''}`}
            style={{ left: b.screenX, top: b.screenY }}
          >
            <div className="order-label">
              {b.isVip && <GameIcon name="crown_a" size={13} className="icon-tint-amber" />}
              <span>{b.label}</span>
            </div>
            <div className="patience-track">
              <div className="patience-fill" style={{ width: `${pct}%`, background: color }} />
            </div>
          </div>
        );
      })}
    </div>
  );
};
