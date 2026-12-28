import React, { useState } from 'react';
import type { Difficulty, GameMode } from '@pet-bistro/shared';
import { GameIcon } from './GameIcon';
import { useGameStore } from '../store/gameStore';

interface LobbyScreenProps {
  onStartLocal: (mode: GameMode, diff: Difficulty) => void;
  onStartOnline: (roomId: string, mode: GameMode, diff: Difficulty) => void;
  onOpenIntro: () => void;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({ onStartLocal, onStartOnline, onOpenIntro }) => {
  const selectedMode = useGameStore((s) => s.selectedMode);
  const selectedDifficulty = useGameStore((s) => s.selectedDifficulty);
  const setSelection = useGameStore((s) => s.setSelection);
  const record = useGameStore((s) => s.record);
  const [roomInput, setRoomInput] = useState('BISTRO1');

  return (
    <div className="overlay-backdrop">
      <div className="card-panel">
        <div className="brand-title">BẾP THÚ HỖN LOẠN</div>
        <div className="brand-sub">Pet Bistro Rush — Overcooked x PlateUp 3D</div>

        <div className="mode-grid">
          <button
            className={`mode-card ${selectedMode === 'coop' ? 'active' : ''}`}
            onClick={() => setSelection('coop', selectedDifficulty)}
          >
            <GameIcon name="multiplayer" size={28} className="icon-tint-sky" />
            <div className="mode-card-title">Co-op 2 Người</div>
            <div className="mode-card-desc">Chung gian bếp 12x8</div>
          </button>

          <button
            className={`mode-card ${selectedMode === 'versus' ? 'active' : ''}`}
            onClick={() => setSelection('versus', selectedDifficulty)}
          >
            <GameIcon name="massivemultiplayer" size={28} className="icon-tint-violet" />
            <div className="mode-card-title">1v1 Đối Kháng</div>
            <div className="mode-card-desc">2 bếp song song + Sabotage</div>
          </button>

          <button
            className={`mode-card ${selectedMode === 'solo' ? 'active' : ''}`}
            onClick={() => setSelection('solo', selectedDifficulty)}
          >
            <GameIcon name="singleplayer" size={28} className="icon-tint-mint" />
            <div className="mode-card-title">Solo 1 Người</div>
            <div className="mode-card-desc">Đổi 2 đầu bếp bằng Tab</div>
          </button>
        </div>

        <div className="row-controls">
          <button
            className={`btn-secondary ${selectedDifficulty === 'normal' ? 'diff-normal-active' : ''}`}
            onClick={() => setSelection(selectedMode, 'normal')}
          >
            <GameIcon name="shield" size={16} className="icon-tint-mint" />
            Thường (5 Tim)
          </button>
          <button
            className={`btn-secondary ${selectedDifficulty === 'challenge' ? 'diff-challenge-active' : ''}`}
            onClick={() => setSelection(selectedMode, 'challenge')}
          >
            <GameIcon name="skull" size={16} className="icon-tint-rose" />
            Thử Thách (2 Tim, +25% Tip)
          </button>
        </div>

        <div className="row-controls">
          <button
            className="btn-primary"
            onClick={() => onStartLocal(selectedMode, selectedDifficulty)}
          >
            <GameIcon name="fastforward" size={18} />
            Chơi Ngay (Local)
          </button>
          <button className="btn-secondary" onClick={onOpenIntro}>
            <GameIcon name="information" size={16} className="icon-tint-sky" />
            Hướng dẫn chơi
          </button>
        </div>

        <div className="row-controls" style={{ marginTop: 8 }}>
          <input
            className="bistro-input"
            value={roomInput}
            onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
            placeholder="Mã phòng"
            maxLength={12}
          />
          <button
            className="btn-secondary"
            onClick={() => onStartOnline(roomInput, selectedMode, selectedDifficulty)}
          >
            <GameIcon name="home" size={16} className="icon-tint-sky" />
            Vào Phòng Online
          </button>
        </div>

        {record.bestDay > 0 && (
          <div style={{ textAlign: 'center', fontSize: 12, color: 'var(--ui-text-muted)', marginTop: 8 }}>
            <GameIcon name="trophy" size={14} className="icon-tint-gold" /> Kỷ lục: Ngày {record.bestDay} | Tip {record.bestTip} xu | Combo x{record.bestCombo}
          </div>
        )}
      </div>
    </div>
  );
};
