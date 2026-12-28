import type { Difficulty, MenuId } from './types.js';

export interface ModifierCard {
  id: string;
  title: string;
  icon: string;
  summary: string;
  risk: string;
  unlocksMenu?: MenuId;
  tipBonusPct?: number;
  vipEnabled?: boolean;
  rushHour?: boolean;
  iceSlick?: boolean;
  turboHeat?: boolean;
  turboConveyor?: boolean;
  extraHeart?: boolean;
  extraHearts?: number;
  grantTable?: boolean;
  grantConveyor?: boolean;
  washSpeedMult?: number;
  chopSpeedMult?: number;
  moveSpeedMult?: number;
  shopPriceMult?: number;
  punishing?: boolean;
  friendlyOnly?: boolean;
}

export const ROGUELIKE_CARD_DAYS = [3, 6, 9, 12];

export const MODIFIER_CARDS: Record<string, ModifierCard> = {
  menu_sushi: {
    id: 'menu_sushi',
    title: 'Thực Đơn 2: Sushi & Maki',
    icon: 'book_open',
    summary: 'Mở 4 món Nhật + cấp thùng Cá/Gạo/Trứng/Bơ + Xửng Hấp',
    risk: 'Thêm công đoạn hấp cơm (+20% tip)',
    unlocksMenu: 'sushi',
    tipBonusPct: 20,
  },
  menu_fastfood: {
    id: 'menu_fastfood',
    title: 'Thực Đơn 3: Fastfood & Pizza',
    icon: 'crown_a',
    summary: 'Mở 4 món Fastfood + Pizza Hộp không tốn dĩa rửa',
    risk: 'Thêm nguyên liệu xúc xích/khoai/bột (+25% tip)',
    unlocksMenu: 'fastfood',
    tipBonusPct: 25,
  },
  menu_soup: {
    id: 'menu_soup',
    title: 'Thực Đơn 4: Súp Nóng',
    icon: 'fire',
    summary: 'Mở 2 món Súp + tặng 1 Nồi (1 nồi múc 2 tô)',
    risk: 'Nhiều bước thái nấm/hành/cà rốt',
    unlocksMenu: 'soup',
  },
  menu_dessert: {
    id: 'menu_dessert',
    title: 'Thực Đơn 5: Tráng Miệng & Cà Phê',
    icon: 'emote_star',
    summary: 'Mở 5 món Tráng miệng & Cà phê (+15% tip Combo)',
    risk: 'Kem ốc quế tan chảy sau 15s',
    unlocksMenu: 'dessert',
    tipBonusPct: 15,
  },
  vip_royals: {
    id: 'vip_royals',
    title: 'Khách VIP Hoàng Gia',
    icon: 'crown_a',
    summary: 'Thêm Panda/Rồng/Kỳ Lân/Yeti trả tip x2.0',
    risk: 'Kiên nhẫn khách VIP còn 72%',
    vipEnabled: true,
  },
  rush_hour: {
    id: 'rush_hour',
    title: 'Giờ Cao Điểm',
    icon: 'hourglass',
    summary: 'Mọi món giao giờ cao điểm +40% tip',
    risk: 'Khách dày đặc +35% trong 25s giữa ca',
    rushHour: true,
    punishing: true,
  },
  ice_slick: {
    id: 'ice_slick',
    title: 'Sàn Băng Trơn',
    icon: 'emote_drop',
    summary: 'Tốc độ chạy +15% & thưởng +30 xu cuối ngày',
    risk: 'Giảm ma sát sàn (trượt quán tính 0.35s)',
    iceSlick: true,
    punishing: true,
  },
  turbo_heat: {
    id: 'turbo_heat',
    title: 'Chảo Siêu Nhiệt',
    icon: 'fire',
    summary: 'Nấu/chiên/hấp nhanh hơn +35%',
    risk: 'Thời gian an toàn trước khi cháy giảm -30%',
    turboHeat: true,
    punishing: true,
  },
  turbo_conveyor: {
    id: 'turbo_conveyor',
    title: 'Băng Chuyền Siêu Tốc',
    icon: 'fastforward',
    summary: 'Tốc độ băng chuyền x2 (0.6s/ô) + tặng 1 băng chuyền',
    risk: 'Cần sắp xếp hướng cẩn thận',
    turboConveyor: true,
  },
  heart_blessing: {
    id: 'heart_blessing',
    title: 'Bếp Trường Thọ',
    icon: 'emote_heart',
    summary: 'Hồi ngay +1 Tim Quán',
    risk: 'Giá thiết bị cửa hàng tăng +15%',
    extraHeart: true,
    shopPriceMult: 1.15,
    punishing: true,
  },
  easy_tip_boost: {
    id: 'easy_tip_boost',
    title: 'Khách Hào Phóng',
    icon: 'coin',
    summary: 'Khách trả thêm +40% tiền tip cho mọi món',
    risk: 'Không có hình phạt',
    tipBonusPct: 40,
    friendlyOnly: true,
  },
  easy_fast_wash: {
    id: 'easy_fast_wash',
    title: 'Máy Rửa Chén Siêu Tốc',
    icon: 'emote_drop',
    summary: 'Rửa dĩa bẩn nhanh gấp đôi',
    risk: 'Không có hình phạt',
    washSpeedMult: 2.0,
    friendlyOnly: true,
  },
  easy_fast_chop: {
    id: 'easy_fast_chop',
    title: 'Thớt Thái Siêu Tốc',
    icon: 'wrench',
    summary: 'Thái nguyên liệu nhanh hơn +50%',
    risk: 'Không có hình phạt',
    chopSpeedMult: 1.5,
    friendlyOnly: true,
  },
  easy_fast_chef: {
    id: 'easy_fast_chef',
    title: 'Giày Chạy Siêu Nhanh',
    icon: 'fastforward',
    summary: 'Đầu bếp di chuyển nhanh hơn +20%',
    risk: 'Không có hình phạt',
    moveSpeedMult: 1.2,
    friendlyOnly: true,
  },
  easy_heart_table: {
    id: 'easy_heart_table',
    title: 'Quán Ấm Áp (+2 Tim & +1 Bàn)',
    icon: 'emote_heart',
    summary: 'Hồi ngay +2 Tim Quán & tặng 1 Bàn Ăn mới',
    risk: 'Thêm chỗ đón khách thú cưng',
    extraHearts: 2,
    grantTable: true,
    friendlyOnly: true,
  },
};

