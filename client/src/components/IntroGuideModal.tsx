import React, { useState } from 'react';
import { GameIcon } from './GameIcon';

interface IntroGuideModalProps {
  onClose: (skipped: boolean) => void;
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
    subtitle: 'Ghép nguyên liệu không cần đúng thứ tự — cực kỳ thoải mái',
  },
  {
    id: 'tips',
    title: '3. Mẹo Vui & Nâng Cấp Quán',
    subtitle: 'Phục vụ đúng giờ để giữ Combo, kiếm nhiều xu và mở thực đơn mới',
  },
];

export const IntroGuideModal: React.FC<IntroGuideModalProps> = ({ onClose }) => {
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
                <div className="intro-card-desc">Di chuyển đầu bếp mượt quanh bếp</div>
              </div>
            </div>
            <div className="intro-card">
              <GameIcon name="hand" size={24} className="icon-tint-amber" />
              <div>
                <div className="intro-card-title">
                  <span className="key-cap">E</span> / <span className="key-cap">Space</span>
                </div>
                <div className="intro-card-desc">Nhấn để nhặt/đặt/giao. Giữ để thái/rửa/dập lửa</div>
              </div>
            </div>
            <div className="intro-card">
              <GameIcon name="fastforward" size={24} className="icon-tint-mint" />
              <div>
                <div className="intro-card-title">
                  <span className="key-cap">Shift</span> Lướt nhanh
                </div>
                <div className="intro-card-desc">Tăng tốc giao món hoặc chạy tới chảo kịp giờ</div>
              </div>
            </div>
            <div className="intro-card">
              <GameIcon name="arrow_rotate" size={24} className="icon-tint-sky" />
              <div>
                <div className="intro-card-title">
                  <span className="key-cap">Q</span> Ném đồ
                </div>
                <div className="intro-card-desc">Ném nguyên liệu qua quầy thấp cho đồng đội</div>
              </div>
            </div>
            <div className="intro-card">
              <GameIcon name="singleplayer" size={24} className="icon-tint-mint" />
              <div>
                <div className="intro-card-title">
                  <span className="key-cap">Tab</span> Đổi đầu bếp (Solo)
                </div>
                <div className="intro-card-desc">Đầu bếp còn lại tự phụ thái/rửa tốc độ 90%</div>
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
                <div className="intro-flow-desc">Nhấn E ở Thùng nguyên liệu để lấy đồ tươi</div>
              </div>
              <GameIcon name="direction_e" size={18} className="icon-tint-sky intro-flow-arrow" />
              <div className="intro-flow-step">
                <div className="intro-flow-icon">
                  <GameIcon name="wrench" size={26} className="icon-tint-amber" />
                </div>
                <div className="intro-flow-title">2. Thái & Nấu</div>
                <div className="intro-flow-desc">Giữ E trên Thớt để thái, đặt lên Bếp để tự nấu</div>
              </div>
              <GameIcon name="direction_e" size={18} className="icon-tint-sky intro-flow-arrow" />
              <div className="intro-flow-step">
                <div className="intro-flow-icon">
                  <GameIcon name="checkmark" size={26} className="icon-tint-mint" />
                </div>
                <div className="intro-flow-title">3. Ghép Dĩa</div>
                <div className="intro-flow-desc">Không cần đúng thứ tự! Cầm dĩa bấm thẳng vào thùng bánh mì hoặc ghép 2 món trên quầy</div>
              </div>
              <GameIcon name="direction_e" size={18} className="icon-tint-sky intro-flow-arrow" />
              <div className="intro-flow-step">
                <div className="intro-flow-icon">
                  <GameIcon name="emote_star" size={26} />
                </div>
                <div className="intro-flow-title">4. Giao & Rửa</div>
                <div className="intro-flow-desc">Giao bàn có bóng món tương ứng, sau đó rửa dĩa bẩn ở Bồn</div>
              </div>
            </div>
            <div className="intro-tip-strip">
              <GameIcon name="emote_idea" size={18} />
              <span>Mẹo: Mọi món cháy/hỏng đều bỏ được vào Thùng Rác mà vẫn giữ nguyên dĩa sạch!</span>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="intro-grid">
            <div className="intro-card">
              <GameIcon name="emote_heart" size={26} />
              <div>
                <div className="intro-card-title">Giữ Tim Quán</div>
                <div className="intro-card-desc">Đừng để khách hết kiên nhẫn. Kết thúc ngày không mất khách sẽ hồi +1 Tim!</div>
              </div>
            </div>
            <div className="intro-card">
              <GameIcon name="emote_drop" size={26} />
              <div>
                <div className="intro-card-title">Dập Lửa An Toàn</div>
                <div className="intro-card-desc">Tạt Ca nước từ Bình nước để dập ngay, hoặc giữ E bằng tay không (1.2s)</div>
              </div>
            </div>
            <div className="intro-card">
              <GameIcon name="fire" size={26} className="icon-tint-rose" />
              <div>
                <div className="intro-card-title">Theo Dõi Thanh Tiến Độ</div>
                <div className="intro-card-desc">Chảo sắp cháy sẽ nhấp nháy đỏ. Nhấc ra dĩa ngay để không bùng lửa</div>
              </div>
            </div>
            <div className="intro-card">
              <GameIcon name="shoppingcart" size={26} className="icon-tint-sky" />
              <div>
                <div className="intro-card-title">Ban Đêm Mua Thiết Bị</div>
                <div className="intro-card-desc">Mua Bếp Nhanh, Thớt Pro, Băng Chuyền và chọn thẻ thực đơn mới ở ngày 3/6/9/12</div>
              </div>
            </div>
          </div>
        )}

        <div className="intro-footer">
          <button
            className="btn-secondary intro-skip-btn"
            onClick={() => onClose(true)}
          >
            Bỏ qua (Skip)
          </button>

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
                Bắt đầu ngay!
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
