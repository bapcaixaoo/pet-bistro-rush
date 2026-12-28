# BẾP THÚ HỖN LOẠN — PET BISTRO RUSH
## Tài Liệu Thiết Kế Game & Kiến Trúc Kỹ Thuật (`design.md`)

> Phiên bản: `1.0.0` (Bước 1 — Design & Architecture Lock)
> Thể loại: Quản lý bếp 3D Co-op / Đối kháng / Tự động hóa theo ngày-đêm (*Overcooked! × PlateUp!*)
> Nền tảng triển khai: Web 3D (Three.js + React + Vite + Node.js/WebSocket) trên **Render Free** (`0.1 CPU / 512 MB RAM / 100 GB Bandwidth / Cold Start`)
> Mục tiêu hiệu năng: **60 FPS ổn định trên laptop yếu (iGPU)**, dung lượng asset sau nén **`<= 6.0 MB`** (mục tiêu `~4.15 MB`, preload `~2.02 MB`)

---

## 1. Tổng Quan Dự Án & Nguyên Tắc Kiến Trúc

**BẾP THÚ HỖN LOẠN — PET BISTRO RUSH** đặt người chơi vào vai đội ngũ đầu bếp thú vị tại một quán bistro nắng ấm đông khách thú cưng. Mỗi ngày là một ca phục vụ căng thẳng kiểu *Overcooked!* (`75–90s`); mỗi đêm là pha sắp xếp mặt bằng, mua sắm thiết bị và lắp băng chuyền tự động kiểu *PlateUp!*. Mục tiêu tối thượng là vượt qua **Ngày 15 (Đạt Chuẩn 5 Sao Bistro)** và mở khóa chế độ **Vô Tận (Endless Ngày 16+)**.

### 1.1. Ràng buộc bất biến về tài nguyên & trải nghiệm
| Nguyên tắc | Quy định bắt buộc |
| --- | --- |
| **100% Asset nội bộ** | Chỉ sử dụng file có thật trong `shared_assets/ASSET_CATALOG.md`. Tuyệt đối không dùng CDN, font ngoài hay asset ngoài. Font UI dùng system stack: `system-ui, "Segoe UI", Roboto, sans-serif`. |
| **Cấm `pixelfx_raw/`** | Chỉ sử dụng sprite-sheet PNG đã render sẵn trong `px_vfx1/` và `px_vfx2/`. |
| **Cấm Emoji Unicode** | 0 emoji trong toàn bộ chuỗi hiển thị UI, HUD, Order Bubble, Sổ tay công thức và tài liệu. Thay 100% bằng component `<GameIcon />` trỏ tới icon 2D từ `kenney_2D_raw/`. |
| **Tách riêng `colormap.png`** | Cả 7 pack 3D Kenney đều có riêng 1 file `Textures/colormap.png` khác nhau. Khi đóng gói phải giữ **từng pack trong 1 thư mục con riêng** (`client/public/assets/models/<pack>/`) và nhúng texture WebP thẳng vào từng `.glb` để tuyệt đối không ghi đè làm sai màu model. |
| **Chống kẹt tuyệt đối** | Quỹ dĩa dùng chung (Anti-Deadlock Dish Pool), Thùng rác luôn giữ lại vật chứa (dĩa/tô/chảo/nồi), 2 cách dập cháy (ca nước + dập khẩn tay không), và BFS Reachability Check bắt buộc trước khi mở ca ngày mới. |

### 1.2. Định hướng thẩm mỹ: Sunlit Cozy Bistro
- Không khí quán bistro sáng ấm, sạch sẽ, dễ đọc trong nháy mắt ngay cả khi 2 gian bếp hiển thị song song (1v1).
- Độ tương phản cao giữa nền sàn gạch gỗ sồi / terracotta ấm (`#C79A6B` / `#B5835A`) với cả khách thú màu trắng (`animal-bunny.glb`, `animal-unicorn.glb`, `animal-yeti.glb`) lẫn dụng cụ/món ăn màu tối (`frying-pan.glb`, `burger.glb`, `cup-coffee.glb`).
- Giao diện tối giản, viền sắc nét kiểu thẻ giấy kraft & bảng phấn bistro, icon 2D sắc nét từ `kenney_2D_raw/`.

---

## 2. Ba Chế Độ Chơi & Vòng Lặp Ngày/Đêm (*Overcooked! × PlateUp!*)

### 2.1. Ba Chế Độ Chơi Chọn Tại Sảnh (`/r/:roomId` & Local)

| Chế độ | Số người & Kết nối | Kích thước lưới | Tim Quán | Đặc trưng luật chơi |
| --- | --- | --- | --- | --- |
| **Co-op 2 Người (Mặc định)** | 2P Online (`/r/:roomId`) hoặc 2P Local cùng máy | `12 × 8` ô | `3` Tim (*Thường*) hoặc `1` Tim (*Thử Thách*, tip `+25%`) | Chung 1 gian bếp, phối hợp sơ chế – nấu – giao – rửa dĩa. Mất 1 Tim khi khách bỏ về hoặc cháy lan vượt ngưỡng; về `0` Tim đóng cửa. |
| **1v1 Đấu Bếp Song Song** | 2P Online (`/r/:roomId`) hoặc 2P Local chia bàn phím | `2 × (10 × 7)` ô (cách nhau hành lang `2` ô, tổng `22 × 7` ô) | `3` Tim mỗi bên | 2 gian bếp đối xứng cùng 1 góc camera. Đạt **Combo 3 món nóng hổi** hoặc giao xong **Khách VIP** sẽ gửi `1` đòn phá đám sang bếp đối thủ. Bên hết Tim trước thua; cùng tick về `0` là Hòa. |
| **Solo 1 Người** | 1P Offline/Local (0 độ trễ server) | `12 × 8` ô | `3` Tim (*Thường*) hoặc `1` Tim (*Thử Thách*, tip `+25%`) | Điều khiển `2` đầu bếp trên cùng máy, bấm **`Tab`** đổi người tức thì (`0ms` delay). Đầu bếp không chọn đứng giữ vị trí và **tự hỗ trợ băm/rửa** ở tốc độ `75%` nếu đang đứng đối diện Thớt có nguyên liệu hoặc Bồn Rửa có dĩa bẩn. Nhịp khách giãn còn `~65%` (`spawnInterval × 1.54`, giảm `1` bàn hoạt động đồng thời). |

#### Cơ chế Đòn Phá Đám (Sabotage) trong 1v1 Đối Kháng
Khi 1 bên đạt chuỗi **Combo `3` món nóng hổi** liên tiếp (bội số của 3: 3, 6, 9...) hoặc giao thành công **Khách VIP**, hệ thống bắn thông báo cảnh báo kèm VFX `alert-exclaim` + `fire_nova` và gửi tức thì 1 trong 3 đòn phá đám sang bếp đối thủ (chọn ngẫu nhiên có trọng số, không lặp lại cùng 1 đòn 2 lần liên tiếp):

1. **Chồng Dĩa Bẩn (+2):** Đẩy thêm `2` dĩa bẩn (`plate-broken.glb`) vào chồng chờ rửa của đối thủ (nếu chồng đầy, tự xếp sang ô kệ dĩa gần nhất).
2. **Bếp Quá Nhiệt (+35% / 12s):** Tăng `35%` tốc độ cháy/quá lửa trên toàn bộ chảo, nồi và xửng hấp của đối thủ trong `12s` (hiển thị viền cam đỏ và `alarm-beacon` phía trên trạm).
3. **Khách VIP Hét Lớn:** Đẩy thêm `1` Khách VIP (`animal-panda`, `animal-dragon`, `animal-unicorn`, `animal-yeti`) chiếm 1 bàn trống (hoặc xếp đầu hàng chờ) với thanh kiên nhẫn ngắn hơn `20%` so với VIP thường.

