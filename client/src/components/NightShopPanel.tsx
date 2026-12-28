import React from 'react';
import { SHOP_BLUEPRINTS, SHOP_REROLL_COST } from '@pet-bistro/shared';
import { GameIcon } from './GameIcon';
import { useGameStore } from '../store/gameStore';

interface NightShopPanelProps {
  onReroll: () => void;
  onRotateSelected: () => void;
  onSellSelected: () => void;
  onOpenDay: () => void;
}

export const NightShopPanel: React.FC<NightShopPanelProps> = ({
  onReroll,
  onRotateSelected,
  onSellSelected,
  onOpenDay,
}) => {
  const snapshot = useGameStore((s) => s.snapshot);
  const mySide = useGameStore((s) => s.mySide);
  const selectedOfferId = useGameStore((s) => s.selectedOfferId);
  const setSelectedOffer = useGameStore((s) => s.setSelectedOffer);
  const selectedTile = useGameStore((s) => s.selectedTile);
  const nightRotateDir = useGameStore((s) => s.nightRotateDir);
  const cycleNightDir = useGameStore((s) => s.cycleNightDir);

  if (!snapshot || snapshot.phase !== 'night') return null;
  const sideState = snapshot.sides[mySide] ?? snapshot.sides[0];
  const isTutorial = snapshot.mode === 'tutorial';

  if (isTutorial) {
    return (
      <div className="night-dock tutorial-night-dock">
        <div className="night-row">
          <div className="shop-cards">
            {sideState.shopOffers.map((offer) => {
              const bp = SHOP_BLUEPRINTS[offer.blueprintId];
              if (!bp) return null;
              const isSelected = selectedOfferId === offer.offerId;
              return (
                <button
                  key={offer.offerId}
                  disabled={offer.purchased || sideState.coins < offer.price}
                  className={`shop-card ${isSelected ? 'selected' : ''} ${offer.purchased ? 'bought' : ''}`}
                  onClick={() => setSelectedOffer(isSelected ? null : offer.offerId)}
                >
                  <GameIcon name={bp.icon} size={22} className="icon-tint-sky" />
                  <div style={{ textAlign: 'left' }}>
                    <div style={{ fontSize: 12, fontWeight: 800 }}>{bp.label}</div>
                    <div style={{ fontSize: 11, color: 'var(--ui-coin)', fontWeight: 700 }}>{offer.price} xu</div>
                  </div>
                </button>
              );
            })}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn-secondary" onClick={cycleNightDir} title="Đổi hướng đặt (R)">
              <GameIcon name={`direction_${nightRotateDir.toLowerCase()}`} size={16} className="icon-tint-sky" />
              Xoay [R]: {nightRotateDir}
            </button>
          </div>
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--ui-text-muted)', textAlign: 'center' }}>
          Chọn Băng Chuyền, xoay hướng Đông (E) bằng phím R rồi bấm vào ô sáng màu vàng trên sàn!
        </div>
      </div>
    );
  }

  return (
    <div className="night-dock">
      {snapshot.validationError && !snapshot.validationError.valid && (
        <div className="hud-pill alert" style={{ alignSelf: 'center' }}>
          <GameIcon name="warning" size={16} />
          <span>{snapshot.validationError.reasons[0]}</span>
        </div>
      )}

      <div className="night-row">
        <div className="shop-cards">
          {sideState.shopOffers.map((offer) => {
            const bp = SHOP_BLUEPRINTS[offer.blueprintId];
            if (!bp) return null;
            const isSelected = selectedOfferId === offer.offerId;
            return (
              <button
                key={offer.offerId}
                disabled={offer.purchased || sideState.coins < offer.price}
                className={`shop-card ${isSelected ? 'selected' : ''} ${offer.purchased ? 'bought' : ''}`}
                onClick={() => setSelectedOffer(isSelected ? null : offer.offerId)}
              >
                <GameIcon name={bp.icon} size={22} className="icon-tint-sky" />
                <div style={{ textAlign: 'left' }}>
                  <div style={{ fontSize: 12, fontWeight: 800 }}>{bp.label}</div>
                  <div style={{ fontSize: 11, color: 'var(--ui-coin)', fontWeight: 700 }}>{offer.price} xu</div>
                </div>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button className="btn-secondary" onClick={cycleNightDir} title="Đổi hướng đặt (R)">
            <GameIcon name={`direction_${nightRotateDir.toLowerCase()}`} size={16} className="icon-tint-sky" />
            Hướng {nightRotateDir}
          </button>
          <button className="btn-secondary" onClick={onReroll} disabled={sideState.coins < SHOP_REROLL_COST}>
            <GameIcon name="cards_shuffle" size={16} className="icon-tint-sky" />
            Đổi ({SHOP_REROLL_COST})
          </button>
          {selectedTile && (
            <>
              <button className="btn-secondary" onClick={onRotateSelected}>
                <GameIcon name="arrow_rotate" size={16} className="icon-tint-sky" />
                Xoay
              </button>
              <button className="btn-secondary btn-danger" onClick={onSellSelected}>
                <GameIcon name="trashcan" size={16} className="icon-tint-rose" />
                Bán 70%
              </button>
            </>
          )}
          <button className="btn-primary" onClick={onOpenDay}>
            <GameIcon name="fastforward" size={16} />
            Mở Cửa Ngày {snapshot.day}
          </button>
        </div>
      </div>

      <div style={{ fontSize: 11, color: 'var(--ui-text-muted)', textAlign: 'center' }}>
        {selectedOfferId
          ? 'Bấm vào ô sàn trống trên lưới 3D để đặt thiết bị đã chọn.'
          : 'Chọn thiết bị bên trên hoặc bấm vào trạm có sẵn để xoay/bán. Đảm bảo không bít đường BFS!'}
      </div>
    </div>
  );
};
