import React, { useState } from 'react';
import { GameIcon } from './GameIcon';

interface IntroGuideModalProps {
  onClose: (skipped: boolean) => void;
  onStartTutorial?: () => void;
}

const SLIDES = [
  {
    id: 'controls',
    title: '1. Điều Khiển Nhanh & Gọn',
    subtitle: 'Mọi thao tác nằm gọn trên 1 tay, dễ nhớ ngay từ ca đầu',
  },
  {
    id: 'cooking',
    title: '2. 4 Bước Nấu Món Siêu Dễ',
    subtitle: '1 bấm tự thái/rửa ở Dễ (Cho Bé), ghép dĩa 2 chiều siêu tiện',
  },
  {
    id: 'easy_safe',
    title: '3. Chế Độ Dễ (Cho Bé) & An Toàn Bếp',
    subtitle: '8 Tim, không cháy hỏng, không trừ Tim khi hết giờ ca',
  },
  {
    id: 'night',
    title: '4. Ban Đêm Nâng Cấp & Băng Chuyền Tự Động',
    subtitle: 'Mua thiết bị giảm giá 20% và chọn thẻ luật vui ở Ngày 3, 6, 9, 12',
  },
];

export const IntroGuideModal: React.FC<IntroGuideModalProps> = ({ onClose, onStartTutorial }) => {
  const [step, setStep] = useState(0);
  const current = SLIDES[step];
  const isLast = step === SLIDES.length - 1;

  return (
    <div className="overlay-backdrop" style={{ zIndex: 55 }}>
      <div className="card-panel intro-modal" onClick={(e) => e.stopPropagation()}>
        <div className="intro-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <GameIcon name="information" size={24} className="icon-tint-sky" />
            <div>
              <div className="intro-title">Hướng Dẫn Chơi Nhanh</div>
              <div className="intro-sub-badge">
                <GameIcon name="hourglass" size={12} className="icon-tint-mint" />
                <span>Đồng hồ ca chơi được tạm dừng khi xem hướng dẫn</span>
              </div>
            </div>
          </div>
          <button className="btn-secondary intro-skip-btn" onClick={() => onClose(true)}>
            <GameIcon name="fastforward" size={14} className="icon-tint-light" />
            Bỏ qua (Skip)
          </button>
        </div>

        <div className="intro-slide-head">
          <div className="intro-slide-title">{current.title}</div>
          <div className="intro-slide-sub">{current.subtitle}</div>
        </div>

        {step === 0 && (
          <div className="intro-grid">
            <div className="intro-card">
              <GameIcon name="direction_n" size={24} className="icon-tint-sky" />
              <div>
                <div className="intro-card-title">
                  <span className="key-cap">WASD</span> / Mũi tên
                </div>
                <div className="intro-card-desc">Di chuyển mượt quanh bếp (tự trượt bo góc)</div>
              </div>
            </div>
            <div className="intro-card">
              <GameIcon name="hand" size={24} className="icon-tint-amber" />
              <div>
                <div className="intro-card-title">
                  <span className="key-cap">E</span> / <span className="key-cap">Space</span>
                </div>
                <div className="intro-card-desc">Nhặt, đặt, giao món, 1 bấm tự thái và tự rửa ở Dễ</div>
              </div>
            </div>
            <div className="intro-card">
              <GameIcon name="fastforward" size={24} className="icon-tint-mint" />
              <div>
                <div className="intro-card-title">
                  <span className="key-cap">Shift</span> Lướt nhanh
                </div>
                <div className="intro-card-desc">Tăng tốc giao món kịp giờ</div>
              </div>
            </div>
            <div className="intro-card">
              <GameIcon name="arrow_rotate" size={24} className="icon-tint-sky" />
              <div>
                <div className="intro-card-title">
                  <span className="key-cap">Q</span> Ném thông minh (1-3 ô)
                </div>
                <div className="intro-card-desc">Khóa đích tới đồng đội hoặc thớt/quầy trống</div>
              </div>
            </div>
            <div className="intro-card">
              <GameIcon name="singleplayer" size={24} className="icon-tint-mint" />
              <div>
                <div className="intro-card-title">
                  <span className="key-cap">Tab</span> Đổi đầu bếp (Solo)
                </div>
                <div className="intro-card-desc">Đầu bếp còn lại tự phụ thái/rửa khi đứng cạnh</div>
              </div>
            </div>
            <div className="intro-card">
              <GameIcon name="book_open" size={24} className="icon-tint-sky" />
              <div>
                <div className="intro-card-title">
                  <span className="key-cap">B</span> / <span className="key-cap">H</span> Sổ công thức
                </div>
                <div className="intro-card-desc">Xem lại nguyên liệu của 5 thực đơn bất cứ lúc nào</div>
              </div>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="intro-flow-wrap">
            <div className="intro-flow">
              <div className="intro-flow-step">
                <div className="intro-flow-icon">
                  <GameIcon name="card_add" size={26} className="icon-tint-sky" />
                </div>
                <div className="intro-flow-title">1. Lấy đồ</div>
                <div className="intro-flow-desc">Bấm E ở Thùng nguyên liệu để lấy đồ tươi</div>
              </div>
              <GameIcon name="direction_e" size={18} className="icon-tint-sky intro-flow-arrow" />
              <div className="intro-flow-step">
                <div className="intro-flow-icon">
                  <GameIcon name="wrench" size={26} className="icon-tint-amber" />
                </div>
                <div className="intro-flow-title">2. Thái & Nấu</div>
                <div className="intro-flow-desc">Đặt lên Thớt tự thái xong (0.8s), đặt lên Bếp tự nấu</div>
              </div>
              <GameIcon name="direction_e" size={18} className="icon-tint-sky intro-flow-arrow" />
              <div className="intro-flow-step">
                <div className="intro-flow-icon">
                  <GameIcon name="checkmark" size={26} className="icon-tint-mint" />
                </div>
                <div className="intro-flow-title">3. Ghép 2 chiều</div>
                <div className="intro-flow-desc">Cầm dĩa bấm món hoặc cầm món bấm dĩa đều ghép được</div>
              </div>
              <GameIcon name="direction_e" size={18} className="icon-tint-sky intro-flow-arrow" />
              <div className="intro-flow-step">
                <div className="intro-flow-icon">
                  <GameIcon name="emote_star" size={26} />
                </div>
                <div className="intro-flow-title">4. Giao & Rửa</div>
                <div className="intro-flow-desc">Giao bàn khách và thả dĩa bẩn vào Bồn để tự rửa</div>
              </div>
            </div>
            <div className="intro-tip-strip">
              <GameIcon name="emote_idea" size={18} />
              <span>Mẹo: Mọi món hỏng đều bỏ được vào Thùng Rác mà vẫn giữ nguyên dĩa sạch!</span>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="intro-grid">
            <div className="intro-card">
              <GameIcon name="emote_heart" size={26} />
              <div>
                <div className="intro-card-title">8 Tim & Tự Hồi Tim</div>
                <div className="intro-card-desc">Bắt đầu với 8 Tim ở chế độ Dễ, tự hồi +1 Tim mỗi ngày (+2 Tim vào Ngày 3, 6, 9, 12)</div>
              </div>
            </div>
            <div className="intro-card">
              <GameIcon name="shield" size={26} className="icon-tint-mint" />
              <div>
                <div className="intro-card-title">Không Cháy Hỏng</div>
                <div className="intro-card-desc">Ở Dễ (Cho Bé), đồ chín trên chảo không cháy thành tro và không bốc lửa lan</div>
              </div>
            </div>
            <div className="intro-card">
              <GameIcon name="hourglass" size={26} className="icon-tint-sky" />
              <div>
                <div className="intro-card-title">Xong Ca Sớm & Hết Giờ Êm Ái</div>
                <div className="intro-card-desc">Phục vụ hết khách là xong ca sớm. Hết giờ không bị trừ Tim khách đang chờ</div>
              </div>
            </div>
            <div className="intro-card">
              <GameIcon name="coin" size={26} className="icon-tint-gold" />
              <div>
                <div className="intro-card-title">Chế Độ Thư Giãn (Không Thua)</div>
                <div className="intro-card-desc">Bật ở Sảnh để Tim luôn giữ tối thiểu 1, thoải mái vui chơi không áp lực</div>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="intro-grid">
            <div className="intro-card">
              <GameIcon name="shoppingcart" size={26} className="icon-tint-sky" />
              <div>
                <div className="intro-card-title">Shop Ban Đêm Rẻ Hơn 20%</div>
                <div className="intro-card-desc">Ngay sau Ngày 1-2 đã đủ xu mua Thớt Pro, Bếp Nhanh hoặc Băng Chuyền</div>
              </div>
            </div>
            <div className="intro-card">
              <GameIcon name="fastforward" size={26} className="icon-tint-mint" />
              <div>
                <div className="intro-card-title">Băng Chuyền Tự Động</div>
                <div className="intro-card-desc">Xoay hướng bằng [R] để tự động chuyển nguyên liệu giữa thớt, chảo và quầy</div>
              </div>
            </div>
            <div className="intro-card">
              <GameIcon name="card_add" size={26} className="icon-tint-gold" />
              <div>
                <div className="intro-card-title">Thẻ Luật Vui & Hỗ Trợ</div>
                <div className="intro-card-desc">Chế độ Dễ loại bỏ thẻ phạt gắt, thay bằng thưởng tip +40%, máy rửa x2, tặng Tim & Bàn</div>
              </div>
            </div>
            <div className="intro-card">
              <GameIcon name="book_open" size={26} className="icon-tint-sky" />
              <div>
                <div className="intro-card-title">Màn 0: Bếp Tập Sự</div>
                <div className="intro-card-desc">11 bước thực hành ngắn với vòng sáng 3D, bất tử Tim và nút Skip bất cứ lúc nào</div>
              </div>
            </div>
          </div>
        )}

        <div className="intro-footer">
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {onStartTutorial && (
              <button className="btn-tutorial-entry" style={{ padding: '8px 14px', fontSize: 13 }} onClick={onStartTutorial}>
                <GameIcon name="book_open" size={15} className="icon-tint-sky" />
                Vào Màn Hướng Dẫn
              </button>
            )}
          </div>

          <div className="intro-dots">
            {SLIDES.map((s, idx) => (
              <button
                key={s.id}
                className={`intro-dot ${idx === step ? 'active' : ''}`}
                aria-label={`Trang ${idx + 1}`}
                onClick={() => setStep(idx)}
              />
            ))}
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            {step > 0 && (
              <button className="btn-secondary" onClick={() => setStep(step - 1)}>
                Quay lại
              </button>
            )}
            {!isLast ? (
              <button className="btn-primary" style={{ padding: '9px 18px', fontSize: 14 }} onClick={() => setStep(step + 1)}>
                Tiếp theo
                <GameIcon name="direction_e" size={14} />
              </button>
            ) : (
              <button className="btn-primary" style={{ padding: '9px 18px', fontSize: 14 }} onClick={() => onClose(false)}>
                <GameIcon name="checkmark" size={15} />
                Bắt đầu chơi!
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