---

### 2.2. Vòng Lặp Ngày/Đêm Tổng Thể

```mermaid
flowchart LR
  Lobby["Sảnh (/r/:roomId hoặc Local)\nChọn Chế Độ & Đầu Bếp"] --> Day["Pha Ban Ngày (75-90s)\nTick Server 15 Hz"]
  Day --> CheckLose{"Tim Quán <= 0?"}
  CheckLose -- "Có" --> Over["Đóng Cửa Quán\nThống Kê & Chơi Lại"]
  CheckLose -- "Không" --> CheckDay15{"Hoàn thành Ngày 15?"}
  CheckDay15 -- "Có (chưa Endless)" --> Win["Vinh Danh 5 Sao Bistro\nChơi Mới / Endless 16+"]
  CheckDay15 -- "Không / Tiếp tục Endless" --> Summary["Bảng Tổng Kết Ca\nTip, Combo, Tim"]
  Summary --> CardCheck{"Ngày 3, 6, 9, 12?"}
  CardCheck -- "Có" --> Roguelike["Chọn 1 trong 2 Thẻ Luật\n(Mở Menu / VIP / Hazard)"]
  CardCheck -- "Không" --> Night["Pha Ban Đêm (0 Hz)\nMua Thiết Bị, Sắp Bếp, Xoay (R)"]
  Roguelike --> Night
  Night --> BFS{"BFS Reachability Check\nHợp lệ?"}
  BFS -- "Không (bít đường)" --> Block["Highlight Đỏ Ô Vi Phạm\nChặn Mở Ca"]
  Block --> Night
  BFS -- "Hợp lệ" --> Day
```

---

### 2.3. Pha Ban Ngày — Ca Phục Vụ Hỗn Loạn (`75–90s` / Ngày)

- **Thời lượng ca theo ngày:**
  - Ngày `1–3`: `75s`
  - Ngày `4–8`: `80s`
  - Ngày `9–12`: `85s`
  - Ngày `13–15+`: `90s`
  - Khách mới ngừng vào khi còn `10s` cuối ca. Ca kết thúc khi đồng hồ về `0s` và toàn bộ khách trong quán đã ăn xong hoặc bỏ về (có timeout an toàn `+25s` sau hết giờ để tránh treo ca).

- **Vòng đời khách thú cưng:**
  1. Khách bước từ **Cửa Chính** -> tự chọn bàn trống có ghế ngồi.
  2. Ngồi xuống -> hiện **Bong Bóng Order** (icon/hình món + nhãn ngắn tiếng Việt, 0 emoji) và **Thanh Kiên Nhẫn**:
     - `100% -> 50%`: Xanh lá tươi (ổn định).
     - `50% -> 20%`: Vàng hổ phách + VFX `sweat-drop`.
     - `< 20%`: Đỏ nhấp nháy + rung nhẹ bàn ăn + VFX `anger-vein` + SFX cảnh báo nhẹ.
     - `0%`: Khách đứng dậy bỏ về (`emote_faceSad`, SFX `impactGlass_heavy_000.ogg`) -> mất **`1` Tim Quán**, reset Combo về `0`.
  3. Khi nhận đúng món: VFX `happy-sparkles` / `heart-pop` + SFX `impactBell_heavy_000.ogg` + `handleCoins.ogg`. Khách ăn trong `5.0s`, trả lại **Dĩa Bẩn (`plate-broken.glb`)** (trừ `pizza-box.glb` không để lại dĩa bẩn).

- **Chu trình chế biến & hệ số Combo:**
  `Thùng Nguyên Liệu (crate.glb)` -> `Thái (cutting-board.glb)` -> `Nấu/Chiên/Hấp (frying-pan / pot-stew / steamer)` -> `Ghép Dĩa/Tô (plate / bowl)` -> `Giao Bàn (table.glb)` -> `Thu Tip + Combo` -> `Dọn Dĩa Bẩn (plate-broken.glb)` -> `Bồn Rửa (2.2s)` -> `Kệ Dĩa Sạch`.
  - **Hệ số Combo** (giữ chuỗi liên tục khi không để khách bỏ về và không để bếp cháy lan mất tim):
    - Chuỗi `0–1`: `x1.0`
    - Chuỗi `2–3`: `x1.5`
    - Chuỗi `4–5`: `x2.0`
    - Chuỗi `6+`: `x3.0` (kèm VFX `coin-pickup` và Voiceover `combo.ogg`).
  - **Tiền Tip nhanh:** Nếu giao khi thanh kiên nhẫn khách còn `>= 60%`, thưởng thêm `+20%` Tip Tươi Mới.

- **Quá lửa, Cháy Lan & 2 Cách Dập Cháy (Không bịa model bình chữa cháy ngoài):**
  Khi món chín nằm quá thời gian an toàn trên Bếp (`burnGraceSec` tuỳ món, `6.0–10.0s`):
  - `0% -> 60%` quá giờ: Món vẫn giao được nhưng bốc khói cảnh báo + VFX `alarm-beacon`.
  - `100%` quá giờ: Món chuyển trạng thái **Cháy Khét (Burnt)** + VFX `craft-fail-puff` + Bếp bùng lửa (**`ground-flames`**).
  - Sau **`6.0s`** không dập: Lửa cháy lan sang `1` ô trạm kề cạnh (4 hướng N/E/S/W).
  - Nếu tổng số ô cháy cùng lúc **`>= 3`** hoặc 1 đám cháy tồn tại **`>= 15.0s`**: Bùng cháy lớn làm mất **`1` Tim Quán**, sau đó hệ thống phun nước khẩn cấp tự dập tắt toàn bộ để ván chơi tiếp tục.
  - **Hai cách dập cháy hợp lệ 100% asset nội bộ:**
    1. *Tạt nước bằng Ca/Ly (`mug.glb` / `cup.glb`):* Múc nước tại Bồn Rửa hoặc Bình Nước Nhanh -> đứng cạnh ô cháy bấm `E`/`Space` -> dập tắt tức thì (`0.4s`) kèm VFX `watering-splash` + `quench-steam` và SFX `zd_atk_chef_splash`.
    2. *Tạt nước khẩn tay không (chống kẹt):* Đứng cạnh ô cháy giữ `Space`/`E` liên tục `1.8s` (cooldown `4.0s`) để dập lửa khẩn cấp, kích cùng VFX `watering-splash` + `quench-steam`.

- **Cơ chế vui tay & Chống kẹt dĩa tuyệt đối:**
  - **Lướt (`Shift`):** Tăng tốc `2.3×` trong `0.22s`, cooldown `1.6s`, VFX `dash-dust`, SFX `move.wav`.
  - **Ném đồ (`Q`):** Ném nguyên liệu thô hoặc đồ đã thái theo đường parabol tầm `3.5` ô, bay xuyên qua vách thấp (`wall-half.glb`) và quầy bàn (không cho ném dĩa sứ hoặc nồi súp nóng để tránh rủi ro khó đọc):
    - Trúng đồng đội tay không (bán kính `0.85` ô): **Bắt dính ngay trên tay**.
    - Trúng Thớt trống: **Tự đặt lên Thớt** sẵn sàng thái.
    - Trúng Quầy chuyền hoặc Băng chuyền trống: đặt gọn lên bề mặt.
    - Rơi xuống sàn: nảy nhẹ và giữ nguyên trên sàn để nhặt lại (không bao giờ biến mất).
  - **Thùng Rác (`barrel.glb`):** Hủy nguyên liệu sai, món cháy khét hoặc đổ sạch đồ trên dĩa/chảo/nồi. **Quy tắc bất biến:** Thùng rác **chỉ xóa phần thức ăn**, luôn **giữ lại** `plate.glb` / `bowl.glb` / `frying-pan.glb` / `pot-stew.glb` / `steamer.glb` trên tay đầu bếp.
  - **Quỹ Dĩa Dùng Chung (Anti-Deadlock Dish Pool):** Quán khởi đầu với **`6` bộ Dĩa/Tô** dùng chung (mỗi Kệ Dĩa mua thêm `+3` bộ). Khi múc súp từ nồi, hệ thống tự chuyển `1` Dĩa sạch thành `bowl-soup.glb` / `bowl-broth.glb`, và khi khách ăn xong trả về `plate-broken.glb`. Không bao giờ xảy ra tình trạng "thiếu riêng tô trong khi thừa dĩa".

