import React, { useState } from 'react';
import type { Difficulty, GameMode } from '@pet-bistro/shared';
import { GameIcon } from './GameIcon';
import { useGameStore } from '../store/gameStore';

interface LobbyScreenProps {
  onStartLocal: (mode: GameMode, diff: Difficulty) => void;
  onStartTutorial: () => void;
  onStartOnline: (roomId: string, mode: GameMode, diff: Difficulty) => void;
  onOpenIntro: () => void;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  onStartLocal,
  onStartTutorial,
  onStartOnline,
  onOpenIntro,
}) => {
  const selectedMode = useGameStore((s) => s.selectedMode);
  const selectedDifficulty = useGameStore((s) => s.selectedDifficulty);
  const noFailMode = useGameStore((s) => s.noFailMode);
  const lightSabotage = useGameStore((s) => s.lightSabotage);
  const tutorialDone = useGameStore((s) => s.tutorialDone);
  const setSelection = useGameStore((s) => s.setSelection);
  const setNoFailMode = useGameStore((s) => s.setNoFailMode);
  const setLightSabotage = useGameStore((s) => s.setLightSabotage);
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
            <div className="mode-card-desc">2 bếp song song</div>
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

        <div className="row-controls" style={{ marginBottom: 10 }}>
          <button
            className={`btn-secondary ${selectedDifficulty === 'easy' ? 'diff-normal-active' : ''}`}
            onClick={() => setSelection(selectedMode, 'easy')}
          >
            <GameIcon name="emote_heart" size={16} />
            Dễ (Cho Bé) — 8 Tim, Không cháy
          </button>
          <button
            className={`btn-secondary ${selectedDifficulty === 'normal' ? 'diff-challenge-active' : ''}`}
            onClick={() => setSelection(selectedMode, 'normal')}
          >
            <GameIcon name="fire" size={16} className="icon-tint-amber" />
            Thường — 3 Tim, Có cháy bếp
          </button>
        </div>

        <div className="lobby-toggle-row">
          <label className="lobby-toggle">
            <input
              type="checkbox"
              checked={noFailMode}
              onChange={(e) => setNoFailMode(e.target.checked)}
            />
            <GameIcon name="shield" size={14} className="icon-tint-mint" />
            <span>Chế độ Thư Giãn (Không Thua)</span>
          </label>

          {selectedMode === 'versus' && selectedDifficulty === 'easy' && (
            <label className="lobby-toggle">
              <input
                type="checkbox"
                checked={lightSabotage}
                onChange={(e) => setLightSabotage(e.target.checked)}
              />
              <GameIcon name="warning" size={14} className="icon-tint-amber" />
              <span>Phá đám nhẹ (Combo 5)</span>
            </label>
          )}
        </div>

        <div className="row-controls">
          <button
            className="btn-primary"
            onClick={() => onStartLocal(selectedMode, selectedDifficulty)}
          >
            <GameIcon name="fastforward" size={18} />
            Chơi Ngay (Local)
          </button>

          <button
            className="btn-tutorial-entry"
            onClick={onStartTutorial}
          >
            <GameIcon name="book_open" size={17} className="icon-tint-sky" />
            <span>Học Chơi (Màn 0)</span>
            {tutorialDone && <span className="tutorial-badge-done">Đã xong</span>}
          </button>

          <button className="btn-secondary" onClick={onOpenIntro}>
            <GameIcon name="information" size={16} className="icon-tint-sky" />
            Mẹo nhanh
          </button>
        </div>

        <div className="row-controls" style={{ marginTop: 6 }}>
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