export const MODIFIER_CARD_LIST: ModifierCard[] = Object.values(MODIFIER_CARDS);

export function pickTwoRoguelikeCards(
  day: number,
  activeModifiers: string[],
  unlockedMenus: MenuId[],
  rng: () => number = Math.random,
  difficulty: Difficulty = 'normal'
): string[] {
  const pool = MODIFIER_CARD_LIST.filter((c) => {
    if (activeModifiers.includes(c.id)) return false;
    if (c.unlocksMenu && unlockedMenus.includes(c.unlocksMenu)) return false;
    if (difficulty === 'easy' && c.punishing) return false;
    if (difficulty !== 'easy' && c.friendlyOnly) return false;
    return true;
  });
  if (pool.length <= 2) return pool.map((c) => c.id);

  // Bias menu unlocks earlier on Days 3, 6, 9
  const menuPool = pool.filter((c) => c.unlocksMenu && (day === 3 ? c.unlocksMenu === 'sushi' || c.unlocksMenu === 'soup' : true));
  const chosen: string[] = [];
  if (menuPool.length > 0 && (day === 3 || day === 6 || day === 9)) {
    const first = menuPool[Math.floor(rng() * menuPool.length)];
    chosen.push(first.id);
  }
  const rest = pool.filter((c) => !chosen.includes(c.id));
  while (chosen.length < 2 && rest.length > 0) {
    const idx = Math.floor(rng() * rest.length);
    chosen.push(rest.splice(idx, 1)[0].id);
  }
  return chosen;
}