---

### 2.4. Pha Ban Đêm — Sắp Bếp & Tự Động Hóa (*PlateUp!*, Server Ngủ `0 Hz`)

- Sau mỗi ca Ban Ngày, server **dừng hoàn toàn simulation loop (`0 Hz`)**, chỉ tiếp nhận lệnh RPC xác thực đặt/di chuyển/xoay/mua/bán/sẵn sàng.
- Mỗi đêm cửa hàng cung cấp **`3–4` thẻ Blueprint** (có nút *Làm mới cửa hàng* tốn **`15` xu**).
- Hỗ trợ kéo-thả bằng chuột hoặc dùng phím chọn ô lưới:
  - **`R`**: Xoay hướng trạm (`N / E / S / W`).
  - **Bán lại**: Hoàn **`70%`** giá gốc. Không cho phép bán các trạm tối thiểu bắt buộc (`>= 1` Bếp phù hợp công thức, `>= 1` Thớt, `>= 1` Bồn Rửa, `>= 1` Bàn Ăn, `>= 1` Thùng Rác, và đủ Thùng Nguyên Liệu cho các thực đơn đang mở).

#### Danh mục Thiết Bị Cửa Hàng Ban Đêm
| Thiết bị | Giá (xu) | Công dụng | Model GLB đại diện |
| --- | :---: | --- | --- |
| **Bếp Chiên/Nấu Nhanh** | `65` | Nấu/chiên/hấp nhanh hơn **`+30%`** | `crate-strong.glb` + `frying-pan.glb` / `pot-stew.glb` / `steamer.glb` |
| **Thớt Pro** | `55` | Thái nguyên liệu nhanh hơn **`+45%`** | `cutting-board-japanese.glb` + `cooking-knife-chopping.glb` |
| **Bồn Rửa Áp Lực** | `60` | Rửa dĩa bẩn chỉ mất **`1.1s`** (gốc `2.2s`) | `crate-strong.glb` + `lever.glb` + `mug.glb` |
| **Bàn Ăn Mới** | `50` | Thêm `1` nhóm khách (tối đa `6` bàn Co-op / `4` bàn mỗi bên 1v1) | `table.glb` + `chair.glb` |
| **Kệ Dĩa Bẩn/Sạch** | `40` | Tăng Quỹ Dĩa dùng chung thêm **`+3` bộ** | `crate-item.glb` + `plate.glb` |
| **Quầy Chuyền Đồ** | `25` | Bề mặt trung chuyển & ghép món gọn gàng | `table.glb` / `crate.glb` |
| **Thùng Rác Phụ** | `30` | Đặt cạnh bếp nóng để xả đồ hỏng nhanh | `barrel.glb` |
| **Bình Nước Nhanh** | `45` | Sẵn `mug.glb` đầy nước tự nạp sau `3.0s`, không cần chạy về Bồn Rửa | `crate-item.glb` + `mug.glb` |
| **Băng Chuyền Tự Động** | `75` | Đặt hướng `N/E/S/W`, đẩy vật phẩm sang ô kề tiếp mỗi **`1.2s`** (tự nạp vào Thớt/Bếp/Kệ trống phía trước, tự dừng khi ô đích bận; chặn vòng lặp vô hạn) | `conveyor-belt.glb` |

#### Quy Tắc Chống Kẹt Bắt Buộc — BFS Reachability Check
Khi người chơi bấm **Mở Cửa Ngày Mới**, hàm `validateKitchenLayout()` chạy BFS 4 hướng trên lưới:
1. Từ **Ô Cửa Khách** -> phải chạm được ô đi bộ kề cạnh **tất cả** Bàn Ăn (`table.glb`).
2. Từ **Ô Spawn Đầu Bếp** (cả 2 đầu bếp ở Co-op/Solo; từng bên riêng ở 1v1) -> phải chạm được ô đi bộ kề cạnh (hoặc qua `wall-half.glb` tầm `1` ô):
   - Tất cả Thùng Nguyên Liệu bắt buộc của thực đơn đang kích hoạt.
   - Tối thiểu `1` Thớt (`cutting-board`).
   - Tối thiểu `1` Bếp phù hợp cho mỗi công đoạn đang mở (`frying-pan`, `pot-stew`, `steamer`).
   - Tối thiểu `1` Bồn Rửa.
   - Tối thiểu `1` Thùng Rác (`barrel.glb`).
   - Ô giao món kề cạnh **tất cả** Bàn Ăn.
- Nếu bất kỳ đích nào không tới được: Highlight đỏ các ô gây nghẽn, hiển thị icon `warning.png` kèm thông báo cụ thể (ví dụ: *"Bàn ăn số 2 đang bị bít lối đi của khách"*) và **chặn mở ca**.

#### Thẻ Luật Roguelike (Mỗi 3 Ngày: Ngày 3, 6, 9, 12)
Mỗi mốc mở **2 thẻ ngẫu nhiên** (người chơi chọn 1):
| Tên thẻ | Tác động chính | Thưởng / Rủi ro đi kèm |
| --- | --- | --- |
| **Thực Đơn 2: Sushi & Maki** | Mở khóa 4 món Nhật + cấp miễn phí thùng Cá/Gạo/Trứng/Bơ | Tip `+20%`, thêm công đoạn hấp cơm |
| **Thực Đơn 3: Fastfood & Pizza** | Mở khóa 4 món Fastfood + Pizza Hộp | `pizza-box.glb` không tốn dĩa rửa, tip `+25%` |
| **Thực Đơn 4: Súp Nóng** | Mở khóa 2 món Súp + cấp miễn phí 1 Nồi `pot-stew.glb` | 1 nồi múc được `2` tô, yêu cầu nhiều bước thái |
| **Thực Đơn 5: Tráng Miệng & Cà Phê** | Mở khóa 5 món Tráng miệng/Cà phê | Combo cộng thêm `+15%` tip, Kem có hạn tan chảy `15s` |
| **Khách VIP Hoàng Gia** | Thêm `animal-panda`, `animal-dragon`, `animal-unicorn`, `animal-yeti` | Trả tip **`2.0×`**, kiên nhẫn chỉ còn `72%` |
| **Giờ Cao Điểm** | Đợt khách dày đặc `+35%` trong `25s` giữa ca | Mọi món giao trong giờ cao điểm **`+40%` tip** |
| **Sàn Băng Trơn** | Bật VFX `ice-slick-shimmer`, giảm ma sát (trượt quán tính `0.35s`) | Tốc độ chạy tối đa `+15%`, thưởng `+30` xu cuối ngày |
| **Chảo Siêu Nhiệt** | Nấu nhanh hơn **`+35%`** | Thời gian an toàn trước khi cháy giảm **`-30%`** |
| **Băng Chuyền Siêu Tốc** | Tốc độ băng chuyền tăng gấp đôi (`0.6s/ô`) | Tặng ngay `1` `conveyor-belt.glb` miễn phí |
| **Bếp Trường Thọ** | Hồi ngay `+1` Tim Quán (không vượt tối đa) | Giá thiết bị Cửa Hàng Ban Đêm tăng `+15%` |

