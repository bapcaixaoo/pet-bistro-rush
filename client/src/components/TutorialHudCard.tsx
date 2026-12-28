import React from 'react';
import { GameIcon } from './GameIcon';
import { useGameStore } from '../store/gameStore';

interface TutorialHudCardProps {
  onResetStep: () => void;
  onSkipStep: () => void;
  onSkipAll: () => void;
  onReplayTutorial: () => void;
}

export const TutorialHudCard: React.FC<TutorialHudCardProps> = ({
  onResetStep,
  onSkipStep,
  onSkipAll,
  onReplayTutorial,
}) => {
  const snapshot = useGameStore((s) => s.snapshot);
  const tutorialFlash = useGameStore((s) => s.tutorialFlash);
  const tut = snapshot?.tutorial;

  if (!snapshot || snapshot.mode !== 'tutorial' || !tut) return null;

  if (tut.completed) {
    return (
      <div className="overlay-backdrop" style={{ zIndex: 48 }}>
        <div className="card-panel" style={{ textAlign: 'center', width: 'min(480px, 94vw)' }}>
          <div style={{ marginBottom: 10 }}>
            <GameIcon name="trophy" size={48} className="icon-tint-gold" />
          </div>
          <div className="brand-title" style={{ fontSize: 24 }}>
            Hoàn Thành Bếp Tập Sự!
          </div>
          <div className="brand-sub" style={{ marginBottom: 18 }}>
            Bạn đã nắm vững toàn bộ kỹ năng cơ bản. Sẵn sàng mở quán thật thôi!
          </div>
          <div className="row-controls" style={{ marginBottom: 0 }}>
            <button className="btn-primary" onClick={onSkipAll}>
              <GameIcon name="fastforward" size={18} />
              Vào Ngày 1 Ngay!
            </button>
            <button className="btn-secondary" onClick={onReplayTutorial}>
              <GameIcon name="return" size={16} className="icon-tint-sky" />
              Chơi Lại Hướng Dẫn
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!tut.active) return null;

  const pct = Math.max(4, Math.min(100, ((tut.stepIndex + 1) / Math.max(1, tut.totalSteps)) * 100));

  return (
    <div className={`tutorial-hud-card ${tutorialFlash ? 'step-flash' : ''}`}>
      <div className="tutorial-hud-main">
        <div className="tutorial-hud-icon">
          <GameIcon name={tut.iconKey} size={22} className="icon-tint-sky" />
        </div>
        <div className="tutorial-hud-text">
          <div className="tutorial-hud-title-row">
            <span className="tutorial-hud-title">
              Bước {tut.stepIndex + 1}/{tut.totalSteps}: {tut.title}
            </span>
            {tut.subProgress && (
              <span className="tutorial-sub-badge">
                {tut.subProgress.current}/{tut.subProgress.target}
              </span>
            )}
            <div className="tutorial-key-hints">
              {tut.keyHints.map((k) => (
                <span key={k} className="key-cap">
                  {k}
                </span>
              ))}
            </div>
          </div>
          <div className="tutorial-hud-desc">{tut.instruction}</div>
          <div className="tutorial-progress-track">
            <div className="tutorial-progress-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      <div className="tutorial-hud-actions">
        <button className="btn-secondary tut-btn" onClick={onResetStep} title="Đặt lại bước hiện tại">
          <GameIcon name="return" size={13} className="icon-tint-sky" />
          <span>Làm lại bước</span>
        </button>
        <button className="btn-secondary tut-btn" onClick={onSkipStep} title="Chuyển sang bước kế tiếp">
          <GameIcon name="direction_e" size={13} className="icon-tint-mint" />
          <span>Bỏ qua bước</span>
        </button>
        <button className="btn-secondary tut-btn" onClick={onSkipAll} title="Thoát hướng dẫn (Esc)">
          <GameIcon name="fastforward" size={13} className="icon-tint-light" />
          <span>Bỏ qua (Skip)</span>
        </button>
      </div>
    </div>
  );
};
