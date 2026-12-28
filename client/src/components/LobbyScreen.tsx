import React, { useState } from 'react';
import type { Difficulty, GameMode } from '@pet-bistro/shared';
import { GameIcon } from './GameIcon';
import { useGameStore } from '../store/gameStore';

interface LobbyScreenProps {
  onStartLocal: (mode: GameMode, diff: Difficulty) => void;
  onStartOnline: (roomId: string, mode: GameMode, diff: Difficulty) => void;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({ onStartLocal, onStartOnline }) => {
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
            <GameIcon name="multiplayer" size={28} className="icon-tint-dark" />
            <div className="mode-card-title">Co-op 2 Người</div>
            <div className="mode-card-desc">Chung gian bếp 12x8</div>
          </button>

          <button
            className={`mode-card ${selectedMode === 'versus' ? 'active' : ''}`}
            onClick={() => setSelection('versus', selectedDifficulty)}
          >
            <GameIcon name="massivemultiplayer" size={28} className="icon-tint-red" />
            <div className="mode-card-title">1v1 Đối Kháng</div>
            <div className="mode-card-desc">2 bếp song song + Sabotage</div>
          </button>

          <button
            className={`mode-card ${selectedMode === 'solo' ? 'active' : ''}`}
            onClick={() => setSelection('solo', selectedDifficulty)}
          >
            <GameIcon name="singleplayer" size={28} className="icon-tint-green" />
            <div className="mode-card-title">Solo 1 Người</div>
            <div className="mode-card-desc">Đổi 2 đầu bếp bằng Tab</div>
          </button>
        </div>

        <div className="row-controls">
          <button
            className={`btn-secondary ${selectedDifficulty === 'normal' ? 'active' : ''}`}
            style={{
              borderColor: selectedDifficulty === 'normal' ? '#3fa156' : undefined,
              background: selectedDifficulty === 'normal' ? '#edf9ef' : undefined,
            }}
            onClick={() => setSelection(selectedMode, 'normal')}
          >
            <GameIcon name="shield" size={16} className="icon-tint-green" />
            Thường (3 Tim)
          </button>
          <button
            className={`btn-secondary`}
            style={{
              borderColor: selectedDifficulty === 'challenge' ? '#d94a3d' : undefined,
              background: selectedDifficulty === 'challenge' ? '#fff0ed' : undefined,
            }}
            onClick={() => setSelection(selectedMode, 'challenge')}
          >
            <GameIcon name="skull" size={16} className="icon-tint-red" />
            Thử Thách (1 Tim, +25% Tip)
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
            <GameIcon name="home" size={16} className="icon-tint-dark" />
            Vào Phòng Online
          </button>
        </div>

        {record.bestDay > 0 && (
          <div style={{ textAlign: 'center', fontSize: 12, color: '#634832', marginTop: 8 }}>
            <GameIcon name="trophy" size={14} className="icon-tint-amber" /> Kỷ lục: Ngày {record.bestDay} | Tip {record.bestTip} xu | Combo x{record.bestCombo}
          </div>
        )}
      </div>
    </div>
  );
};