#### Cột Mốc Chiến Thắng & Endless
- Hoàn thành **Ngày 15** -> Màn hình vinh danh **ĐẠT CHUẨN 5 SAO BISTRO** (`trophy.png` + VFX `firework-burst` + SFX `zd_victory_fanfare`) với 2 lựa chọn:
  - **Chơi Ván Mới** (reset về Ngày 1).
  - **Chế Độ Vô Tận — Endless (Ngày 16+)** (lưu kỷ lục ngày cao nhất & điểm tip trong `localStorage`, nhịp khách và tỷ lệ VIP leo thang tuyến tính mỗi ngày).

---

## 3. Đồ Thị Công Thức (Recipe DAG) — Đầy Đủ 5 Thực Đơn (18 Món)

> Quy ước an toàn: Mọi nguyên liệu thô, trung gian, thành phẩm hay trạng thái `burnt` / `melted` đều có cạnh thoát về **`barrel.glb` (Thùng Rác)** mà không hủy vật chứa (`plate.glb`, `bowl.glb`, `frying-pan.glb`, `pot-stew.glb`, `steamer.glb`).

```mermaid
flowchart LR
  subgraph M1["Thực đơn 1: Burger"]
    B1["bread.glb"] --> BRG["burger.glb / burger-cheese.glb\nburger-cheese-double.glb"]
    MRAW["meat-raw.glb"] -->|Thái 2.0s| MPAT["meat-patty.glb"] -->|Chiên 4.5s| MCOK["meat-cooked.glb"] --> BRG
    TOM["tomato.glb"] -->|Thái 1.5s| TOMS["tomato-slice.glb"] --> BRG
    CHE["cheese.glb"] -->|Thái 1.5s| CHES["cheese-cut.glb"] --> BRG
  end
  subgraph M2["Thực đơn 2: Sushi & Maki"]
    BAG["bag.glb (gạo)"] -->|Hấp 3.5s| RB["rice-ball.glb"] --> SUS["sushi-salmon / sushi-egg\nmaki-salmon / maki-vegetable"]
    FSH["fish.glb"] -->|Thái 2.0s| SUS
    EGG["egg.glb"] -->|Chiên 3.0s| EGGC["egg-cooked.glb"] --> SUS
    AVO["avocado.glb"] -->|Thái 1.5s| AVOH["advocado-half.glb"] --> SUS
  end
  subgraph TR["Đường hủy an toàn"]
    BRG -.->|Sai/Cháy| BIN["barrel.glb\n(giữ dĩa/chảo/nồi)"]
    SUS -.->|Sai/Cháy| BIN
  end
```

### 3.1. Thực Đơn 1 — Burger (Mặc định Ngày 1 | 3 món | 11 GLB)
| Món thành phẩm | GLB thành phẩm | Nguyên liệu đầu vào (GLB) | Thái (s) | Nấu / Hấp (s) | Quá lửa -> Cháy (s) | Dụng cụ ghép | Tip gốc |
| --- | --- | --- | --- | --- | --- | --- | :---: |
| **Burger Cơ Bản** | `burger.glb` | `bread.glb` + `meat-raw.glb` + `tomato.glb` | `meat-raw`->`meat-patty` (`2.0s`), `tomato`->`tomato-slice` (`1.5s`) | `frying-pan`: `meat-patty`->`meat-cooked` (`4.5s`) | `+7.0s` | `plate.glb` | `22` |
| **Burger Phô Mai** | `burger-cheese.glb` | *Burger Cơ Bản* + `cheese.glb` | thêm `cheese`->`cheese-cut` (`1.5s`) | như trên | `+7.0s` | `plate.glb` | `30` |
| **Burger Phô Mai Đôi** | `burger-cheese-double.glb` | `bread.glb` + `2× meat-raw.glb` + `cheese.glb` + `tomato.glb` | `2× 2.0s` + `1.5s` + `1.5s` | `2× 4.5s` | `+7.0s` | `plate.glb` | `42` |

### 3.2. Thực Đơn 2 — Sushi & Maki Nhật (Mở Ngày 3+ | 4 món | 11 GLB mới, tái dùng `tomato-slice.glb`)
| Món thành phẩm | GLB thành phẩm | Nguyên liệu đầu vào (GLB) | Thái (s) | Nấu / Hấp (s) | Quá lửa -> Cháy (s) | Dụng cụ ghép | Tip gốc |
| --- | --- | --- | --- | --- | --- | --- | :---: |
| **Cơm Nắm Cá Hồi** | `sushi-salmon.glb` | `bag.glb` (gạo) + `fish.glb` | `fish` cắt lát (`2.0s`) | `steamer`: `bag`->`rice-ball` (`3.5s`) | `+10.0s` (khô cơm) | `plate.glb` | `32` |
| **Sushi Trứng** | `sushi-egg.glb` | `bag.glb` + `egg.glb` | không | `steamer`: `rice-ball` (`3.5s`); `frying-pan`: `egg`->`egg-cooked` (`3.0s`) | `+6.5s` | `plate.glb` | `28` |
| **Cuộn Cá Hồi** | `maki-salmon.glb` | `bag.glb` + `fish.glb` + `avocado.glb` | `fish` (`2.0s`), `avocado`->`advocado-half` (`1.5s`) | `steamer`: `rice-ball` (`3.5s`) | `+10.0s` | `plate.glb` | `40` |
| **Cuộn Rau Củ** | `maki-vegetable.glb` | `bag.glb` + `avocado.glb` + `tomato.glb` | `avocado` (`1.5s`), `tomato`->`tomato-slice` (`1.5s`) | `steamer`: `rice-ball` (`3.5s`) | `+10.0s` | `plate.glb` | `34` |

### 3.3. Thực Đơn 3 — Fastfood & Pizza (Mở Ngày 6+ | 4 món | 10 GLB mới, tái dùng `bread`, `tomato-slice`, `cheese-cut`)
| Món thành phẩm | GLB thành phẩm | Nguyên liệu đầu vào (GLB) | Thái (s) | Nấu / Hấp (s) | Quá lửa -> Cháy (s) | Dụng cụ ghép | Tip gốc |
| --- | --- | --- | --- | --- | --- | --- | :---: |
| **Hot-Dog Nóng** | `hot-dog.glb` | `bread.glb` + `sausage.glb` -> ghép `hot-dog-raw.glb` | không | `frying-pan`: `3.5s` | `+6.5s` | `plate.glb` | `28` |
| **Khoai Tây Chiên** | `fries.glb` | `bag-flat.glb` (khoai cắt sẵn) + `fries-empty.glb` | không | `frying-pan`: `3.5s` | `+6.5s` | `plate.glb` | `24` |
| **Pizza Hộp** | `pizza-box.glb` | `loaf-round.glb` (đế bột) + `tomato.glb` + `cheese.glb` | `tomato` (`1.5s`), `cheese` (`1.5s`) | `frying-pan` (nướng): `pizza.glb` (`5.5s`) | `+8.0s` | **Đóng hộp `pizza-box.glb` (không tốn dĩa rửa)** | `46` |
| **Corn-Dog Xù** | `corn-dog.glb` | `sausage.glb` + `loaf-round.glb` | không | `frying-pan`: `3.5s` | `+6.5s` | `plate.glb` | `34` |

