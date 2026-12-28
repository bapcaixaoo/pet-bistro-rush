import React from 'react';
import { MODIFIER_CARDS } from '@pet-bistro/shared';
import { GameIcon } from './GameIcon';
import { useGameStore } from '../store/gameStore';

interface RoguelikeCardModalProps {
  onPickCard: (cardId: string) => void;
}

export const RoguelikeCardModal: React.FC<RoguelikeCardModalProps> = ({ onPickCard }) => {
  const snapshot = useGameStore((s) => s.snapshot);
  if (!snapshot || snapshot.phase !== 'card_pick') return null;

  return (
    <div className="overlay-backdrop">
      <div className="card-panel">
        <div className="brand-title" style={{ fontSize: 22 }}>
          <GameIcon name="card_add" size={24} className="icon-tint-sky" /> Chọn 1 Thẻ Luật Ngày {snapshot.day}
        </div>
        <div className="roguelike-grid">
          {snapshot.pendingCardChoices.map((cid) => {
            const card = MODIFIER_CARDS[cid];
            if (!card) return null;
            return (
              <button key={cid} className="roguelike-card" onClick={() => onPickCard(cid)}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <GameIcon name={card.icon} size={26} className="icon-tint-sky" />
                  <strong style={{ fontSize: 15 }}>{card.title}</strong>
                </div>
                <div style={{ fontSize: 13, color: 'var(--ui-text)' }}>{card.summary}</div>
                <div style={{ fontSize: 12, color: 'var(--ui-warn)', fontWeight: 700 }}>{card.risk}</div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
