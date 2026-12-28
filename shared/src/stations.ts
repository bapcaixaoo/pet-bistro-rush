import type { ApplianceType, StationType } from './types.js';

export interface ShopBlueprint {
  id: string;
  label: string;
  stationType: StationType;
  price: number;
  icon: string;
  effectText: string;
  glb: string;
  appliance?: ApplianceType;
  addsDishes?: number;
  maxCountCoop?: number;
  maxCountVersus?: number;
}

export const SHOP_REROLL_COST = 15;
export const SELL_REFUND_RATIO = 0.7;

export const SHOP_BLUEPRINTS: Record<string, ShopBlueprint> = {
  stove_fast: {
    id: 'stove_fast',
    label: 'Bếp Nhanh',
    stationType: 'stove_fast',
    price: 65,
    icon: 'fire',
    effectText: 'Nấu/chiên/hấp nhanh hơn +30%',
    glb: 'models/platformer/crate_strong.glb',
    appliance: 'pan',
  },
  cutting_pro: {
    id: 'cutting_pro',
    label: 'Thớt Pro',
    stationType: 'cutting_pro',
    price: 55,
    icon: 'wrench',
    effectText: 'Thái nguyên liệu nhanh hơn +45%',
    glb: 'models/food/cutting_board_japanese.glb',
  },
  sink_pressure: {
    id: 'sink_pressure',
    label: 'Bồn Rửa Áp Lực',
    stationType: 'sink_pressure',
    price: 60,
    icon: 'emote_drop',
    effectText: 'Rửa dĩa bẩn chỉ mất 1.1s',
    glb: 'models/platformer/crate_strong.glb',
  },
  dining_table: {
    id: 'dining_table',
    label: 'Bàn Ăn Mới',
    stationType: 'dining_table',
    price: 50,
    icon: 'multiplayer',
    effectText: 'Thêm 1 nhóm khách đồng thời',
    glb: 'models/dungeon/table.glb',
    maxCountCoop: 6,
    maxCountVersus: 4,
  },
  plate_rack: {
    id: 'plate_rack',
    label: 'Kệ Dĩa Sạch',
    stationType: 'plate_rack',
    price: 40,
    icon: 'card_add',
    effectText: 'Tăng Quỹ Dĩa dùng chung +3 bộ',
    glb: 'models/platformer/crate_item.glb',
    addsDishes: 3,
  },
  counter: {
    id: 'counter',
    label: 'Quầy Chuyền Đồ',
    stationType: 'counter',
    price: 25,
    icon: 'larger',
    effectText: 'Bề mặt trung chuyển & ghép món',
    glb: 'models/platformer/crate.glb',
  },
  trash: {
    id: 'trash',
    label: 'Thùng Rác Phụ',
    stationType: 'trash',
    price: 30,
    icon: 'trashcan',
    effectText: 'Hủy đồ hỏng nhanh (giữ vật chứa)',
    glb: 'models/food/barrel.glb',
  },
  water_dispenser: {
    id: 'water_dispenser',
    label: 'Bình Nước Nhanh',
    stationType: 'water_dispenser',
    price: 45,
    icon: 'emote_drop',
    effectText: 'Sẵn ca nước tự nạp 3.0s',
    glb: 'models/platformer/crate_item.glb',
  },
  conveyor: {
    id: 'conveyor',
    label: 'Băng Chuyền',
    stationType: 'conveyor',
    price: 75,
    icon: 'fastforward',
    effectText: 'Đẩy vật phẩm tự động mỗi 1.2s',
    glb: 'models/platformer/conveyor_belt.glb',
  },
};

export const SHOP_BLUEPRINT_LIST: ShopBlueprint[] = Object.values(SHOP_BLUEPRINTS);

export function getSellValue(stationType: StationType): number {
  const bp = SHOP_BLUEPRINT_LIST.find((b) => b.stationType === stationType);
  if (bp) return Math.floor(bp.price * SELL_REFUND_RATIO);
  if (stationType === 'stove_pan' || stationType === 'stove_pot' || stationType === 'stove_steamer') {
    return 35;
  }
  if (stationType === 'cutting_board') return 25;
  if (stationType === 'sink') return 30;
  return 15;
}

export function rollShopOffers(priceMultiplier: number, rng: () => number = Math.random): Array<{
  offerId: string;
  blueprintId: string;
  price: number;
  purchased: boolean;
}> {
  const pool = [...SHOP_BLUEPRINT_LIST];
  const offers: Array<{ offerId: string; blueprintId: string; price: number; purchased: boolean }> = [];
  const count = 4;
  for (let i = 0; i < count && pool.length > 0; i++) {
    const idx = Math.floor(rng() * pool.length);
    const bp = pool.splice(idx, 1)[0];
    offers.push({
      offerId: `offer_${i}_${bp.id}_${Math.floor(rng() * 10000)}`,
      blueprintId: bp.id,
      price: Math.round(bp.price * priceMultiplier),
      purchased: false,
    });
  }
  return offers;
}
