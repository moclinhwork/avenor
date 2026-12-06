# CLAUDE.md

Avenor: ứng dụng quản lý cá nhân (React 18 + Vite 6, máy chủ Node 22 + `node:sqlite`), chạy tại https://avenor.moclinh.vn.
Chủ sở hữu viết tiếng Việt; trả lời và viết tài liệu bằng tiếng Việt.

**Đọc trước khi làm việc: [docs/HANDOVER.md](docs/HANDOVER.md)** (kiến trúc, trạng thái module, build, deploy, CSDL, VPS, sao lưu, biến môi trường, tích hợp, việc đang dở).
Cấu trúc module và hợp đồng `index.js`: [README.md](README.md).

## Lệnh

```bash
npm install
npm run dev                         # bản demo, localStorage
npm test                            # node --test tests/*.test.mjs
SINGLEFILE=1 npm run build          # một file dist/index.html cho artifact demo
VITE_SERVER=1 npx vite build && STATIC_DIR=dist DATA_DIR=./data node server/index.mjs   # bản VPS trên máy
```

## Quy tắc

- Mỗi thay đổi: nhánh riêng, PR vào `main`. Chạy `npm test` và cả hai bản build trước khi mở PR.
- Không deploy lên VPS khi chủ sở hữu chưa đồng ý. Cập nhật VPS: `cd /opt/avenor; git pull; bash deploy/install.sh` (chạy `install.sh` hai lần nếu nó vừa thay đổi). Container cloud không SSH được vào VPS.
- Không đưa mật khẩu, token, khóa API, dữ liệu người dùng vào repo hay tài liệu. Không gõ khóa thay chủ sở hữu; khóa được nhập qua Business › Connections › Server keys hoặc các script `deploy/set-*.sh` (nhập ẩn).
- CSDL Sales (`/opt/sothuchi/data/ketoan.db`) chỉ được đọc, không bao giờ ghi.
- Đổi cấu trúc CSDL: thêm câu lệnh idempotent (`CREATE TABLE IF NOT EXISTS`, `ALTER TABLE` có kiểm tra `pragma_table_info`) cạnh phần tạo bảng; không có công cụ migration riêng.
- Yêu cầu ghi tới `/api/*` phải có header `X-Avenor: 1` (dùng `api()` trong `src/core/platform.js`).
- Khóa ký APK nằm ngoài repo (thư mục tệp dự án `avenor/android-signing/`); tăng `versionCode` mỗi bản APK.
- Cập nhật `docs/HANDOVER.md` khi thay đổi kiến trúc, biến môi trường, tích hợp hoặc trạng thái module.
