# Tiến độ triển khai Firebase

Cập nhật ngày **03/12/2026**. Giai đoạn 1 đã hoàn thành triển khai, review và kiểm thử hồi quy local. Người dùng xác nhận đã cấu hình đủ sáu biến Firebase DEV `nail--dev` trên Vercel Preview và đã duyệt commit, push lên `develop` để Vercel tự tạo Preview. Deployment chưa được nghiệm thu. Giai đoạn 2 vẫn chờ phê duyệt.

## Kết quả đã xác nhận

- Firebase `13.4.0` được giữ từ thay đổi dependency đã có. App khởi tạo Firebase cho `nail--dev` trước khi React render. Kiểm thử xác nhận sáu biến thiếu, project ID sai, domain/bucket không khớp, sender ID không khớp App ID và tái sử dụng instance khi tải lại module.
- Local chạy Node `24.23.0` và npm `11.21.3`. Cài đặt sạch với `npm ci --strict-allow-scripts` qua trên Windows. `@firebase/util` và `protobufjs` được đặt `false` trong `allowScripts`. Không có script chờ duyệt trên Windows.
- Type-check ứng dụng và cấu hình Node, build Vite, PWA precache 7 mục, và smoke test Chrome với dữ liệu Local Storage giả đều qua. Smoke test dùng localhost dev và preview local, không có request nghiệp vụ lên Firebase. Lần review đã build lại vào thư mục tạm và chạy audit đầy đủ/runtime, cả hai audit báo 0 mục so với 10 và 4 mục ban đầu.
- Review Git ghi nhận không có thay đổi staged. `.env.local` bị ignore, `.env.example` rỗng. Kiểm tra danh sách file theo dõi, file mới, tên backup, cấu trúc JSON và giá trị cấu hình trong diff giai đoạn 1 không phát hiện bản backup hay giá trị cấu hình local cần loại bỏ. Phạm vi là working tree hiện tại và index.

## Quyết định và rủi ro cần theo dõi