### 3.4. Thực Đơn 4 — Súp Nóng (Mở Ngày 6/9+ | 2 món | 8 GLB mới + `bowl.glb`, `pot-stew.glb`)
| Món thành phẩm | GLB thành phẩm | Nguyên liệu đầu vào (GLB) | Thái (s) | Nấu / Hấp (s) | Quá lửa -> Cháy (s) | Dụng cụ ghép | Tip gốc |
| --- | --- | --- | --- | --- | --- | --- | :---: |
| **Súp Nấm** | `bowl-soup.glb` | `2× mushroom.glb` + `onion.glb` | `2× mushroom`->`mushroom-half` (`1.5s`), `onion`->`onion-half` (`1.5s`) | `pot-stew`: `6.0s` (**2 tô/nồi**) | `+9.0s` | `bowl.glb` (lấy từ Quỹ Dĩa) | `38` |
| **Nước Dùng Rau Củ** | `bowl-broth.glb` | `carrot.glb` + `cabbage.glb` + `onion.glb` | `carrot` (`1.8s`), `cabbage` (`1.8s`), `onion`->`onion-half` (`1.5s`) | `pot-stew`: `5.5s` (**2 tô/nồi**) | `+9.0s` | `bowl.glb` (lấy từ Quỹ Dĩa) | `36` |

### 3.5. Thực Đơn 5 — Tráng Miệng & Cà Phê (Mở Ngày 9/12+ | 5 món | 10 GLB mới, tái dùng `egg.glb`, `cup.glb`)
| Món thành phẩm | GLB thành phẩm | Nguyên liệu đầu vào (GLB) | Thái (s) | Nấu / Hấp (s) | Quá lửa / Tan chảy (s) | Dụng cụ ghép | Tip gốc |
| --- | --- | --- | --- | --- | --- | --- | :---: |
| **Pancake Mật Ong** | `pancakes.glb` | `egg.glb` + `carton.glb` + `honey.glb` | không | `frying-pan`: `3.5s` | `+6.0s` | `plate.glb` | `34` |
| **Waffle Dâu** | `waffle.glb` | `egg.glb` + `carton.glb` + `strawberry.glb` | không | `frying-pan`: `4.0s` | `+6.5s` | `plate.glb` | `38` |
| **Cupcake Sô-cô-la Dâu** | `cupcake.glb` | `egg.glb` + `chocolate.glb` + `strawberry.glb` | không | `steamer` (hấp/nướng): `4.5s` | `+7.5s` | `plate.glb` | `42` |
| **Cà Phê Nóng** | `cup-coffee.glb` | `cup.glb` | không | `steamer` (pha): `2.5s` | Không cháy | `cup-coffee.glb` (trả về chồng dĩa bẩn) | `24` |
| **Kem Ốc Quế** | `ice-cream.glb` | `ice-cream-cne.glb` + `carton.glb` + `chocolate.glb` | ghép lạnh (`2.0s`) | không nấu | **Tan chảy sau `15.0s`** nếu chưa giao | giao trực tiếp | `30` |

> **Lưu ý số lượng GLB Thực đơn:** 5 thực đơn sử dụng tổng cộng `11 + 11 + 10 + 8 + 10 = 50` file `.glb` nguyên liệu/thành phẩm (không tính trùng) + `12` file dụng cụ/trạm bếp = **`62` file `.glb`** từ `kenney_food-kit`.

---

## 4. Bảng Ánh Xạ Đầy Đủ Asset Có Thật Từ `shared_assets/ASSET_CATALOG.md`

### 4.1. Mô Hình 3D (7 Pack Kenney — 114 GLB + 7 `Textures/colormap.png` tách riêng)
| Pack gốc trong `shared_assets/` | Thư mục đích đóng gói | Số GLB | File `Textures/colormap.png` riêng | Danh sách file `.glb` đã xác minh |
| --- | --- | :---: | --- | --- |
| `kenney_raw/kenney_food-kit/Models/GLB format/` | `models/food/` | `62` | `.../GLB format/Textures/colormap.png` | **Dụng cụ (12):** `cutting-board.glb`, `cutting-board-japanese.glb`, `cooking-knife-chopping.glb`, `frying-pan.glb`, `pot-stew.glb`, `steamer.glb`, `plate.glb`, `plate-broken.glb`, `barrel.glb`, `mug.glb`, `cup.glb`, `bowl.glb`.<br>**Thực đơn 1 (11):** `bread.glb`, `meat-raw.glb`, `meat-patty.glb`, `meat-cooked.glb`, `cheese.glb`, `cheese-cut.glb`, `tomato.glb`, `tomato-slice.glb`, `burger.glb`, `burger-cheese.glb`, `burger-cheese-double.glb`.<br>**Thực đơn 2 (11):** `bag.glb`, `rice-ball.glb`, `fish.glb`, `egg.glb`, `egg-cooked.glb`, `avocado.glb`, `advocado-half.glb`, `sushi-salmon.glb`, `sushi-egg.glb`, `maki-salmon.glb`, `maki-vegetable.glb`.<br>**Thực đơn 3 (10):** `sausage.glb`, `hot-dog-raw.glb`, `hot-dog.glb`, `bag-flat.glb`, `fries-empty.glb`, `fries.glb`, `loaf-round.glb`, `pizza.glb`, `pizza-box.glb`, `corn-dog.glb`.<br>**Thực đơn 4 (8):** `mushroom.glb`, `mushroom-half.glb`, `onion.glb`, `onion-half.glb`, `carrot.glb`, `cabbage.glb`, `bowl-soup.glb`, `bowl-broth.glb`.<br>**Thực đơn 5 (10):** `carton.glb`, `honey.glb`, `pancakes.glb`, `strawberry.glb`, `waffle.glb`, `chocolate.glb`, `cupcake.glb`, `cup-coffee.glb`, `ice-cream-cne.glb`, `ice-cream.glb`. |
| `kenney_raw/kenney_platformer-kit/Models/GLB format/` | `models/stations/` | `10` | `.../GLB format/Textures/colormap.png` | `conveyor-belt.glb`, `crate.glb`, `crate-item.glb`, `crate-strong.glb`, `button-round.glb`, `lever.glb`, `coin-gold.glb`, `star.glb`, `heart.glb`, `arrow.glb` |
| `kenney_raw/kenney_mini-characters/Models/GLB format/` | `models/chefs/` | `16` | `.../GLB format/Textures/colormap.png` | `character-worker.glb`, `character-female-a.glb`, `character-female-b.glb`, `character-female-c.glb`, `character-female-d.glb`, `character-female-e.glb`, `character-female-f.glb`, `character-male-a.glb`, `character-male-b.glb`, `character-male-c.glb`, `character-male-d.glb`, `character-male-e.glb`, `character-male-f.glb`, `character-male-g.glb`, `character-robot.glb`, `character-alien.glb` |
| `kenney_raw/kenney_cube-pets_3.0/Models/GLB format/` | `models/pets/` | `13` | `.../GLB format/Textures/colormap.png` | **Thường (9):** `animal-cat.glb`, `animal-dog.glb`, `animal-bunny.glb`, `animal-fox.glb`, `animal-penguin.glb`, `animal-axolotl.glb`, `animal-crab.glb`, `animal-hamster.glb`, `animal-mallard.glb`.<br>**VIP (4):** `animal-panda.glb`, `animal-dragon.glb`, `animal-unicorn.glb`, `animal-yeti.glb`. |
| `kenney_raw/kenney_mini-dungeon/Models/GLB format/` | `models/bistro/` | `7` | `.../GLB format/Textures/colormap.png` | `table.glb`, `chair.glb`, `floor.glb`, `floor-detail.glb`, `wall.glb`, `wall-half.glb`, `chest.glb` |
| `kenney_raw/kenney_city-kit-commercial_2.1/Models/GLB format/` | `models/commercial/` | `3` | `.../GLB format/Textures/colormap.png` | `detail-awning-wide.glb`, `detail-parasol-a.glb`, `detail-parasol-b.glb` |
| `kenney_raw/kenney_city-kit-suburban_20/Models/GLB format/` | `models/suburban/` | `3` | `.../GLB format/Textures/colormap.png` | `fence.glb`, `planter.glb`, `tree-small.glb` |
| **Tổng cộng 3D** | **7 thư mục tách biệt** | **`114`** | **7 `colormap.png` riêng biệt** | **0 ghi đè màu, 100% có thật trong catalog** |

