# Tiến độ triển khai Firebase

Cập nhật ngày **03/12/2026**. Giai đoạn 1 đã được người dùng nghiệm thu. Commit `0cdd674` đã lên `develop`, Vercel Preview build thành công và người dùng xác nhận checklist trên website DEV. Giai đoạn 2 Authentication đã triển khai trên Firebase DEV `nail--dev` và **chưa được nghiệm thu**. Người dùng đã duyệt commit WIP và push lên `origin/develop` để Vercel tự động build Preview.

## Giai đoạn 1 · Kết quả đã xác nhận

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
| Vercel | Node 24 được Vercel hỗ trợ. `engines.node` giới hạn từ `24.12.0` đến trước 25 và lockfile có binary Rolldown cho Linux x64. Người dùng xác nhận đủ sáu biến Firebase DEV và nghiệm thu Preview của `0cdd674`. [Vercel Node.js](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions) · [Vercel env](https://vercel.com/docs/environment-variables) |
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
| Vercel Preview giai đoạn 1 | PASS | Người dùng xác nhận build và checklist chức năng trên DEV. |
| Safari/iOS PWA và máy in vật lý | NOT TESTED | Kết quả tự động của giai đoạn 1 dùng Chrome. |

## Giai đoạn 2 · Authentication

- Đã thêm đăng ký, đăng nhập Email/Mật khẩu, xác minh và gửi lại email, quên mật khẩu, Google, quản lý phương thức đăng nhập và đăng xuất. Mặc định phiên theo tab. Tùy chọn ghi nhớ dùng phiên trình duyệt. Tab khác kiểm tra lại phiên ghi nhớ khi phiên chung kết thúc. Màn hình nghiệp vụ chỉ mở khi Firebase đã khôi phục phiên và email đã xác minh trong hồ sơ lẫn ID token. Nút **Tôi đã xác minh** tải lại hồ sơ và làm mới token.
- Luồng liên kết từ **Cài đặt → Tài khoản** yêu cầu xác thực lại và xác nhận. Ứng dụng kiểm tra UID kết quả, dừng khi credential đã thuộc UID khác. SDK Firebase `13.4.0` dùng `accounts:signUp` với ID token hiện tại khi thêm Email/Mật khẩu vào tài khoản Google. Ứng dụng dùng thông báo chung khi khôi phục mật khẩu. [Google Cloud Identity Platform](https://docs.cloud.google.com/identity-platform/docs/admin/email-enumeration-protection)
- Dữ liệu mới và trạng thái nhắc hẹn lưu theo UID trên từng trình duyệt. UID mới có danh mục và dịch vụ mẫu từ ứng dụng, với hóa đơn, lịch hẹn và khách hàng trống. Đăng xuất hoặc đổi UID bỏ state và thao tác in/xuất ảnh đang chờ. Các khóa legacy được giữ nguyên. Xuất JSON chỉ lấy dữ liệu của UID hiện tại và khôi phục JSON tạm dừng đến giai đoạn Migration.
- Google dùng popup với callback trên `nail--dev.firebaseapp.com`. Kiểm tra thực tế từ localhost đã thấy Google nhận URL callback của DEV. Giữ cấu hình dịch vụ hiện tại và chờ nghiệm thu Google trên Chrome và Safari/iOS PWA. [Firebase Authentication](https://firebase.google.com/docs/auth/web/redirect-best-practices)

### Kết quả kiểm thử giai đoạn 2

| Môi trường và hạng mục | Kết quả | Ghi chú |
| --- | --- | --- |
| Node 24, lockfile, type-check và build PWA | PASS | `npm ci --strict-allow-scripts` qua ở thư mục tạm sau khi tiến trình Vite đang chạy giữ file Rolldown trong workspace. Type-check app và Node, build Vite và kiểm tra asset precache đều qua. Audit toàn bộ khi cài và audit runtime đều báo 0. |
| Chrome và Auth Emulator `15.38.0` | PASS | Đăng ký, gửi lại, khóa trước xác minh, áp mã OOB, làm mới token, đặt lại mật khẩu bằng mã OOB và đăng nhập bằng mật khẩu mới. Chrome desktop và mobile mô phỏng qua. |
| Phiên và dữ liệu trên Auth Emulator | PASS | Khóa lúc khôi phục phiên, reload cùng tab, tab mới mặc định độc lập, ghi nhớ và đăng xuất liên tab. Khi đóng/mở Chrome, phiên theo tab kết thúc và phiên ghi nhớ được khôi phục. Đổi giữa hai UID, quay lại dữ liệu UID ban đầu và xuất đủ sáu nhóm. Theo dõi đủ bảy khóa legacy, giá trị giữ nguyên và ứng dụng truy cập 0 lần. |
| Google trên Auth Emulator | PASS | Đăng nhập và hủy popup. Xác thực lại bằng mật khẩu rồi liên kết Google, đăng nhập lại giữ UID. Credential Google thuộc UID khác làm liên kết dừng và giữ nguyên hai UID. |
| Google → Email/Mật khẩu trên Auth Emulator | FAIL | Tái xác thực Google thành công và SDK gửi `accounts:signUp` với ID token của đúng UID. Auth Emulator trả `EMAIL_EXISTS` với email của chính tài khoản Google. Ứng dụng dừng an toàn. Luồng thành công cần kiểm tra trên DEV. |
| Firebase DEV `nail--dev` từ Chrome localhost | PASS | Đăng ký và nhận phản hồi gửi xác minh cho tài khoản giả, duy trì phiên theo tab, đăng xuất và đăng nhập lại. Email không tồn tại nhận phản hồi chung cho đăng nhập và quên mật khẩu. Popup Google chuyển tới Google với callback đúng dự án. Tài khoản giả đã được dọn sau khi kiểm thử. |
| Hồi quy nghiệp vụ local với dữ liệu giả | PASS | Tạo hóa đơn, lịch, khách hàng, dịch vụ và danh mục. Chuyển lịch đến hạn, xem doanh thu, xuất JSON và PNG. Chrome gọi in với nội dung đúng. Máy in vật lý chưa kiểm thử. |
| Chrome PWA từ bản build local | PASS | Workbox phục vụ màn hình đăng nhập offline, giữ dữ liệu legacy và không precache đường dẫn callback Auth. |
| Icon PWA `192×192` | FAIL | Asset manifest thiếu từ giai đoạn 1. |
| Kiểm thử với hộp thư và Google thật trên DEV | NOT TESTED | Nhận và mở thư xác minh/đặt lại, OAuth hoàn tất chiều về và liên kết hai chiều với Google dành cho kiểm thử. |
| Safari/iOS PWA, Vercel Preview giai đoạn 2 và hai thiết bị thật | NOT TESTED | Chờ môi trường và tài khoản thử để nghiệm thu. |

### Rủi ro còn lại

- Local Storage phân vùng theo UID trong ứng dụng. Người có quyền truy cập trình duyệt hoặc mã JavaScript chạy trên cùng origin vẫn có thể đọc các khóa. Dữ liệu chỉ ở từng trình duyệt và thao tác đồng thời của cùng UID có thể ghi đè nhau. Phân quyền phía server và đồng bộ thuộc giai đoạn Firestore.
- DEV trả lỗi đăng nhập chung cho email thử không tồn tại. Cần kiểm tra cài đặt bảo vệ chống dò email trong Firebase Console khi nghiệm thu. Endpoint đăng ký có thể vẫn trả lỗi trùng email. [Google Cloud Identity Platform](https://docs.cloud.google.com/identity-platform/docs/admin/email-enumeration-protection)
- Xác nhận Chrome và Safari/iOS cho popup Google, quy tắc cùng email của Firebase và luồng nhận thư trước khi phát hành. [Firebase Google sign-in](https://firebase.google.com/docs/auth/web/google-signin)

### Nghiệm thu thủ công trên DEV

1. Chạy `npm run dev` bằng cấu hình `nail--dev`. Dùng hồ sơ trình duyệt riêng, hai địa chỉ thử có hộp thư và dữ liệu nghiệp vụ giả. Trong Firebase Console DEV, kiểm tra Email/Password, Google, Authorized domains cho origin thử và Email enumeration protection. Bổ sung domain Preview được phép nếu cần khi có bản Preview giai đoạn 2.
2. Đăng ký tài khoản A. Kiểm tra màn hình nghiệp vụ bị khóa, gửi lại email, mở thư xác minh rồi chọn **Tôi đã xác minh**. Đăng xuất, chọn Quên mật khẩu, mở thư đặt lại và xác nhận đăng nhập được với mật khẩu mới.
3. Thử tải lại, mở tab mới, đóng/mở trình duyệt và đăng xuất liên tab với tùy chọn ghi nhớ. Tạo dữ liệu giả dưới A, chuyển sang B rồi quay lại A. Kiểm tra dữ liệu A vẫn thuộc A và dữ liệu legacy giữ nguyên.
4. Thử liên kết Google vào A, thêm Email/Mật khẩu cho một tài khoản Google thử riêng và đăng nhập lại bằng cả hai phương thức. Đối chiếu UID trong Firebase Console DEV. Thử credential đã thuộc B để xác nhận liên kết dừng và hai UID được giữ nguyên. Lặp lại các bước OAuth trên Safari/iOS PWA trước khi nghiệm thu.

Khi tiếp tục trên máy nhà, cập nhật nhánh `develop` từ `origin`, dùng cấu hình DEV trong `.env.local` và thực hiện checklist trên. Ưu tiên xác nhận build Preview, thư thật, callback OAuth chiều về và luồng Google → Email/Mật khẩu trên DEV. Theo dõi lỗi icon PWA 192×192 và kiểm tra Safari/iOS PWA. Firestore CRUD và Migration JSON tiếp tục chờ phê duyệt.