| Hạng mục | Kết luận review và việc cần kiểm chứng |
| --- | --- |
| Vite `8.4.1`, React plugin `6.3.1`, PWA plugin `2.0.0` | Nâng cùng bộ để thay nhánh Vite 5/esbuild có advisory. React plugin 6 yêu cầu Vite 8 và PWA plugin cũ chỉ khai báo hỗ trợ đến Vite 5. React runtime vẫn là 18. Vite 8 dùng Rolldown/Oxc và nâng target trình duyệt mặc định lên Chrome/Edge 111, Firefox 114 và Safari 16.4. Cần xác định trình duyệt của người dùng và thử Safari/iOS PWA cùng luồng nâng service worker trước rollout. [Vite 8](https://vite.dev/guide/migration.html) |
| Firestore → `@grpc/grpc-js@1.14.7` | Firestore `4.20.0` khai báo `~1.9.0`. Override vượt dải để lấy bản đã vá hai advisory trong audit. Import module Firestore trên Node đã qua. Khi thực hiện giai đoạn Firestore, kiểm tra đọc/ghi bằng Emulator và luồng DEV được duyệt trước khi coi override đã được xác nhận đầy đủ. Theo dõi lần nâng SDK có thể bỏ override. [gRPC releases](https://github.com/grpc/grpc-node/releases) |
| Workbox → `glob@15.0.0` | Workbox `7.4.1` khai báo `^11.0.1`. Override vượt major để có bản đã vá glob và kéo `minimatch@11.0.10`. Workbox gọi `globSync` và build Windows đã tạo precache dự kiến. Cần kiểm tra lại trên Linux/Vercel Preview được phép và qua lần nâng service worker. [Advisory glob](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) |
| Vercel | Node 24 được Vercel hỗ trợ. `engines.node` giới hạn từ `24.12.0` đến trước 25 và lockfile có binary Rolldown cho Linux x64. Người dùng xác nhận đủ sáu biến Firebase DEV trên Preview. Cần nghiệm thu build thực tế, phiên bản Node/npm và ứng dụng trên Preview của `develop`. [Vercel Node.js](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions) · [Vercel env](https://vercel.com/docs/environment-variables) |
| Mở rộng sang Production | Guard `nail--dev` hiện chủ ý chặn cấu hình Production ở cả Vite và bootstrap. Khi được duyệt, thay guard tập trung bằng ánh xạ môi trường triển khai → project ID và cấu hình được phép, vẫn từ chối khi thiếu hoặc lệch. Không dùng `mode=production` để suy ra môi trường vì Preview cũng chạy `vite build`. Kiểm tra `authDomain` nếu chọn OAuth cùng origin và đối chiếu API key/App ID với Firebase Web App của từng môi trường. Thay đổi nằm ở tầng cấu hình, nghiệp vụ tiếp tục dùng app instance hoặc UID hiện tại. |
| Cảnh báo còn lại | Recharts 2 đã ngừng duy trì. Bundle JS chính khoảng 872 kB trước gzip. Giữ nguyên trong phạm vi review. |

## Kiểm thử hồi quy trước commit

Chạy Chrome headless với hồ sơ cô lập và dữ liệu giả trên bản build PWA có sẵn tại localhost. Dùng lại kết quả type-check, build và audit đã ghi ở trên.

| Hạng mục | Kết quả | Ghi chú |
| --- | --- | --- |
| Hóa đơn, lịch và chuyển lịch đến hạn | PASS | Tạo hóa đơn và lịch với giá 125.000 VND. Dùng thời gian giả lập để mở popup nhắc hẹn. Chuyển thành hóa đơn và kiểm tra lịch nguồn đã được bỏ khỏi danh sách. |
| Khách hàng, dịch vụ, danh mục và doanh thu | PASS | Tạo hồ sơ, danh mục, dịch vụ có liên kết danh mục. Tổng quan và lịch doanh thu hiển thị số tiền kỳ vọng. |
| In và xuất ảnh hóa đơn | PASS | Xác nhận popup gọi lệnh in với nội dung hóa đơn. Tải được file PNG hợp lệ. Máy in vật lý chưa thử. |
| Xuất JSON và reload | PASS | JSON khớp đủ sáu nhóm Local Storage. Sáu nhóm còn nguyên sau reload. |
| Nhập lại JSON đủ sáu nhóm | FAIL | Khôi phục hóa đơn, dịch vụ, danh mục và cài đặt. Bỏ qua lịch hẹn và khách hàng dù ứng dụng báo thành công. Lỗi có từ trước, handler nghiệp vụ giữ nguyên so với HEAD. |
| Desktop và mobile | PASS | Chrome desktop 1366×850 và mobile mô phỏng 390×844 có touch. Đã kiểm tra điều hướng và tràn ngang. |
| PWA local và console | FAIL | Service worker điều khiển trang, có precache và mở lại offline. Manifest tham chiếu icon 192×192 thiếu, console báo favicon 404. Cả hai asset đều thiếu trong baseline. Không ghi nhận lỗi JavaScript chưa xử lý hoặc hồi quy mới đã xác nhận. |
| Git và dữ liệu | PASS | Branch `develop`, index trống. Không phát hiện file backup, credential hay giá trị cấu hình local trong tập file dự kiến commit. `.env.local` vẫn bị ignore. |
| Nghiệm thu trên thiết bị thật và Vercel Preview | NOT TESTED | Còn Safari/iOS PWA, máy in vật lý và Vercel Preview sau khi được phép. |

## Bước tiếp theo khi được duyệt

Triển khai Authentication theo [ROADMAP](ROADMAP.md). Kiểm tra Google và Email/Password end-to-end trên DEV bằng tài khoản thử. Lần phân tích trước API DEV trả URL OAuth của Google và phản hồi `INVALID_LOGIN_CREDENTIALS` cho địa chỉ giả. Đây mới là kiểm tra bước đầu. Giữ Firestore CRUD và migration JSON theo thứ tự nghiệm thu đã thống nhất.
