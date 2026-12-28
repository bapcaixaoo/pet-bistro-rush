import React from 'react';
import { DISH_LIST, getItemLabel, MENU_LABELS, type MenuId } from '@pet-bistro/shared';
import { GameIcon } from './GameIcon';
import { useGameStore } from '../store/gameStore';

interface RecipeBookModalProps {
  onClose: () => void;
}

export const RecipeBookModal: React.FC<RecipeBookModalProps> = ({ onClose }) => {
  const open = useGameStore((s) => s.recipeBookOpen);
  const snapshot = useGameStore((s) => s.snapshot);
  if (!open) return null;

  const unlocked = snapshot?.unlockedMenus ?? ['burger'];
  const menus: MenuId[] = ['burger', 'sushi', 'fastfood', 'soup', 'dessert'];

  return (
    <div className="overlay-backdrop" onClick={onClose}>
      <div className="card-panel" onClick={(e) => e.stopPropagation()} style={{ width: 'min(780px, 96vw)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 20, fontWeight: 900 }}>
            <GameIcon name="book_open" size={24} className="icon-tint-sky" />
            Sổ Tay Công Thức (5 Thực Đơn)
          </div>
          <button className="btn-secondary" onClick={onClose}>
            <GameIcon name="cross" size={14} className="icon-tint-light" />
            Đóng (B/H)
          </button>
        </div>

        {menus.map((menu) => {
          const isOpen = unlocked.includes(menu);
          const list = DISH_LIST.filter((d) => d.menu === menu);
          return (
            <div key={menu} style={{ marginBottom: 12, opacity: isOpen ? 1 : 0.6 }}>
              <div style={{ fontWeight: 800, fontSize: 14, color: isOpen ? 'var(--ui-focus)' : 'var(--ui-text-muted)' }}>
                {MENU_LABELS[menu]} {isOpen ? '(Đang mở)' : '(Khóa)'}
              </div>
              <div className="recipe-grid">
                {list.map((d) => (
                  <div key={d.id} className="recipe-item">
                    <div style={{ fontWeight: 800 }}>
                      {d.label} <span style={{ color: 'var(--ui-coin)' }}>({d.baseTip} xu)</span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--ui-text-muted)', marginTop: 2 }}>
                      {d.ingredients.map((id) => getItemLabel(id)).join(' + ')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