### 4.2. VFX Sprite-Sheets (19 Sheets từ `px_vfx1/` & `px_vfx2/` — Tuyệt đối 0 `pixelfx_raw/`)
| Mã hiệu ứng | Đường dẫn gốc trong `shared_assets/` | Mục đích sử dụng | Nạp |
| --- | --- | --- | :---: |
| `chop_chips` | `px_vfx2/effects/crafting/tree-chop-chips/lit/grid/sprite-sheet.png` | Băm rau/thịt trên Thớt | Preload |
| `cook_simmer` | `px_vfx2/effects/crafting/cooking-simmer/lit/grid/sprite-sheet.png` | Xào/nấu/hấp tại chảo & nồi | Preload |
| `quench_steam` | `px_vfx2/effects/crafting/quench-steam/lit/grid/sprite-sheet.png` | Hơi nước bốc lên khi dập lửa / hoàn tất hấp | Preload |
| `craft_complete` | `px_vfx2/effects/crafting/craft-complete/lit/grid/sprite-sheet.png` | Món chín / ghép hoàn tất | Preload |
| `craft_fail` | `px_vfx2/effects/crafting/craft-fail-puff/lit/grid/sprite-sheet.png` | Món cháy khét / tan chảy | Preload |
| `water_splash` | `px_vfx2/effects/crafting/watering-splash/lit/grid/sprite-sheet.png` | Tạt nước dập lửa / rửa dĩa | Preload |
| `ground_flames` | `px_vfx2/effects/fire/ground-flames/lit/grid/sprite-sheet.png` | Đám cháy đang bùng trên bếp | Preload |
| `alarm_beacon` | `px_vfx2/effects/hazards/alarm-beacon/lit/grid/sprite-sheet.png` | Cảnh báo quá lửa / quá nhiệt 1v1 | Preload |
| `emote_anger` | `px_vfx2/effects/emotes/anger-vein/lit/grid/sprite-sheet.png` | Khách sắp hết kiên nhẫn (`< 20%`) | Preload |
| `emote_happy` | `px_vfx2/effects/emotes/happy-sparkles/lit/grid/sprite-sheet.png` | Khách hài lòng khi nhận món | Preload |
| `emote_heart` | `px_vfx2/effects/emotes/heart-pop/lit/grid/sprite-sheet.png` | Khách VIP trả tip cao / Combo lớn | Preload |
| `emote_sweat` | `px_vfx2/effects/emotes/sweat-drop/lit/grid/sprite-sheet.png` | Khách kiên nhẫn vàng (`20–50%`) | Preload |
| `emote_alert` | `px_vfx2/effects/emotes/alert-exclaim/lit/grid/sprite-sheet.png` | Cảnh báo phá đám 1v1 / cháy lan | Preload |
| `dash_dust` | `px_vfx2/effects/smoke/dash-dust/lit/grid/sprite-sheet.png` | Bụi chân khi Lướt (`Shift`) | Preload |
| `coin_pickup` | `px_vfx2/effects/ui/coin-pickup/lit/grid/sprite-sheet.png` | Nhảy tiền tip khi giao món | Lazy |
| `ice_slick` | `px_vfx2/effects/hazards/ice-slick-shimmer/lit/grid/sprite-sheet.png` | Thẻ Luật *Sàn Băng Trơn* | Lazy |
| `firework_burst` | `px_vfx2/effects/explosions/firework-burst/lit/grid/sprite-sheet.png` | Pháo hoa Combo x3 / Lên Ngày 15 | Lazy |
| `fire_nova` | `px_vfx1/sheets/fire/fire_nova.png` | Kích hoạt đòn phá đám 1v1 | Lazy |
| `holy_nova` | `px_vfx1/sheets/holy/holy_nova.png` | Vinh danh 5 Sao Bistro / Thẻ Hồi Tim | Lazy |

### 4.3. UI Icon 2D (54 Icon từ `kenney_2D_raw/` — 0 Emoji Unicode)
| Bộ pack gốc | Số lượng | Danh sách file chính xác |
| --- | :---: | --- |
| `kenney_2D_raw/kenney_emotes-pack/PNG/Vector/Style 2/` | `14` | `emote_heart.png`, `emote_heartBroken.png`, `emote_cash.png`, `emote_star.png`, `emote_stars.png`, `emote_faceHappy.png`, `emote_faceAngry.png`, `emote_faceSad.png`, `emote_alert.png`, `emote_anger.png`, `emote_exclamation.png`, `emote_drop.png`, `emote_idea.png`, `emote_cross.png` |
| `kenney_2D_raw/kenney_board-game-icons/PNG/Double (128px)/` | `17` | `fire.png`, `hourglass.png`, `dollar.png`, `crown_a.png`, `book_open.png`, `arrow_rotate.png`, `hand.png`, `skull.png`, `shield.png`, `card_add.png`, `cards_shuffle.png`, `direction_n.png`, `direction_e.png`, `direction_s.png`, `direction_w.png`, `award.png`, `timer_CW_75.png` |
| `kenney_2D_raw/kenney_game-icons-expansion/Game icons (base)/PNG/White/2x/` | `21` | `audioOn.png`, `audioOff.png`, `musicOn.png`, `musicOff.png`, `singleplayer.png`, `multiplayer.png`, `massiveMultiplayer.png`, `shoppingCart.png`, `trashcan.png`, `wrench.png`, `pause.png`, `home.png`, `return.png`, `larger.png`, `smaller.png`, `checkmark.png`, `cross.png`, `warning.png`, `trophy.png`, `fastForward.png`, `information.png` |
| `kenney_2D_raw/kenney_game-icons-expansion/PNG/White/2x/` | `2` | `coin.png`, `key.png` |

### 4.4. Âm Thanh (25 SFX + 17 Voiceover + 2 BGM = 44 File)
- **SFX Cốt Lõi — 25 File (Preload):**
  - `kenney_raw/kenney_impact-sounds/Audio/`: `impactSoft_medium_000.ogg` (đặt/nhặt đồ), `impactPlate_light_000.ogg` (đặt dĩa), `impactPlate_medium_001.ogg` (dọn dĩa bẩn), `impactBell_heavy_000.ogg` (chuông giao món), `impactGlass_heavy_000.ogg` (khách giận bỏ về / vỡ dĩa).
  - `kenney_raw/kenney_rpg-audio/Audio/`: `chop.ogg`, `knifeSlice.ogg`, `knifeSlice2.ogg` (băm/thái), `metalPot1.ogg`, `metalPot2.ogg` (đặt chảo/nồi), `handleCoins.ogg`, `handleCoins2.ogg` (thu tiền tip), `cloth1.ogg` (ném đồ), `bookOpen.ogg`, `bookFlip1.ogg` (Sổ tay công thức).
  - `kenney_raw/kenney_interface-sounds/Audio/`: `click_002.ogg`, `confirmation_002.ogg`, `error_004.ogg` (chặn BFS / thao tác sai), `glitch_001.ogg` (báo phá đám 1v1).
  - `SFX_raw/`: `zd_atk_chef_splash.wav` (dập lửa & rửa dĩa), `zd_boss_warning.wav` (báo cháy), `move.wav` (lướt Dash), `zd_build_place.wav` (đặt trạm ban đêm), `zd_wave_horn.wav` (mở cửa ngày mới), `zd_victory_fanfare.wav` (chiến thắng Ngày 15).
