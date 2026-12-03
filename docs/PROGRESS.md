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

### Kết quả kiểm thử ban đầu giai đoạn 2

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

### AUTH-BUG-001 · Google → Email/Mật khẩu

- Kết quả người dùng báo trên baseline `b113ae3`. AUTH-01, AUTH-02, AUTH-04 và AUTH-05 đạt. AUTH-03 liên kết thành công, còn thiếu UID trước liên kết để đối chiếu. AUTH-06 lỗi chờ kéo dài và vẫn chờ nghiệm thu sau bản sửa local. GitHub/Vercel xác nhận Preview của baseline triển khai thành công.
- Chrome với hồ sơ cô lập và phiên Google giả lập tái hiện được bước chờ. Popup tới Google, phát cảnh báo COOP, `reauthenticateWithPopup` tiếp tục chờ Auth event và nút Hủy bị khóa trên baseline. Không có request `accounts:signInWithIdp` hoặc `accounts:signUp` trong lần tái hiện này. `AuthGate.run` chỉ giải phóng loading khi Promise gộp hoàn tất. Chưa có trace mạng của phiên người dùng để kết luận vì sao callback Google chưa hoàn tất trong lần báo lỗi.
- Dòng 8163 của bundle đọc `window.closed` khi SDK kiểm tra popup, dòng 8810 gọi `window.close()` khi dọn popup. Localhost và Firebase DEV auth handler/iframe trả HTTP 200, không có COOP hay COEP. Google OAuth 302/200 có `Cross-Origin-Opener-Policy-Report-Only: same-origin`. Repo không khai báo các header này trong Vite hay cấu hình Vercel. Preview chuyển hướng 302 sang Vercel SSO, nên chưa đọc được header HTML của app. Report-only chỉ báo cáo. Giữ cấu hình header hiện tại vì chưa có bằng chứng cần `same-origin-allow-popups`. [COOP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Opener-Policy)
- SDK 13.4.0 kiểm tra provider rồi gọi `accounts:signUp` với email, mật khẩu và ID token của UID đã xác thực lại. Đây là endpoint Identity Platform hướng dẫn dùng khi bật Email enumeration protection. DEV trả HTTP 400 `INVALID_LOGIN_CREDENTIALS` với email giả, phù hợp với cơ chế này. Endpoint đọc cờ cấu hình trả 403 khi thiếu quyền IAM. Auth Emulator 15.38.0 kiểm tra email trùng trước khi đọc ID token nên có thể trả `EMAIL_EXISTS` cho email của chính UID. Chưa quan sát phản hồi của DEV cho request liên kết thật của AUTH-06. [Identity Platform](https://docs.cloud.google.com/identity-platform/docs/admin/email-enumeration-protection) · [Mã Auth Emulator](https://github.com/firebase/firebase-tools/blob/v15.38.0/src/emulator/auth/operations.ts#L200-L229)
- Bản sửa local cho phép hủy bước chờ Google hoặc tự dừng chờ sau 120 giây. Callback về muộn không thể kích hoạt ghi mật khẩu. SDK không cung cấp handle hủy popup, nên cửa sổ Google có thể cần đóng thủ công. Sau khi SDK bắt đầu liên kết, qua 15 giây giao diện hiển thị trạng thái chờ Firebase và cho đóng hộp thoại. Khóa theo UID giữ đến khi SDK trả kết quả, dùng thêm Web Locks cho các tab cùng origin khi trình duyệt hỗ trợ. Lỗi mạng hoặc lỗi nội bộ trong bước ghi có thể để lại kết quả chưa rõ. App chặn gửi lại trong trang hiện tại và yêu cầu kiểm tra phương thức đăng nhập trước khi thử lại. SDK kiểm tra provider trước mỗi yêu cầu ghi mới.
- Kiểm thử local qua type-check app/Node, `npm test` (10 ca) và build PWA (7 mục precache). Chrome với SDK thật và phản hồi Auth giả lập qua các tình huống hủy khi popup chờ, callback về muộn, sai UID, `EMAIL_EXISTS`, và ghi chậm rồi thành công với một request liên kết. Người dùng đã xác nhận retest trên DEV.

### Kết quả nghiệm thu Firebase DEV do người dùng xác nhận

| Hạng mục | Kết quả |
| --- | --- |
| AUTH-01, AUTH-02, AUTH-04, AUTH-05 | PASS. |
| AUTH-03 | PASS liên kết Email/Mật khẩu → Google. Còn thiếu UID trước liên kết để đối chiếu. |
| AUTH-06 và AUTH-BUG-001 | PASS retest DEV 7/7, gồm hủy, liên kết Email/Mật khẩu, giữ UID và đăng nhập lại bằng cả hai phương thức. |
| AUTH-07 | PASS luồng chính quên mật khẩu và đặt lại mật khẩu. Còn thiếu bằng chứng bổ sung cho các ca ngoài luồng chính. |
| AUTH-08, AUTH-09 | PASS 7/7 cho từng hạng mục quản lý phiên và cách ly dữ liệu local theo UID. |

### AUTH-10 · Xung đột tài khoản và bảo toàn dữ liệu

Đã review toàn bộ thay đổi Authentication từ `0cdd674` đến working tree trên `develop`. Các nhánh xử lý lỗi dừng thao tác và hiển thị thông báo. App không dùng lại credential trong lỗi để đăng nhập, không hợp nhất hai UID, không xóa tài khoản hoặc gỡ provider. Cây nghiệp vụ được dựng lại khi đổi UID. Xuất JSON lấy dữ liệu của phiên hiện tại và khôi phục legacy vẫn chờ Migration.

Kiểm thử qua Chrome cô lập, Firebase SDK 13.4.0 và Auth Emulator 15.38.0 với callback Google giả lập. Các ca dưới đây so sánh UID, provider và dữ liệu trước/sau trên tài khoản giả. Kết quả AUTH-10 chưa được xác nhận trên Firebase DEV thực tế.

| Mã lỗi | Kết quả trên Emulator |
| --- | --- |
| `auth/credential-already-in-use` | PASS. Từ chối Google credential đã thuộc UID khác, giữ hai tài khoản. |
| `auth/email-already-in-use` | PASS nhánh lỗi ở đăng ký và hai chiều liên kết. Trường hợp thêm mật khẩu cùng email vẫn phản ánh giới hạn `EMAIL_EXISTS` của Emulator. |
| `auth/account-exists-with-different-credential` | PASS. Cùng email với IdP giả lập chưa xác minh trả `needConfirmation`. App giữ trạng thái đăng xuất và hướng dẫn đăng nhập bằng phương thức cũ. |
| `auth/provider-already-linked` | PASS sau bản sửa đối với provider đã được thêm trước lúc xác nhận. Luồng Google dừng trước popup và bước ghi. Khi thêm mật khẩu, SDK phát hiện provider đã có và không gửi `accounts:signUp`. |
| `auth/user-mismatch` | PASS. Chọn Google thuộc UID khác khi xác thực lại. UID hiện tại giữ nguyên và không gửi yêu cầu ghi mật khẩu. |

- Bản cũ cho xác nhận Google từ hộp thoại đã cũ và Emulator thay thế provider trên cùng UID. Bản sửa trong `lib/auth.ts` tải lại hồ sơ tại bước xác nhận, đối chiếu phiên và email, kiểm tra thời hạn xác thực lại và dừng nếu provider Google đã có. Retest giữ provider đã liên kết.
- Cả bảy khóa Local Storage legacy giữ nguyên từng byte, với 0 lần ứng dụng truy cập các khóa đó. 14 khóa nghiệp vụ và nhắc hẹn của hai UID thử cũng giữ nguyên. Các tài khoản DEV hiện tại không tham gia kiểm thử.
- Giới hạn còn lại ở backend. Emulator cho thay provider nếu phiên khác thêm Google sau khi popup đã mở. Bước đọc trước popup không bảo đảm chống ghi đồng thời ở backend. Đăng nhập Google bằng email đã xác minh cũng có thể được Firebase tự gắn provider vào UID hiện có theo chính sách IdP đáng tin cậy. Đã thấy Emulator giữ cùng UID và mật khẩu trong ca này. Cần kiểm chứng hành vi DEV bằng tài khoản thử riêng trước khi chốt AUTH-10. [Firebase về các nhà cung cấp đáng tin cậy](https://firebase.google.com/docs/auth/users#verified_email_addresses)
- `npm test` 10/10, type-check ứng dụng và cấu hình Node, build Vite/PWA với 7 mục precache và `git diff --check` đều qua. AUTH-10 mới đạt các ca xung đột trên Emulator, còn chờ đối chiếu hành vi backend trên DEV.

### Bàn giao cuối ngày 03/12/2026 · Tiếp tục ngày 04/12/2026

Người dùng duyệt commit WIP `WIP: Harden authentication linking and conflict handling` và push `origin/develop` sau khi qua kiểm tra. Preview chỉ dùng để kiểm thử Firebase DEV. **Giai đoạn 2 còn chờ nghiệm thu.** AUTH-11 và AUTH-12 chưa nghiệm thu. Firestore, Migration và Production tiếp tục chờ phê duyệt riêng.

Kiểm tra trước bàn giao đạt 10/10 regression test, type-check app và Node, build Vite/PWA với 7 mục precache và `git diff --check`. Build vẫn có cảnh báo Tailwind và kích thước bundle. Đã rà soát diff và các file mới, xác nhận `.env.local` bị Git ignore và không phát hiện credential, token, mật khẩu, backup hay dữ liệu khách hàng trong các thay đổi đưa vào commit.

1. **Đồng bộ máy tiếp theo.** Kiểm tra working tree, chuyển sang `develop` khi an toàn rồi chạy `git pull --ff-only origin develop`. Dùng Node 24 theo `package.json` và chạy `npm ci --strict-allow-scripts`. Nếu chưa có `.env.local`, sao chép `.env.example` và điền sáu giá trị Firebase Web App của `nail--dev` từ Console. Dùng `npm.cmd` trên Windows nếu PowerShell chặn `npm.ps1`. Khởi chạy local và đối chiếu commit trên Vercel Preview. Dữ liệu Local Storage gắn với trình duyệt và origin của máy đã dùng.
2. **Ưu tiên kiểm chứng AUTH-10 trên DEV.** Dùng tài khoản thử riêng và dữ liệu giả. So sánh UID và provider trước/sau các ca xung đột, đặc biệt khi một phiên thêm Google sau khi popup của phiên khác đã mở và khi Google đáng tin cậy trùng email. Bảo toàn hai tài khoản DEV đang dùng và dữ liệu legacy. Ghi kết quả trên DEV cạnh kết quả Emulator.
3. **Bổ sung bằng chứng AUTH-03 và AUTH-07.** Ghi UID trước và sau liên kết Email/Mật khẩu → Google, rồi đối chiếu khi đăng nhập lại. Với quên mật khẩu, kiểm tra email không tồn tại vẫn nhận thông báo chung, link đã dùng hoặc hết hạn bị từ chối, mật khẩu cũ bị từ chối và mật khẩu mới đăng nhập được. Ghi lại kết quả đã ẩn thông tin xác thực.
4. **Thực hiện checklist AUTH-11 và AUTH-12.** Đối chiếu tiêu chí gốc trước khi thử vì repo chưa ghi chi tiết theo hai mã này. Hoàn tất các ca còn mở trên Preview, Safari/iOS PWA và thiết bị thật theo checklist giai đoạn 2. Theo dõi icon PWA `192×192` và các lỗi baseline đã ghi ở trên.
5. **Chốt giai đoạn 2 sau khi có đủ bằng chứng và phê duyệt.** Cập nhật kết quả theo môi trường và các giới hạn còn hiệu lực trước khi xem xét bước Firestore.
