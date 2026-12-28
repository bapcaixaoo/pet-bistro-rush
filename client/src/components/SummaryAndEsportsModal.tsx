import React, { useEffect } from 'react';
import { GameIcon } from './GameIcon';
import { useGameStore } from '../store/gameStore';

interface SummaryAndEsportsModalProps {
  onProceedSummary: () => void;
  onContinueEndless: () => void;
  onRematch: () => void;
  onBackLobby: () => void;
}

export const SummaryAndEsportsModal: React.FC<SummaryAndEsportsModalProps> = ({
  onProceedSummary,
  onContinueEndless,
  onRematch,
  onBackLobby,
}) => {
  const snapshot = useGameStore((s) => s.snapshot);
  const saveRecordIfBetter = useGameStore((s) => s.saveRecordIfBetter);
  const record = useGameStore((s) => s.record);

  useEffect(() => {
    if (!snapshot) return;
    if (snapshot.phase === 'summary' || snapshot.phase === 'victory' || snapshot.phase === 'gameover') {
      const s0 = snapshot.sides[0];
      if (s0) saveRecordIfBetter(snapshot.day, s0.totalTips, s0.maxCombo);
    }
  }, [snapshot?.phase, snapshot?.day, saveRecordIfBetter]);

  if (!snapshot) return null;
  if (snapshot.phase !== 'summary' && snapshot.phase !== 'victory' && snapshot.phase !== 'gameover') {
    return null;
  }

  const s0 = snapshot.sides[0];
  const p1 = snapshot.chefs[0]?.stats;
  const p2 = snapshot.chefs[1]?.stats;
  const totalServed = Math.max(1, (p1?.dishesServed ?? 0) + (p2?.dishesServed ?? 0));
  const p1Pct = Math.round(((p1?.dishesServed ?? 0) / totalServed) * 100);
  const stars = s0.summary?.starsEarned ?? (snapshot.phase === 'victory' ? 5 : 2);

  return (
    <div className="overlay-backdrop">
      <div className="card-panel">
        <div style={{ textAlign: 'center', marginBottom: 8 }}>
          <GameIcon
            name={snapshot.phase === 'gameover' ? 'emote_heartbroken' : 'trophy'}
            size={44}
            className={snapshot.phase === 'gameover' ? undefined : 'icon-tint-gold'}
          />
          <div className="brand-title" style={{ marginTop: 4 }}>
            {snapshot.phase === 'victory'
              ? 'ĐẠT CHUẨN 5 SAO BISTRO!'
              : snapshot.phase === 'gameover'
              ? snapshot.mode === 'versus'
                ? snapshot.winnerSide === 'tie'
                  ? 'HÒA KỊCH TÍNH!'
                  : `BẾP ${(snapshot.winnerSide ?? 0) + 1} CHIẾN THẮNG!`
                : 'ĐÓNG CỬA QUÁN'
              : `TỔNG KẾT NGÀY ${snapshot.day}`}
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 4, marginTop: 6 }}>
            {[1, 2, 3, 4, 5].map((idx) => (
              <GameIcon
                key={idx}
                name="emote_star"
                size={22}
                className={idx <= stars ? undefined : 'icon-emote-dim'}
              />
            ))}
          </div>
        </div>

        <div className="stat-grid">
          <div className="stat-box">
            <span>Món đã giao</span>
            <strong>{s0.dishesServed}</strong>
          </div>
          <div className="stat-box">
            <span>Tổng Tiền Tip</span>
            <strong>{s0.totalTips} xu</strong>
          </div>
          <div className="stat-box">
            <span>Combo Cao Nhất</span>
            <strong>x{s0.maxCombo}</strong>
          </div>
          <div className="stat-box">
            <span>Cháy / Dập lửa</span>
            <strong>
              {s0.dishesBurnt} / {s0.firesExtinguished}
            </strong>
          </div>
        </div>

        {p1 && p2 && (
          <div style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700 }}>
              <span style={{ color: 'var(--ui-p1)' }}>Đầu bếp 1: {p1.dishesServed} món ({p1Pct}%)</span>
              <span style={{ color: 'var(--ui-p2)' }}>Đầu bếp 2: {p2.dishesServed} món ({100 - p1Pct}%)</span>
            </div>
            <div className="contrib-bar">
              <div style={{ width: `${p1Pct}%`, background: 'var(--ui-p1)' }} />
              <div style={{ width: `${100 - p1Pct}%`, background: 'var(--ui-p2)' }} />
            </div>
          </div>
        )}

        <div style={{ textAlign: 'center', fontSize: 12, color: 'var(--ui-text-muted)', marginBottom: 14 }}>
          Kỷ lục máy: Ngày {record.bestDay} | Tip {record.bestTip} xu | Combo x{record.bestCombo}
        </div>

        <div className="row-controls" style={{ marginBottom: 0 }}>
          {snapshot.phase === 'summary' && (
            <button className="btn-primary" onClick={onProceedSummary}>
              <GameIcon name="fastforward" size={18} />
              Vào Pha Ban Đêm
            </button>
          )}
          {snapshot.phase === 'victory' && (
            <button className="btn-primary" onClick={onContinueEndless}>
              <GameIcon name="crown_a" size={18} />
              Chế Độ Endless (16+)
            </button>
          )}
          <button className="btn-secondary" onClick={onRematch}>
            <GameIcon name="return" size={16} className="icon-tint-sky" />
            Tái Đấu
          </button>
          <button className="btn-secondary" onClick={onBackLobby}>
            <GameIcon name="home" size={16} className="icon-tint-sky" />
            Về Sảnh
          </button>
        </div>
      </div>
    </div>
  );
};