- **Voiceover — 17 File (Lazy-load):**
  - `kenney_raw/kenney_voiceover-pack/Female/` (13): `ready.ogg`, `set.ogg`, `go.ogg`, `3.ogg`, `2.ogg`, `1.ogg`, `hurry_up.ogg`, `time_over.ogg`, `congratulations.ogg`, `new_highscore.ogg`, `game_over.ogg`, `you_win.ogg`, `you_lose.ogg`.
  - `kenney_raw/kenney_voiceover-pack-fighter/Audio/` (4): `combo.ogg`, `combo_breaker.ogg`, `final_round.ogg`, `it's_a_tie.ogg` (**đổi slug đóng gói -> `its_a_tie.ogg`**).
- **BGM — 2 File (Lazy-load):**
  - `SFX_raw/background_music/bgm_loop_Arcade_Synth-Pop_1.wav` -> `bgm_bistro_day.ogg` (ca thường & pha ban đêm).
  - `SFX_raw/background_music/bgm_loop_Upbeat_Action_Rock_1.wav` -> `bgm_rush_hour.ogg` (giờ cao điểm / 1v1 / Ngày 12–15).

---

## 5. Kế Hoạch Tiền Xử Lý, Nén Asset & Ngân Sách Dung Lượng (`<= 6.0 MB`)

### 5.1. Kiến trúc công cụ build tách biệt
- Đặt `sharp` và `@gltf-transform/cli` trong **`scripts/package.json` riêng** (tuyệt đối **không** đưa vào root `workspaces` của monorepo) để khi Render Free cài đặt & build production không phải tải binary native nặng.
- Chạy thủ công/cục bộ bằng `node scripts/pack-assets.mjs` rồi commit hoặc publish thư mục `client/public/assets/` đã tối ưu.

### 5.2. Quy trình nén `scripts/pack-assets.mjs`
1. **3D GLB (Xử lý bẫy `colormap.png`):**
   - Duyệt độc lập từng pack trong 7 pack Kenney -> xuất vào `client/public/assets/models/<pack>/`.
   - Tính hash SHA-256 của cả 7 file `Textures/colormap.png` gốc và ghi log xác minh 7 mã hash **khác nhau**.
   - Nén bằng `@gltf-transform/cli optimize --compress meshopt --texture-compress webp --texture-size 512` (giữ nhúng texture WebP ngay trong từng `.glb`, hoặc giữ `Textures/colormap.webp` riêng trong từng thư mục `<pack>/` nếu cần tham chiếu ngoài). Không bao giờ copy chung các `.glb` của 2 pack vào cùng 1 thư mục.
2. **2D UI Icons (54 icon):**
   - `sharp` resize về `64×64px` (icon HUD/toolbar) hoặc `96×96px` (Order Bubble / Thẻ Luật / Trophy), xuất `.webp` (`lossless: true` hoặc `quality: 92`).
3. **VFX Sprite-Sheets (19 sheets):**
   - `sharp` chuyển sang `.webp` (`nearLossless: true, quality: 90`).
   - **Tuyệt đối giữ nguyên kích thước chia hết cho lưới `(cols × rows)`** để không lệch frame khi cắt UV.
   - Tự đọc `width/height` thực tế và sinh **`client/public/assets/vfx/vfx-manifest.json`** với cấu trúc `{ path, cols, rows, frameCount, fps, blendMode }`.
4. **Audio (44 file):**
   - Nếu máy có `ffmpeg`: nén mono `24–32 kHz` OGG Vorbis (`-ac 1 -q:a 2` cho SFX/VO, `-ac 1 -b:a 48k` cho BGM).
   - Nếu máy không có `ffmpeg`: fallback copy thẳng `.ogg` gốc Kenney; với 6 file `.wav` từ `SFX_raw/` ghi cảnh báo rõ ràng để thay thế hoặc cài `ffmpeg`.
   - Chuẩn hóa slug tên file ASCII: `it's_a_tie.ogg` -> `its_a_tie.ogg`, bỏ dấu nháy và khoảng trắng.

### 5.3. Bảng Ước Tính Dung Lượng Sau Nén (`~4.15 MB` Tổng)
| Nhóm Asset | Preload (MB) | Lazy-load (MB) | Tổng ước tính (MB) | Ghi chú tách gói |
| --- | :---: | :---: | :---: | --- |
| **3D Models (`models/`)** | `1.12` | `0.88` | **`2.00`** | **Preload:** Dụng cụ (12), Menu 1 (11), Stations (10), 4 Đầu bếp mặc định, 9 Khách thường, Bistro (7), Commercial (3), Suburban (3). **Lazy:** Menu 2–5 (39), 12 Skin đầu bếp, 4 Khách VIP. |
| **VFX Sheets (`vfx/`)** | `0.42` | `0.21` | **`0.63`** | **Preload:** 14 sheet cốt lõi. **Lazy:** `coin_pickup`, `ice_slick`, `firework_burst`, `fire_nova`, `holy_nova`. |
| **UI Icons (`ui/`)** | `0.18` | `0.00` | **`0.18`** | Toàn bộ 54 icon `.webp` `64–96px` gọn nhẹ, preload 1 lần. |
| **Audio (`audio/`)** | `0.30` | `1.04` | **`1.34`** | **Preload:** 25 SFX cốt lõi (`~0.30 MB`). **Lazy:** 17 Voiceover (`~0.34 MB`) + 2 BGM mono `48 kbps` (`~0.70 MB`). |
| **TỔNG CỘNG** | **`2.02 MB`** | **`2.13 MB`** | **`4.15 MB`** | **Đạt xa mục tiêu `<= 6.0 MB` (dư `~1.85 MB` dự phòng)** |

---

## 6. Kiến Trúc Kỹ Thuật Render Free & Đồ Họa 60 FPS Trên Laptop Yếu

### 6.1. Cấu trúc Monorepo
```text
pet-bistro-rush/
├── design.md                  # Tài liệu thiết kế & kiến trúc (Bước 1)
├── shared/                    # TypeScript thuần dùng chung Server / Client Local / Vitest
│   ├── types.ts
│   ├── recipes.ts             # DAG 5 thực đơn (18 món)
│   ├── grid.ts                # Lưới, va chạm AABB/circle, BFS reachability
│   ├── stations.ts            # Định nghĩa trạm, băng chuyền, shop ban đêm
│   ├── modifiers.ts           # 10 thẻ luật roguelike
│   ├── kitchenSim.ts          # Simulation thuần toán học (0 dependency 3D)
│   └── protocol.ts            # Message schema WebSocket & Delta snapshot
├── server/                    # Node.js + Express + ws (chạy trên Render Free)
│   ├── index.ts               # Static client/dist + GET /healthz + WS upgrade
│   ├── RoomManager.ts         # Max 50 phòng, tự thu hồi phòng trống sau 60s
│   └── KitchenRoom.ts         # Day: 15 Hz | Night & Lobby: 0 Hz | Heartbeat 25s
├── client/                    # React + Vite + Zustand + Three.js thuần (1 <canvas>)
│   ├── public/assets/         # Output nén từ scripts/pack-assets.mjs
│   └── src/
│       ├── scene/             # BistroScene.ts, AssetLoader.ts, Vfx3DEngine.ts
│       ├── audio/             # AudioManager.ts
│       ├── input/             # InputController.ts (chống kẹt phím + IME Telex/VNI)
│       ├── store/             # Zustand shallow selectors
│       └── components/        # GameIcon.tsx, OrderBubbleOverlay.tsx, NightShopPanel.tsx, RecipeBookModal.tsx
└── scripts/                   # Package.json riêng (sharp + @gltf-transform/cli)
    ├── package.json
    └── pack-assets.mjs
```

### 6.2. Tối ưu Server Render Free (`0.1 CPU / 512 MB RAM / Cold Start`)
- **Tick thích ứng:**
  - **Pha Ban Ngày:** Fixed timestep **`15 Hz`** (`66.7 ms/tick`), thuần toán học mặt phẳng `y = 0` + va chạm hình tròn/AABB (không dùng engine vật lý 3D).
  - **Pha Ban Đêm & Sảnh:** **`0 Hz`** — hủy `setInterval` hoàn toàn, chỉ phản hồi khi có sự kiện RPC.
