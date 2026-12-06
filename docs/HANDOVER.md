# Avenor: tài liệu bàn giao

Cập nhật: 06/12/2026, theo mã trên `main` tại commit `7b8e23c` (PR #11).
Tài liệu này dành cho phiên Claude Code hoặc người phát triển tiếp nhận dự án.
Mục nào ghi **(chưa xác minh trên VPS)** là suy ra từ `docker-compose`, script và mã nguồn, chưa kiểm tra trực tiếp trên máy chủ.

Không có mật khẩu, token hay khóa API nào trong tài liệu này. Khóa thật chỉ nằm trên VPS (`/opt/avenor/.env`, bảng `biz_setting`) hoặc trong thư mục tệp dự án của chủ sở hữu.

---

## 1. Kiến trúc, công nghệ và vị trí mã nguồn

### Tổng quan

Avenor là ứng dụng quản lý cá nhân, giao diện tiếng Việt (riêng module Accounts, tab Pickleball và phần lớn module Business dùng tiếng Anh). Ứng dụng chạy ở hai chế độ, dùng chung một mã giao diện:

| Chế độ | Build | Lưu dữ liệu | Dùng ở đâu |
|---|---|---|---|
| Bản xem thử (demo) | `SINGLEFILE=1 npm run build` → một file `dist/index.html` | localStorage, hoặc kho `db` + `user` của artifact Claude (`src/core/sync.js`) | Artifact Claude, mở file trực tiếp |
| Bản tự host (VPS) | `VITE_SERVER=1` (Dockerfile tự làm) | SQLite trên VPS qua `/api/data` (`src/core/serverSync.js`) | https://avenor.moclinh.vn và app Android |

Cờ `SERVER` trong `src/core/platform.js` (= `import.meta.env.VITE_SERVER === '1'`) quyết định giao diện dùng nhánh nào: có màn đăng nhập (`src/core/AuthGate.jsx`), đồng bộ máy chủ, và các tính năng cần máy chủ (chép lời, AI, Business thật, thông báo).

### Công nghệ

- Giao diện: React 18.3, Vite 6.4, `@vitejs/plugin-react`, `vite-plugin-singlefile`. Không dùng thư viện biểu đồ (biểu đồ SVG viết tay trong `src/ui/charts.jsx`). Điều hướng bằng hash (`src/core/router.js`), ví dụ `#health?tab=guidelines&v=detail&id=...`, để nút Back của Android hoạt động.
- Máy chủ: Node 22 (≥ 22.13), `node:http` thuần, CSDL `node:sqlite` (`DatabaseSync`). Thư viện ngoài duy nhất: `@anthropic-ai/sdk` (không có thì tự tắt AI).
- Chép lời giọng nói: `whisper.cpp` (`whisper-cli`) biên dịch trong Dockerfile, thêm `ffmpeg`; mô hình tải một lần vào `data/models`.
- Triển khai: Docker Compose, đặt sau Caddy (HTTPS tự động).
- Android: WebView bọc trang web, build không cần Gradle.
- Kiểm thử: `node --test` (thư mục `tests/`).

### Sơ đồ thư mục

```
src/
  main.jsx, App.jsx          khung app: thanh điều hướng, sidebar (≥980px), bottom nav (điện thoại)
  core/
    platform.js              cờ SERVER, hàm api() (luôn gửi header X-Avenor: 1 chống CSRF)
    store.jsx                state theo module, luôn ghi bản sao localStorage; useModule('<id>')
    sync.js / serverSync.js  đồng bộ với kho artifact / với máy chủ VPS (hỏi lại mỗi 20 giây)
    AuthGate.jsx             màn đăng nhập (chỉ bản VPS)
    agenda.js, life.js       gom việc cho "Hôm nay"; lớp tóm tắt và chấm điểm Life Score
    notifications.js, photos.js, format.js, router.js, theme.css
  ui/                        charts.jsx, common.jsx, Icon.jsx, NotificationsSheet.jsx
  modules/
    registry.js              danh sách module và nhóm hiển thị
    <id>/index.js            manifest của module (xem README.md "Hợp đồng của một module")
server/
  index.mjs                  máy chủ HTTP: phiên đăng nhập, /api/data, ảnh, ghi âm, AI, Strava, tệp tĩnh
  ai.mjs                     Claude API (bản tin hằng ngày, Life Command)
  transcribe.mjs             hàng đợi chép lời bằng whisper-cli
  notify.mjs                 webhook đơn tranh trucchi + Web Push (VAPID)
  admin.mjs                  công cụ dòng lệnh: liệt kê tài khoản, đặt mật khẩu
  business/
    index.mjs                API /api/business/*, mã hóa token, lịch đồng bộ nền
    sources.mjs              Google Ads, Meta Ads, GA4, YouTube, TikTok; khóa máy chủ nhập từ web
    sales.mjs                đọc CSDL Sales (chỉ đọc), quy tắc doanh số
    sales-check.mjs          kiểm tra Sales từ dòng lệnh
deploy/
  install.sh                 cài và cập nhật trên VPS
  compose.app-only.yml       compose khi VPS đã có Caddy systemd (trường hợp hiện tại)
  Caddyfile                  dùng cho Caddy trong Docker (khi VPS chưa có Caddy)
  user.sh, set-*.sh, sales-check.sh   script quản trị
docker-compose.yml           app + Caddy trong Docker (cài trên VPS trống)
Dockerfile                   3 bước: build giao diện, build whisper.cpp, image chạy
android/                     app WebView (vn.moclinh.avenor)
public/                      manifest.webmanifest, sw.js (service worker, Web Push), privacy.html
tests/                       kiểm thử module Business
```

### Hợp đồng module

Mỗi module là một thư mục `src/modules/<id>/` có `index.js` xuất `{ id, title, icon, group, Page, initial, agenda?, events? }` và được khai báo trong `src/modules/registry.js`. Dữ liệu của module là một "slice" JSON; trên VPS mỗi slice là một dòng trong bảng `docs`. Chi tiết trong `README.md`.

### Điểm cần biết

- Mọi yêu cầu ghi (không phải GET/HEAD) tới `/api/*` phải có header `X-Avenor: 1`, nếu không máy chủ trả 403 `csrf`. Ngoại lệ duy nhất là webhook `/api/hooks/trucchi` (xác thực bằng HMAC).
- Máy chủ đặt CSP chặt (`server/index.mjs`, `SEC_HEADERS`). Thêm ảnh từ tên miền mới (ví dụ ảnh quảng cáo) phải sửa `img-src`.
- Trong bản demo, ngày "hôm nay" lấy theo đồng hồ máy (`src/core/format.js`, `TODAY`).

---

## 2. Module: đã xong, đang làm, tồn đọng

Thứ tự trong `registry.js`: overview, today, life, business, health, ideas, goals, finance, travel, books, habits, documents, accounts, journal, learning, settings.

| Module (thư mục) | Tên hiển thị | Trạng thái |
|---|---|---|
| `today` | Lịch & Việc cần làm (màn "Hôm nay", `Summary.jsx`) | Xong |
| `overview` | Tổng quan | Xong (chỉ đọc dữ liệu module khác) |
| `life` | Life Score, Bản tin hằng ngày, Life Command | Xong phần mã. AI cần `ANTHROPIC_API_KEY`; theo ghi chép dự án, chưa có lần chạy thật với Claude API được ghi nhận (mới thử bằng mock) |
| `business` | Business: các tab Overview, Sales, Marketing, Channels, cùng màn Connections và Settings (giao diện chủ yếu tiếng Anh, phần phân tích Meta Ads tiếng Việt) | Phần lớn xong, xem bảng dưới |
| `health` | Sức khỏe: chỉ số (cân nặng, vòng eo, huyết áp...), Tập luyện, Pickleball, Nguyên tắc ăn uống | Xong. Strava bị ẩn có chủ đích (`STRAVA_PAUSED = true` trong `Training.jsx`, hiện nút mờ "Sắp có") vì Strava API cần gói trả phí |
| `ideas` | Ý tưởng (ghi âm, chép lời bằng Whisper trên VPS) | Xong. Bản artifact không có máy chủ nên báo chép lời "không khả dụng" |
| `goals`, `finance`, `travel`, `books` | Mục tiêu, Tài chính, Du lịch, Sách | Xong |
| `habits` | Thói quen (tự tích từ dữ liệu Sức khỏe: chạy, đạp xe, bơi, Pickleball) | Xong |
| `documents`, `journal`, `learning` | Giấy tờ & Gia hạn, Ghi tâm trạng, Học tập & Kỹ năng | Xong |
| `accounts` | Accounts (sổ tài khoản, kênh, ngân hàng; khóa bằng PIN 6 số; không lưu mật khẩu, chỉ gợi nhớ) | Xong (PR #1) |
| `settings` | Cài đặt & dữ liệu: trạng thái đồng bộ, xuất/nhập file JSON, giao diện tối | Xong |

### Business

| Nguồn | Trạng thái |
|---|---|
| Sales (CSDL bán hàng nội bộ) | Chạy trên VPS từ 28/11/2026, số liệu khớp API của Sales |
| Google Ads | Đã kết nối 01/12/2026 (quyền Explorer của Cloud project). Tài khoản đã hủy được bỏ qua |
| Meta Ads | Đã kết nối 01/12/2026 bằng token System User, có phân tích và gợi ý (PR #11) |
| GA4, YouTube | Mã đã có, dùng chung OAuth Google. Chưa có ghi nhận kết nối thật |
| TikTok | Mã đã có. **Tồn đọng:** chưa có app TikTok được duyệt các scope cần thiết |

### Tồn đọng và hạn chế đã biết

- PR #12 (trạng thái quảng cáo và ảnh thu nhỏ Meta Ads) đang mở, chưa merge, xem mục 9.
- TikTok: cần tạo app (Login Kit + Display API) và được duyệt scope.
- Strava: chỉ nhập tay; đồng bộ API và nhập file đang ẩn.
- App Android (WebView) chưa nhận Web Push; thông báo đẩy chỉ chạy trên trình duyệt hoặc PWA.
- Đăng nhập Google cho tài khoản Avenor: mã có sẵn nhưng chủ sở hữu không dùng (đăng nhập bằng mật khẩu).
- Kiểm thử tự động chỉ phủ module Business (21 test). Các module khác chưa có test.
- Dữ liệu Sales có một dòng hàng số lượng bất thường (~479.400) do nhập liệu bên Sales; Avenor hiển thị đúng như nguồn.
- Meta: tài khoản "Mộc Linh (F1)" dùng múi giờ America/Los_Angeles nên số theo ngày lệch so với giờ Việt Nam.

---

## 3. Chạy local, build, kiểm tra, triển khai

### Chạy local

```bash
npm install
npm run dev                  # http://localhost:5173, bản demo (localStorage)
npm test                     # node --test tests/*.test.mjs
```

Chạy thử bản VPS trên máy (Node ≥ 22.13):

```bash
VITE_SERVER=1 npx vite build
STATIC_DIR=dist DATA_DIR=./data node server/index.mjs     # http://localhost:3000
```

Tài khoản đầu tiên tự đăng ký được trên màn đăng nhập; sau đó đăng ký bị đóng trừ khi `ALLOW_SIGNUP=1`. Chép lời cần `whisper-cli` và `ffmpeg` trên máy, nếu không có thì chỉ tính năng đó báo lỗi.

### Build

| Lệnh | Kết quả |
|---|---|
| `npm run build` | Bản thường vào `dist/` |
| `SINGLEFILE=1 npm run build` | Một file `dist/index.html` (~800 KB) để đăng lên artifact Claude. Khi đăng artifact, bỏ phần doctype/html/head/body |
| `VITE_SERVER=1 npx vite build` | Giao diện cho VPS (Dockerfile tự chạy) |
| `docker compose build` | Image đầy đủ (gồm biên dịch whisper.cpp, mất vài phút) |

Bản một file mới nhất và artifact demo: `/mnt/project-files/avenor/avenor-app.html` trong thư mục tệp dự án.

### Kiểm tra trước khi merge

1. `npm test` phải đạt (hiện 21/21).
2. `VITE_SERVER=1 npx vite build` và `SINGLEFILE=1 npm run build` không lỗi (cảnh báo kích thước chunk là bình thường).
3. Với thay đổi máy chủ: chạy bản VPS trên máy như trên và thử luồng liên quan.

### Triển khai lên VPS

- VPS: Ubuntu 24.04, 2 CPU, 8 GB RAM, quản lý qua cổng `portal.vpsmmo.vn` (console noVNC, đăng nhập root). Container cloud của Claude không SSH được vào VPS.
- Mã trên VPS: `/opt/avenor` (bản clone của repo công khai `moclinhwork/avenor`).
- Cập nhật:

  ```bash
  cd /opt/avenor; git pull; bash deploy/install.sh
  ```

  `install.sh` tự `git pull --ff-only` rồi build lại và chạy container. Nếu bản pull vừa rồi có thay đổi chính `install.sh`, chạy `bash deploy/install.sh` thêm một lần để dùng bản mới.
- Kiểm tra sau khi cập nhật: `git log --oneline -1` khớp commit trên `main`, `docker ps --filter name=avenor` thấy container `healthy`, mở https://avenor.moclinh.vn.
- Cài lần đầu trên VPS trống: xem `README.md` (lệnh `curl ... install.sh | bash -s <git-url>`).
- Mẹo console noVNC: bàn phím ảo hay mất phím Shift, các ký tự `: _ | " &` bị gõ sai (ví dụ `&&` thành `77`). Nối lệnh bằng `;`, tránh ký tự cần Shift, chờ dấu nhắc hiện ra rồi mới gõ câu trả lời, và không dán được khóa bí mật qua noVNC (nên nhập khóa Business ở giao diện web, xem mục 8).
- Quy ước: chỉ deploy khi chủ sở hữu đồng ý.
- App Android không cần build lại khi cập nhật web.

### Android

- Mã: `android/` (package `vn.moclinh.avenor`, hiện `versionCode 2`, `versionName 1.1`), mở https://avenor.moclinh.vn trong WebView, có quyền micro cho ghi âm.
- Build (Ubuntu, các gói `android-sdk-platform-23`, build-tools, `dalvik-exchange`, `apksigner`, `zipalign`, JDK):

  ```bash
  KEYSTORE=<đường dẫn .jks> KEYPASS=<mật khẩu> bash android/build.sh
  ```

- Khóa ký nằm trong thư mục tệp dự án: `/mnt/project-files/avenor/android-signing/`. Phải dùng đúng khóa này cho mọi bản cập nhật, nếu không điện thoại sẽ không cho cài đè. Không chép khóa hay mật khẩu vào repo.
- Tăng `versionCode` trong `AndroidManifest.xml` mỗi lần phát hành. APK mới nhất: `/mnt/project-files/avenor/Avenor.apk`.

---

## 4. Cơ sở dữ liệu và migration

### CSDL của Avenor: `data/avenor.db` (SQLite, WAL)

Trên VPS là `/opt/avenor/data/avenor.db` (gắn vào container ở `/data`).

| Bảng | Nội dung | Tạo ở |
|---|---|---|
| `users` | `id`, `username` (không phân biệt hoa thường), `pass` (scrypt), `created`, `email` (thêm sau, chỉ khi đăng nhập Google) | `server/index.mjs` |
| `sessions` | `token` (lưu SHA-256), `user_id`, `expires` (60 ngày) | `server/index.mjs` |
| `docs` | Dữ liệu module: `(user_id, id)` là khóa, `json` là slice của module, `updated` | `server/index.mjs` |
| `strava` | Token Strava theo tài khoản | `server/index.mjs` |
| `photos` | Siêu dữ liệu ảnh; tệp ở `data/photos/<id>` | `server/index.mjs` |
| `audio` | Bản ghi âm và kết quả chép lời (`status`: pending, working, done, error); tệp ở `data/audio/<id>` | `server/index.mjs` |
| `notifications` | Thông báo (đơn tranh mới), duy nhất theo `(user_id, source, ext_id)` | `server/notify.mjs` |
| `push_subs` | Đăng ký Web Push của thiết bị | `server/notify.mjs` |
| `biz_cred` | Token OAuth của Business, mã hóa AES-256-GCM | `server/business/index.mjs` |
| `biz_conn` | Kết nối nguồn (loại, tài khoản quảng cáo, trạng thái, lỗi, lần đồng bộ) | `server/business/index.mjs` |
| `biz_daily` | Số liệu theo ngày của từng kết nối (`json`) | `server/business/index.mjs` |
| `biz_extra` | Dữ liệu phân tích thêm (ví dụ Meta Ads), bộ nhớ đệm 6 giờ | `server/business/index.mjs` |
| `biz_setting` | Khóa máy chủ nhập từ web, mã hóa | `server/business/index.mjs` |

Tệp khác trong `data/`:
- `business.key`: khóa mã hóa cho `biz_cred` và `biz_setting` (tự tạo, quyền 600). Mất tệp này thì mọi token và khóa Business đã lưu không giải mã được, phải nhập và kết nối lại.
- `vapid.json`: khóa VAPID cho Web Push (tự tạo). Đổi khóa thì thiết bị phải bật lại thông báo.
- `photos/`, `audio/`: tệp người dùng tải lên.
- `models/`: mô hình Whisper (tải lại được).

Cấu trúc JSON bên trong `docs.json` do từng module quyết định (xem `initial` và `data.js` của module). Máy chủ không kiểm tra nội dung, chỉ kiểm tra là JSON hợp lệ.

### CSDL Sales (bên ngoài, chỉ đọc)

- `/opt/sothuchi/data/ketoan.db` trên VPS, thuộc hệ thống Sales/Kế toán (không nằm trong repo nào của dự án này). Gắn vào container ở `/sales` với chế độ `ro`; container được thêm nhóm sở hữu thư mục (`SALES_GID`, `install.sh` tự lấy bằng `stat`).
- Bảng đơn `tt_don` (cột chính `ngay`, `tong`, `trang_thai`, có thể có `giam`, `phi_ship`, `xoa`), bảng chi tiết `tt_don_ct`. `sales.mjs` tự dò bảng theo tên cột.
- Quy tắc doanh số (đã đối chiếu với API báo cáo của Sales): doanh số = tổng `tong` của đơn trong kỳ, trừ trạng thái `canceled, returned, returning, removed` và đơn nháp (`nhap, draft`); ngày ghi nhận là cột `ngay` theo giờ Việt Nam.
- Avenor tuyệt đối không ghi vào CSDL này.

### Migration

Không có công cụ migration riêng. Máy chủ tự tạo và nâng cấp cấu trúc mỗi lần khởi động:
- `CREATE TABLE IF NOT EXISTS ...` cho mọi bảng (trong `server/index.mjs`, `notify.mjs`, `business/index.mjs`).
- Thêm cột kiểu có điều kiện, ví dụ `users.email`: kiểm tra `pragma_table_info` rồi mới `ALTER TABLE ... ADD COLUMN`.

Muốn đổi cấu trúc: thêm câu lệnh cùng kiểu (idempotent, chạy lại không lỗi) ngay sau phần `CREATE TABLE` tương ứng, rồi deploy như bình thường; migration chạy khi container khởi động lại. Sao lưu `data/` trước khi deploy thay đổi cấu trúc. Thay đổi cấu trúc JSON của một module thì xử lý ở phía giao diện (đọc dữ liệu cũ, bổ sung trường thiếu), vì máy chủ không biết cấu trúc đó.

Quản trị tài khoản (chạy trên VPS):

```bash
bash /opt/avenor/deploy/user.sh            # liệt kê tài khoản và số module dữ liệu
bash /opt/avenor/deploy/user.sh <tên>      # tạo tài khoản hoặc đặt lại mật khẩu (gõ ẩn)
```

Tài khoản hiện có: `moclinh` (chủ sở hữu) và `voyeu` (không rõ nguồn gốc, có dữ liệu; hỏi chủ sở hữu trước khi xóa).

---

## 5. Dịch vụ trên VPS và cách xem log

Theo `deploy/install.sh` và ghi chép triển khai. Các lệnh dưới đây **(chưa xác minh trên VPS)**, trừ những gì ghi là đã thấy.

| Dịch vụ | Cách chạy | Ghi chú |
|---|---|---|
| Caddy (systemd, có sẵn từ trước) | `systemctl status caddy` | Phục vụ `avenor.moclinh.vn` và các trang khác của chủ sở hữu (ads, data, sanxuat, ai.moclinh.vn...). Cấu hình `/etc/caddy/Caddyfile`; `install.sh` thêm khối `avenor.moclinh.vn` trỏ tới `127.0.0.1:8120` và lưu bản cũ `Caddyfile.bak-avenor-*` |
| Container `app` của Avenor | Docker Compose, project `avenor`, file `deploy/compose.app-only.yml` | Cổng `127.0.0.1:8120` → 3000 trong container. Tên container thường là `avenor-app-1`. Có healthcheck `/api/health` mỗi 30 giây, `restart: unless-stopped` |
| Sales / Kế toán (`/opt/sothuchi`) | Không thuộc dự án này | Avenor chỉ đọc `ketoan.db` |
| Trang đặt tranh `trucchi.moclinh.vn` | Không thuộc dự án này | Gửi webhook đơn mới tới `http://127.0.0.1:8120/api/hooks/trucchi` |

Trong container `app` có các tác vụ nền: hàng đợi chép lời Whisper (một luồng), lịch đồng bộ Business (mỗi 10 phút kiểm tra nguồn đến hạn: Google Ads, Meta, GA4 mỗi 3 giờ, TikTok mỗi 6 giờ, YouTube mỗi 12 giờ).

`docker-compose.yml` ở thư mục gốc (app + Caddy trong Docker, mở cổng 80/443) chỉ dùng khi VPS chưa có Caddy; trên VPS hiện tại không dùng file này.

### Xem log

```bash
cd /opt/avenor
docker ps --filter name=avenor                         # trạng thái, healthy hay không
docker compose -f deploy/compose.app-only.yml --env-file .env -p avenor logs -f --tail 200 app
# hoặc theo tên container:
docker logs -f --tail 200 avenor-app-1
journalctl -u caddy -n 200 -f                          # log Caddy (HTTPS, proxy)
```

Máy chủ in ra stdout dòng khởi động và lỗi không lường trước (`console.error`). Lỗi đồng bộ Business được lưu vào cột `biz_conn.error` và hiện ở Business › Connections. Kiểm tra Sales: `bash /opt/avenor/deploy/sales-check.sh [từ-ngày đến-ngày]` (không in thông tin khách hàng).

---

## 6. Sao lưu, khôi phục, quay về phiên bản trước

Toàn bộ dữ liệu của Avenor nằm trong `/opt/avenor/data` cùng tệp cấu hình `/opt/avenor/.env`. Repo không có script sao lưu tự động; chưa rõ VPS có lịch sao lưu nào **(chưa xác minh trên VPS)**.

Cần giữ cùng nhau: `avenor.db` (và `-wal`, `-shm` nếu sao chép khi đang chạy), `business.key`, `vapid.json`, `photos/`, `audio/`, và `.env`. `models/` không cần (tải lại được). Bản sao lưu chứa dữ liệu cá nhân và khóa, phải giữ riêng tư.

### Sao lưu (chưa xác minh trên VPS)

Cách đơn giản, dừng app vài giây để có bản nhất quán:

```bash
cd /opt/avenor
docker compose -f deploy/compose.app-only.yml --env-file .env -p avenor stop app
tar czf /root/avenor-backup-$(date +%Y%m%d-%H%M).tgz --exclude=data/models data .env
docker compose -f deploy/compose.app-only.yml --env-file .env -p avenor start app
```

Cách không dừng app: tạo bản chụp CSDL bằng `VACUUM INTO` từ trong container, rồi nén cùng các tệp còn lại:

```bash
docker exec avenor-app-1 node -e "new (require('node:sqlite').DatabaseSync)('/data/avenor.db').exec(\"VACUUM INTO '/data/avenor-snapshot.db'\")"
```

(Lệnh có ký tự cần Shift nên khó gõ qua noVNC; khi đó dùng cách dừng app.)

Ngoài ra, mỗi người dùng tự tải được file JSON của toàn bộ module ở Cài đặt › thẻ "Sao lưu" (không gồm gợi nhớ mật khẩu Accounts, ảnh, ghi âm, Business).

### Khôi phục (chưa xác minh trên VPS)

```bash
cd /opt/avenor
docker compose -f deploy/compose.app-only.yml --env-file .env -p avenor stop app
mv data data.broken-$(date +%Y%m%d-%H%M)
tar xzf /root/avenor-backup-<thời-điểm>.tgz            # tạo lại data/ và .env
chown -R 1000:1000 data
docker compose -f deploy/compose.app-only.yml --env-file .env -p avenor start app
```

Khôi phục dữ liệu module của một người dùng từ file JSON: Cài đặt › thẻ "Sao lưu" › khôi phục từ file.

### Quay về phiên bản mã trước (chưa xác minh trên VPS)

`install.sh` chạy `git pull --ff-only`, lệnh này lỗi khi đang ở commit tách rời, nên khi quay về bản cũ phải build bằng docker compose trực tiếp:

```bash
cd /opt/avenor
git log --oneline -10                                   # chọn commit muốn quay về
git checkout <commit>
docker compose -f deploy/compose.app-only.yml --env-file .env -p avenor up -d --build
```

Trở lại bản mới nhất: `git checkout main; bash deploy/install.sh`.

Cách bền hơn: revert commit lỗi trên GitHub (PR revert vào `main`), rồi cập nhật VPS như thường. Nếu bản lỗi đã đổi cấu trúc CSDL, khôi phục `data/` từ bản sao lưu trước khi deploy. Các migration hiện tại chỉ thêm bảng hoặc cột nên mã cũ vẫn chạy được với CSDL mới.

Caddyfile: bản trước khi `install.sh` sửa nằm ở `/etc/caddy/Caddyfile.bak-avenor-*`.

---

## 7. Biến môi trường

Đặt trong `/opt/avenor/.env` (mẫu: `.env.example`). Sửa xong chạy `bash deploy/install.sh` (hoặc `docker compose ... up -d`) để áp dụng. Các script `deploy/set-*.sh` ghi biến vào `.env` với lời nhắc nhập ẩn.

### Hạ tầng

| Biến | Mục đích |
|---|---|
| `DOMAIN` | Tên miền trỏ về VPS; dùng cho Caddy và `PUBLIC_URL` |
| `APP_PORT` | Cổng nội bộ của app khi chạy sau Caddy systemd (`install.sh` đặt 8120) |
| `PUBLIC_URL` | URL công khai (compose đặt `https://${DOMAIN}`); dùng cho redirect OAuth và cookie `Secure` |
| `PORT`, `DATA_DIR`, `STATIC_DIR` | Cổng, thư mục dữ liệu, thư mục giao diện của máy chủ (Dockerfile đặt sẵn 3000, `/data`, `/app/dist`) |
| `SALES_GID` | Nhóm được thêm vào container để đọc thư mục Sales (`install.sh` tự lấy) |

### Đăng nhập

| Biến | Mục đích |
|---|---|
| `ALLOW_SIGNUP` | `1` cho phép tạo thêm tài khoản sau tài khoản đầu tiên |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Đăng nhập Avenor bằng Google (hiện không dùng). Nếu đặt, cũng là giá trị dự phòng cho Business Google |
| `ALLOWED_EMAILS` | Email Google được phép đăng nhập |
| `PASSWORD_LOGIN` | `1` giữ đăng nhập mật khẩu khi đã bật Google (mặc định tắt khi có Google) |

### Tính năng

| Biến | Mục đích |
|---|---|
| `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET` | Strava API (đang không dùng) |
| `WHISPER_MODEL`, `WHISPER_LANG`, `WHISPER_BIN` | Mô hình (mặc định `small`), ngôn ngữ (`vi`), đường dẫn `whisper-cli` |
| `ANTHROPIC_API_KEY` | Khóa Claude API cho bản tin và Life Command (đặt bằng `deploy/set-ai.sh`) |
| `AI_MODEL` | Model Claude (mặc định `claude-opus-5-5`) |
| `AI_DAILY_LIMIT` | Số lần gọi AI tối đa mỗi ngày mỗi tài khoản (mặc định 40) |
| `TRUCCHI_WEBHOOK_SECRET` | Khóa HMAC chung với trang trucchi để nhận đơn mới |
| `TRUCCHI_NOTIFY_USERS` | Tài khoản nhận thông báo đơn (trống = tài khoản đầu tiên) |

### Business

| Biến | Mục đích |
|---|---|
| `BUSINESS_USERS` | Tài khoản được xem Business. **Phải đặt** (trên VPS là tài khoản của chủ sở hữu); để trống thì quyền rơi vào tài khoản tạo đầu tiên, vốn không phải chủ sở hữu |
| `SALES_DATA_DIR` | Thư mục chứa `ketoan.db` trên VPS (mặc định `/opt/sothuchi/data`) |
| `SALES_DB` | Đường dẫn CSDL trong container (mặc định `/sales/ketoan.db`) |
| `SALES_URL` | Link mở trang Sales |
| `SALES_EXCLUDE`, `SALES_DRAFT` | Trạng thái đơn không tính doanh số; trạng thái đơn nháp |
| `SALES_TABLE`, `SALES_ITEMS_TABLE` | Ép tên bảng đơn / chi tiết đơn nếu tự dò sai |
| `BIZ_GOOGLE_CLIENT_ID`, `BIZ_GOOGLE_CLIENT_SECRET` | OAuth client Google cho Ads, GA4, YouTube |
| `GOOGLE_ADS_DEVELOPER_TOKEN` | Không còn bắt buộc (Google bỏ từ 9/2026); chỉ gửi nếu có |
| `GOOGLE_ADS_LOGIN_CUSTOMER_ID` | ID tài khoản MCC, chỉ khi truy cập qua MCC (hiện để trống) |
| `GOOGLE_ADS_API_VERSION` | Phiên bản Google Ads API (mặc định `v26`) |
| `META_APP_ID`, `META_APP_SECRET` | App Meta (OAuth). Hiện để trống App ID, xem mục 8 |
| `META_ACCESS_TOKEN` | Token System User có quyền `ads_read` |
| `META_API_VERSION` | Phiên bản Graph API (mặc định `v26.0`) |
| `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` | App TikTok (Login Kit + Display API) |

Các khóa Business ở bảng trên (trừ `BUSINESS_USERS`, `SALES_*`, phiên bản API, developer token) còn nhập được ở giao diện: Business › Connections › Server keys. Giá trị nhập từ web được lưu mã hóa trong `biz_setting` và **ưu tiên hơn `.env`**. Khóa bí mật không bao giờ được trả về trình duyệt.

---

## 8. Tích hợp bên ngoài

| Tích hợp | Dùng cho | Cấu hình ở đâu | Quyền / tài khoản cần có |
|---|---|---|---|
| Claude API (Anthropic) | Bản tin hằng ngày, Life Command (`server/ai.mjs`) | `ANTHROPIC_API_KEY`, `AI_MODEL` trong `.env` (`deploy/set-ai.sh`) | Khóa API của chủ sở hữu. Chỉ gửi câu dữ kiện đã tóm tắt, không gửi dữ liệu thô |
| Google OAuth (Business) | Google Ads, GA4, YouTube | Server keys trên web hoặc `BIZ_GOOGLE_*` | Cloud project `avenor-business`, màn đồng ý "Avenor" (In production), OAuth client web với redirect `https://avenor.moclinh.vn/api/business/oauth/google/callback`. Scope: `adwords`, `analytics.readonly`, `youtube.readonly`, `yt-analytics.readonly`. Google Ads API cần quyền truy cập cấp Explorer (đã được duyệt) ở Cloud Console › Google Ads API. Tài khoản quảng cáo đang dùng: "Mộc Linh"; không cần MCC |
| Meta Marketing API | Meta Ads | Server keys trên web: App secret + System User token; **để trống App ID** | Business portfolio của công ty chủ sở hữu, app "Avenor Ads" (use case Marketing API), System User "Avenor" được gán app và các tài khoản quảng cáo với quyền xem hiệu quả; token `ads_read`, không hết hạn. Nếu đặt App ID, nút Kết nối sẽ chuyển sang Facebook Login và lỗi vì app không có Facebook Login |
| TikTok | Kênh TikTok | Server keys trên web hoặc `TIKTOK_*` | App Login Kit + Display API, scope `user.info.basic`, `user.info.profile`, `user.info.stats`, `video.list`, redirect `https://avenor.moclinh.vn/api/business/oauth/tiktok/callback`. **Chưa có app được duyệt** |
| Sales / Kế toán | Business › Sales | `SALES_DATA_DIR` (gắn chỉ đọc), `SALES_GID` | Quyền đọc thư mục `/opt/sothuchi/data` (nhóm sở hữu) |
| trucchi.moclinh.vn | Thông báo đơn tranh mới | `TRUCCHI_WEBHOOK_SECRET` (giống khóa bên trucchi), `TRUCCHI_NOTIFY_USERS` | Chữ ký HMAC-SHA256 của `"<timestamp>.<body>"` trong header `X-Trucchi-Signature`, lệch giờ tối đa 5 phút |
| Web Push | Thông báo trên thiết bị | `data/vapid.json` (tự tạo) | Người dùng bấm "Bật thông báo"; Safari iOS cần thêm vào Màn hình chính |
| Whisper (Hugging Face) | Tải mô hình chép lời lần đầu | `WHISPER_MODEL` | Không cần tài khoản; VPS cần ra Internet lần đầu |
| Strava | Đồng bộ hoạt động (đang tắt) | `STRAVA_*`, `deploy/set-strava.sh` | App Strava API (cần gói trả phí), callback domain `avenor.moclinh.vn` |
| Đăng nhập Google cho Avenor | Không dùng | `deploy/set-google.sh` | OAuth client, redirect `/api/auth/google/callback` |
| GitHub `moclinhwork/avenor` | Mã nguồn | Repo công khai | Quyền ghi để mở PR; VPS chỉ cần `git pull` |
| Cổng VPS vpsmmo.vn | Console noVNC để chạy lệnh root | `portal.vpsmmo.vn` | Tài khoản cổng của chủ sở hữu |
| Artifact Claude (demo) | Bản xem thử | Artifact "Avenor" của chủ sở hữu | Khai báo các capability `db`, `user`, `downloads`, `assets`, `mcp` |

Trang chính sách quyền riêng tư cho các màn đồng ý OAuth: `public/privacy.html` (https://avenor.moclinh.vn/privacy.html).

Lưu ý khi kết nối OAuth từ app đã "Thêm vào Màn hình chính" trên điện thoại: trang quay về có thể mở ở trình duyệt khác và báo lỗi `state`; nên kết nối từ trình duyệt thường.

---

## 9. Công việc đang thực hiện và bước tiếp theo

Kiểm tra ngày 06/12/2026 trên GitHub và bản clone mới của repo:

- **Thay đổi chưa commit:** không có trong repo (bản clone sạch). Không kiểm tra được thư mục `/opt/avenor` trên VPS có sửa đổi tại chỗ hay không **(chưa xác minh trên VPS)**; chạy `git -C /opt/avenor status` để chắc chắn.
- **Bản đang chạy trên VPS:** theo ghi chép triển khai là `7b8e23c` (PR #11), trùng `main` hiện tại. Xác nhận bằng `git -C /opt/avenor log --oneline -1`.
- **PR đang mở:** [PR #12](https://github.com/moclinhwork/avenor/pull/12) "Meta Ads: show ad status and thumbnails" (nhánh `biz-meta-thumbs`, chỉ sửa `server/business/sources.mjs`). Sau khi PR #11 chạy, trạng thái và ảnh thu nhỏ của quảng cáo Meta đều trống vì truy vấn `?ids=` lỗi mà không báo. PR #12 đọc `effective_status` và `creative{thumbnail_url}` qua `act_<id>/ads` lọc theo id quảng cáo và ghi log nếu vẫn lỗi. Có thể merge (không xung đột), chưa deploy.
- **Nhánh cũ:** các nhánh của PR #1 đến #11 đã merge nhưng chưa xóa trên GitHub; có thể dọn.
- **Issue đang mở:** không có.

### Bước tiếp theo đề xuất

1. Xem lại và merge PR #12, deploy lên VPS (khi chủ sở hữu đồng ý), kiểm tra Business › Marketing › Meta Ads có trạng thái và ảnh quảng cáo; nếu vẫn trống thì xem log container.
2. Thiết lập sao lưu định kỳ cho `/opt/avenor/data` và `.env` (ví dụ cron hằng ngày theo cách ở mục 6, giữ vài bản, chép ra ngoài VPS).
3. TikTok: tạo app và xin duyệt scope, rồi nhập khóa ở Server keys và kết nối.
4. Kết nối GA4 và YouTube (dùng lại OAuth Google đã có).
5. Chạy thử AI với khóa Claude API thật nếu chủ sở hữu muốn bật.
6. Bổ sung test cho các module ngoài Business khi sửa chúng.

### Quy ước làm việc với dự án

- Chủ sở hữu viết tiếng Việt; giao diện tiếng Việt (trừ Accounts, Pickleball, phần lớn Business).
- Mỗi thay đổi đi qua nhánh riêng và PR vào `main`.
- Chỉ deploy lên VPS khi chủ sở hữu đồng ý. Không tự gõ khóa bí mật thay chủ sở hữu; khóa do chủ sở hữu nhập qua Server keys trên web hoặc các script có lời nhắc ẩn.
- Không xóa tài khoản `voyeu` khi chưa hỏi.