- **Mạng & Bộ nhớ:**
  - Gửi delta snapshot nén gọn JSON theo trạng thái thay đổi; heartbeat WS mỗi `25s` phát hiện rớt mạng.
  - Khởi động Node với `NODE_OPTIONS="--max-old-space-size=384"`.
  - Giới hạn tối đa **`50` phòng** đồng thời, tự gọi `cleanupMatch()` và thu hồi phòng trống sau `60s`.
  - Expose `GET /healthz` trả `{ status: "ok", rooms, heapMB }` cho health check.
- **Cold Start UX:** Hiển thị banner trạng thái kết nối mượt khi server đang thức dậy; chế độ **Solo / Local** chạy hoàn toàn phía trình duyệt bằng `shared/kitchenSim.ts` với `0 ms` độ trễ ngay cả khi mất mạng.

### 6.3. Đồ Họa 60 FPS Trên Laptop Yếu (iGPU) & Ánh Sáng Ấm Tươi Sáng
- **Camera tự thích nghi (Auto-Fit):** Camera phối cảnh nghiêng cố định `54°`, `fov = 38°`, tự tính bounding box vừa khít `100%` gian bếp (`12 × 8` ô) hoặc 2 gian bếp song song (`22 × 7` ô ở 1v1) trên `1366×768`, `16:9` và Fullscreen, chừa lề an toàn cho HUD trên/dưới.
- **Ánh sáng Sunlit Cozy Bistro:**
  - `renderer.toneMapping = THREE.ACESFilmicToneMapping`, `renderer.toneMappingExposure = 1.14`.
  - `PMREMGenerator` + `RoomEnvironment` nhẹ (tạo 1 lần duy nhất khi init, dùng lại xuyên suốt).
  - `HemisphereLight` ấm (`#FFF6E5` / `#8D6E63`) + `DirectionalLight` đổ bóng `PCFSoftShadowMap` `1024×1024`.
  - Tắt đổ bóng động cho vật phẩm nhỏ; dùng **blob shadow tròn** dưới chân đầu bếp & khách để tiết kiệm fillrate iGPU.
  - Kẹp vật liệu `metalness <= 0.25`, `roughness >= 0.55`; dùng `InstancedMesh` cho gạch sàn & tường lặp lại.
  - Giới hạn `dpr = Math.min(window.devicePixelRatio, 1.5)`.
- **VFX & Quản lý VRAM:**
  - `Vfx3DEngine` dùng **Object Pool Zero-GC** (tái sử dụng sprite/mesh, không cấp phát mới trong vòng lặp render).
  - `disposeMatch()` giải phóng geometry/material/texture tạm khi đổi chế độ (giữ cache shared model/texture để vào ván sau tức thì).

---

## 7. Bảng Phím Tắt Laptop & Cơ Chế Chống Kẹt Phím

| Phím | Chức năng | Chế độ áp dụng | Ghi chú trải nghiệm |
| --- | --- | --- | --- |
| `WASD` / Phím mũi tên | Di chuyển đầu bếp | Mọi chế độ (2P Local: P1 `WASD`, P2 `Arrows`) | Đọc theo **`event.code`** để không lỗi bộ gõ Telex/VNI tiếng Việt |
| `E` / `Space` | Nhặt / Đặt / Giao món / Giữ để Thái, Rửa hoặc Dập cháy khẩn | Ban Ngày | Ngăn mặc định cuộn trang của `Space` |
| `Q` | Ném nguyên liệu / đồ đã thái theo đường parabol | Ban Ngày | Tầm `3.5` ô, xuyên vách thấp |
| `Shift` | Lướt nhanh (Dash) | Ban Ngày | Tăng tốc `2.3×` / `0.22s`, cooldown `1.6s` |
| `Tab` | Đổi đầu bếp điều khiển tức thì | Solo 1 Người | Chặn `preventDefault()` focus trình duyệt |
| `R` | Xoay hướng trạm (`N/E/S/W`) | Pha Ban Đêm | Áp dụng cho băng chuyền, bàn, bếp, thùng |
| `B` / `H` | Mở / Đóng Sổ tay công thức | Mọi lúc | Không dừng ca ở online; local cho phép xem nhanh |
| `M` | Tắt / Mở âm thanh (SFX + BGM + VO) | Mọi lúc | Lưu vào `localStorage` |
| `F` | Bật / Tắt toàn màn hình (Fullscreen) | Mọi lúc | Tự tính lại bounding box camera |
| `Esc` | Đóng modal / Mở menu tạm dừng | Mọi lúc | Tự reset trạng thái phím |

**Chống kẹt phím trên laptop/Windows:** Tự động xóa toàn bộ tập `pressedKeys` khi xảy ra `window.blur`, `document.visibilitychange` (`hidden`), hoặc khi mở bất kỳ modal nào (`NightShop`, `RecipeBook`, `Pause`).

---

## 8. Kế Hoạch Kiểm Thử Tự Động Headless (`npm test`)

Toàn bộ kiểm thử chạy headless bằng Vitest (`npm test`) không cần trình duyệt:

| File test | Nội dung kiểm chứng bắt buộc | Tiêu chí đạt |
| --- | --- | --- |
| `recipes.test.ts` | Tính toàn vẹn **Recipe DAG** cả 5 thực đơn (18 món) | Không chu trình, đủ nguyên liệu nguồn, mọi món tới được thành phẩm, mọi trạng thái hỏng hủy qua `barrel.glb` không mất vật chứa |
| `grid-bfs.test.ts` | **Grid, BFS Reachability & Conveyor Safety** | Bắt đúng mọi trường hợp bít đường khách/đầu bếp; cho phép giao qua `wall-half.glb`; băng chuyền khép kín 4 ô không lặp vô hạn, không nhân bản/mất đồ |
| `kitchen-sim.test.ts` | **Day/Night Loop, Fire & 1v1 Sabotage** | Mô phỏng đủ chuỗi thái -> nấu -> cháy -> lan lửa -> dập bằng `mug.glb` & dập khẩn tay không; vòng lặp dĩa bẩn -> rửa -> tái dùng; 1v1 Combo 3 & VIP gửi đủ 3 loại phá đám |
| `bot-balance.test.ts` | **AI/Bot Balance Simulation (Ngày 1 -> 15+)** | Bot heuristic chơi qua 15 ngày (Co-op 2P & Solo 1P): vượt Ngày 1–5 mượt, đủ tip mua thiết bị mỗi đêm, có áp lực thực sự ở Ngày 10–15 |
| `assets-compliance.test.ts` | **Asset Integrity, Compression, 0-Emoji & 0-`pixelfx_raw`** | Quét toàn bộ mã UI/shared: `0` emoji Unicode, `0` `pixelfx_raw/`, `0` URL CDN ngoài; đủ file manifest, tổng `client/public/assets/` `<= 6.0 MB`, 7 pack 3D giữ đúng `colormap` tách biệt |
| `room-cleanup.test.ts` | **Memory & Room Lifecycle (20 phòng liên tiếp)** | Tạo -> chạy Ban Ngày -> chuyển Ban Đêm (`0 Hz`, 0 timer sống) -> hủy 20 phòng liên tiếp; xác nhận `rooms.size === 0` và không rò rỉ interval/timeout |
| `perf-benchmark.test.ts` | **Server Tick Performance** | Benchmark `1,000` tick liên tiếp với 2 bếp 1v1 đầy khách + `12` băng chuyền chạy đồng thời; p99 `< 8.0 ms/tick` (mục tiêu `< 2.0 ms/tick`) |
