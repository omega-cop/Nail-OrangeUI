# Tiến độ triển khai Firebase

Cập nhật ngày **04/12/2026** trên `develop`. Giai đoạn 1 đã được nghiệm thu, gồm Preview của `0cdd674`. Giai đoạn 2 Authentication trên Firebase DEV `nail--dev` **chưa hoàn thành nghiệm thu**. Người dùng xác nhận AUTH-10B PASS 7/7 và tạm hoãn các ca Authentication còn lại. **DB-01 đến DB-06 đã hoàn thành.** DB-06 được duyệt sau kiểm thử Emulator và đã đạt cổng nghiệm thu Firebase DEV. DB-07 chờ phê duyệt.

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
| AUTH-11, AUTH-12 | Chưa nghiệm thu. Cần đối chiếu checklist gốc trước Production. |

### AUTH-10 · Xung đột tài khoản và bảo toàn dữ liệu

Đã review toàn bộ thay đổi Authentication từ `0cdd674` đến working tree trên `develop`. Các nhánh xử lý lỗi dừng thao tác và hiển thị thông báo. App không dùng lại credential trong lỗi để đăng nhập, không hợp nhất hai UID, không xóa tài khoản hoặc gỡ provider. Cây nghiệp vụ được dựng lại khi đổi UID. Xuất JSON lấy dữ liệu của phiên hiện tại và khôi phục legacy vẫn chờ Migration.

Kiểm thử qua Chrome cô lập, Firebase SDK 13.4.0 và Auth Emulator 15.38.0 với callback Google giả lập. Các ca dưới đây so sánh UID, provider và dữ liệu trước/sau trên tài khoản giả. Bảng này ghi kết quả trên Emulator. Kết quả từng ca backend trên DEV được ghi phía dưới.

| Mã lỗi | Kết quả trên Emulator |
| --- | --- |
| `auth/credential-already-in-use` | PASS. Từ chối Google credential đã thuộc UID khác, giữ hai tài khoản. |
| `auth/email-already-in-use` | PASS nhánh lỗi ở đăng ký và hai chiều liên kết. Trường hợp thêm mật khẩu cùng email vẫn phản ánh giới hạn `EMAIL_EXISTS` của Emulator. |
| `auth/account-exists-with-different-credential` | PASS. Cùng email với IdP giả lập chưa xác minh trả `needConfirmation`. App giữ trạng thái đăng xuất và hướng dẫn đăng nhập bằng phương thức cũ. |
| `auth/provider-already-linked` | PASS sau bản sửa đối với provider đã được thêm trước lúc xác nhận. Luồng Google dừng trước popup và bước ghi. Khi thêm mật khẩu, SDK phát hiện provider đã có và không gửi `accounts:signUp`. |
| `auth/user-mismatch` | PASS. Chọn Google thuộc UID khác khi xác thực lại. UID hiện tại giữ nguyên và không gửi yêu cầu ghi mật khẩu. |

- Bản cũ cho xác nhận Google từ hộp thoại đã cũ và Emulator thay thế provider trên cùng UID. Bản sửa trong `lib/auth.ts` tải lại hồ sơ tại bước xác nhận, đối chiếu phiên và email, kiểm tra thời hạn xác thực lại và dừng nếu provider Google đã có. Retest giữ provider đã liên kết.
- Cả bảy khóa Local Storage legacy giữ nguyên từng byte, với 0 lần ứng dụng truy cập các khóa đó. 14 khóa nghiệp vụ và nhắc hẹn của hai UID thử cũng giữ nguyên. Các tài khoản DEV hiện tại không tham gia kiểm thử.
- **AUTH-10A · Chưa kiểm thử trên Firebase DEV.** Auth Emulator cho thay provider nếu phiên khác thêm Google sau khi popup đầu đã mở. Bước đọc trước popup giúp chặn trường hợp provider đã có trước khi mở popup. Race condition sau khi mở popup vẫn là rủi ro quan sát được trên Emulator. Trạng thái DEV vẫn chờ kiểm thử, không có kết quả PASS hoặc FAIL.
- **AUTH-10B · PASS 7/7 trên Firebase DEV**, theo kết quả người dùng xác nhận ngày 04/12/2026. Firebase tự liên kết Google với tài khoản Email/Password cùng email đã xác minh. UID, cả hai phương thức đăng nhập và dữ liệu được bảo toàn. [Chính sách email đã xác minh của Firebase](https://firebase.google.com/docs/auth/users#verified_email_addresses)
- Kiểm tra local trước bàn giao đã qua `npm test` 10/10, type-check ứng dụng và cấu hình Node, build Vite/PWA với 7 mục precache và `git diff --check`. Kết quả backend DEV hiện xác nhận riêng cho AUTH-10B.

### Bàn giao cuối ngày 03/12/2026

Người dùng duyệt commit WIP `WIP: Harden authentication linking and conflict handling` và push `origin/develop` sau khi qua kiểm tra. Preview chỉ dùng để kiểm thử Firebase DEV. **Giai đoạn 2 còn chờ nghiệm thu.** AUTH-11 và AUTH-12 chưa nghiệm thu. Firestore, Migration và Production tiếp tục chờ phê duyệt riêng.

Kiểm tra trước bàn giao đạt 10/10 regression test, type-check app và Node, build Vite/PWA với 7 mục precache và `git diff --check`. Build vẫn có cảnh báo Tailwind và kích thước bundle. Đã rà soát diff và các file mới, xác nhận `.env.local` bị Git ignore và không phát hiện credential, token, mật khẩu, backup hay dữ liệu khách hàng trong các thay đổi đưa vào commit.

Ngày 04/12/2026, máy ở nhà dùng checkout lồng tại `D:\NailWeb\Nail-OrangeUI\Nail-OrangeUI`. Baseline `49a381e` khớp `origin/develop` khi kiểm tra, localhost dùng Firebase DEV tại `http://localhost:3000/`.

## Giai đoạn 3 · DB-01 được duyệt

Người dùng duyệt sáu vị trí nghiệp vụ theo UID, repository, revision, transaction, ID hóa đơn cố định theo lịch và tách dữ liệu cloud khỏi Local Storage. Các hồ sơ trùng tên giữ `customerId` riêng, snapshot hóa đơn lịch sử được bảo toàn. Ngày nghiệp vụ dùng `Asia/Ho_Chi_Minh`, timestamp hệ thống dùng UTC. Dùng cache RAM, đọc dữ liệu đã tải khi offline và ghi online. Thao tác dây chuyền vượt giới hạn an toàn dừng nguyên tử. Cloud export đọc server, đổi mốc trong lúc quét thì hủy và yêu cầu retry.

DB-01 đã đối chiếu source, dữ liệu theo UID, mặc định, thao tác dây chuyền, nhắc hẹn, doanh thu, export và các rủi ro chuyển kho. Xem [ARCHITECTURE](ARCHITECTURE.md) và [ROADMAP](ROADMAP.md). Kết quả Authentication còn mở giữ trong checklist trước Production.

## DB-02 local và chuẩn bị DB-03

- Đã xác nhận sáu biến có mặt trong `.env.local`, đúng project/auth domain DEV và được Git ignore. Firebase SDK giữ `13.4.0`. Không in giá trị xác thực.
- Thêm SDK bootstrap riêng cho `demo-nail-orangeui`, kết nối Firestore Emulator loopback với cache RAM. App hiện hành chưa gọi bootstrap này. UI, Authentication, Local Storage và export/import hiện có giữ nguyên.
- Chuẩn bị Rules mặc định deny, chỉ cho phép chủ UID có email đã xác minh, kiểm tra schema sáu nhóm, revision từng document và mốc `internal/dataRevision` theo UID. Kịch bản chuyển lịch có ID đích xác định và yêu cầu xóa nguồn trong cùng commit. Index mới ở mức khai báo trong repo.
- Thêm `@firebase/rules-unit-testing` `6.0.0` cho dev. Lệnh `npm run test:rules` dùng Firebase CLI `15.38.1` chỉ để chạy Emulator `1.22.0`. JDK 21 dùng bản portable ngoài repo. npm chặn lần cài strict vì script tùy chọn của `fsevents`. Lần cài đã hoàn tất với `--ignore-scripts`, lockfile chỉ bổ sung gói kiểm thử và cả hai audit của repo báo 0.
- Kết quả local ngày 04/12/2026 đạt regression 10/10, Rules tests 12/12, type-check ứng dụng và cấu hình Node, build Vite/PWA với 7 mục precache, và git diff --check. Localhost trả HTTP 200. Build còn cảnh báo Tailwind và kích thước bundle.
- Giới hạn schema thử đã kiểm tra ở biên gồm 6 dòng dịch vụ, 6 biến thể và 20 ID danh mục. Đây là ngưỡng của bản Rules local sau khi ca danh sách lớn chạm giới hạn biểu thức. Đối chiếu ngưỡng với dữ liệu mẫu đã ẩn danh trước khi đưa CRUD vào app. Kiểm thử conversion ở biên xác nhận snapshot và chuyển lịch nguyên tử.
- Tại mốc kiểm thử local ban đầu, chưa có thao tác cloud hay thay đổi adapter, repository, migration hoặc export cloud.

## DB-02 và DB-03 · Kiểm tra trước triển khai DEV

- Người dùng xác nhận qua Firebase Console `nail-thaole-dev` / `nail--dev`, database hiện hữu `(default)`, Singapore `asia-southeast1`, Standard/Native, Spark, realtime bật, scheduled backups tắt, chưa có collection và Rules deny-all. Đã duyệt Rules và hai composite indexes trên database hiện hữu.
- Checkout máy nhà vẫn ở `develop`, HEAD `49a381e`. Đã giữ code và cấu hình DB-01 đến DB-03. `.env.local` có đủ sáu biến, đúng DEV, bị Git ignore và không có biến Firebase override trong shell. Không ghi giá trị xác thực.
- Đã đối chiếu phạm vi của `firebase.json`, `firestore.rules` và `firestore.indexes.json`. So với deny-all được báo cáo, bản Rules local chỉ mở quyền cho UID sở hữu có claim email đã xác minh, trên các đường dẫn cụ thể với validation schema/revision khi ghi. Đã chuẩn bị bản cấu hình tạm cho hai composite indexes và Rules, cùng bản rollback riêng về deny-all. Chín miễn index trường đơn giữ trong repo.
- Lần chạy trước deploy đạt **12/12 Security Rules tests** trên Emulator, **10/10 regression tests**, type-check app/Node, build Vite/PWA với 7 mục precache và `git diff --check`. Build còn cảnh báo Tailwind và kích thước bundle.
- Tại mốc tạm dừng đầu tiên, Firebase CLI `15.38.1` chưa đăng nhập và chưa có thao tác cloud được ghi nhận.

## DB-02 và DB-03 · Tiếp tục trên Firebase DEV

- Xác minh tại checkout `D:\NailWeb\Nail-OrangeUI\Nail-OrangeUI`, branch `develop`, HEAD `49a381e`. Đã rà soát toàn bộ thay đổi chưa commit và giữ bộ thay đổi DB-01 đến DB-03.
- Sau khi người dùng đăng nhập, Firebase CLI `15.38.1` có quyền đọc database, đọc và triển khai Rules, liệt kê và tạo indexes trên `nail--dev`. API xác nhận `(default)` tại `asia-southeast1`, Standard / Firestore Native, free tier bật và realtime bật.
- Trước deploy, Rules active vẫn từ chối toàn bộ và chưa có composite index. Đã lưu bản Rules active ngoài repo tại `%TEMP%/nail-db03-resume-9v9HO2/active-rules.json`. Triển khai một lần bằng cấu hình tạm đã chuẩn bị. Rules active `d9116715-a62f-4c33-aafe-12308a3d8e14` khớp `firestore.rules` sau chuẩn hóa xuống dòng. Chín miễn index trường đơn giữ ở repo.
- Hai composite indexes scope `COLLECTION` đạt **READY** lúc 11:28 ngày 04/12/2026 (UTC+7), gồm `bills` với `customerId ASC, date DESC` và `bookings` với `customerId ASC, date ASC`. Truy vấn `bills` ở lần smoke đầu còn báo đang xây dựng dù API quản trị đã trả `READY`. Sau khi trạng thái đồng bộ, cả hai truy vấn đều qua ở lần chạy lại, với cấu hình cloud đã triển khai.
- Kiểm tra lại trên checkout hiện tại đạt Rules Emulator **12/12**, regression **10/10**, type-check app/Node, build Vite/PWA với 7 mục precache và `git diff --check`. Build còn cảnh báo Tailwind và kích thước bundle.

### Smoke test Firebase DEV · PASS 13/13 ở lần chạy lại

Chạy Firebase Client SDK `13.4.0` với cache RAM, hai tài khoản thử mới và dữ liệu giả. Claim xác minh email được đặt riêng trên tài khoản thử để kiểm tra Rules. Đối chiếu các document bằng Firestore API với quyền quản trị.

| Hạng mục | Kết quả |
| --- | --- |
| Chủ UID đã xác minh | PASS tạo, đọc, cập nhật và xóa đủ sáu nhóm, gồm get/list theo Rules và mốc `internal/dataRevision`. |
| Chưa đăng nhập, email chưa xác minh, UID khác đã xác minh | PASS từ chối đọc và ghi. |
| Truy vấn sai phạm vi, đường dẫn migration, schema, revision | PASS từ chối collection group, list settings, truy cập đường dẫn ngoài phạm vi, dữ liệu lồng sai, revision lỗi, thay trường bất biến và ghi thiếu mốc. |
| Hai composite indexes | PASS lọc theo `customerId`, hóa đơn theo `date` giảm dần và lịch hẹn theo `date` tăng dần. |
| Chuyển lịch | PASS transaction tạo hóa đơn đúng ID, giữ snapshot và xóa lịch nguyên tử. Từ chối tạo hóa đơn chuyển lịch khi không xóa nguồn. |
| Đối chiếu và dọn dữ liệu | PASS đối chiếu bản ghi client với Firestore API. Đã xác nhận dữ liệu giả, mốc revision và tài khoản thử của hai lượt đều được dọn sạch. |

## DB-04 · Data Repository và chuẩn bị DB-05

- Người dùng duyệt DB-04 và chuẩn bị DB-05. Xác minh repository lồng trên `develop`, HEAD `49a381e`, cấu hình local trỏ `nail--dev` và bị Git ignore. Giữ thay đổi DB-01 đến DB-03. Các màn hình nghiệp vụ vẫn lấy dữ liệu từ Local Storage theo luồng hiện tại.
- Repository có hợp đồng TypeScript cho sáu nhóm, converter Firestore, truy vấn theo ngày `Asia/Ho_Chi_Minh`, phân trang, listener và xuất snapshot có kiểm tra mốc. Phiên gắn Firebase Auth cùng app, UID và email đã xác minh. Đăng xuất hoặc chuyển tài khoản đóng repository, hủy listener và chặn kết quả về muộn. Cache RAM chứa dữ liệu đã đọc ở phiên hiện tại.
- Ghi online bằng transaction có server timestamps và phiên bản document. Trả `confirmed` sau phản hồi server. Lần ghi mất xác nhận dùng `outcome-unknown`. Kiểm tra server trước mỗi lần ghi và phân biệt từ chối do revision thay đổi với lỗi quyền thật. Chuyển lịch nguyên tử dùng ID `booking_<bookingId>`. Thao tác danh mục cập nhật thứ tự cùng commit. Đổi/xóa khách kèm lịch dùng `customerId` và mốc thời gian do caller truyền. Đã thử ngưỡng an toàn 8 lịch liên kết mỗi transaction, vượt ngưỡng dừng toàn bộ thao tác.
- **Kiểm thử tự động đạt** Repository **10/10** trên Auth + Firestore Emulator, Security Rules **12/12**, regression **10/10**, type-check ứng dụng và cấu hình Node, build Vite/PWA có 7 mục precache, `git diff --check`. Repository tests bao gồm hai UID, đăng xuất/đổi tài khoản khi có thao tác chờ, hai thiết bị xung đột, chuyển lịch/retry, mạng và quyền truy cập, Local Storage không bị truy cập, các ngưỡng schema và export 105 document qua nhiều trang. Build vẫn có cảnh báo Tailwind và kích thước bundle.
- Tại mốc DB-04, đã đối chiếu kiểu domain với Rules, lập thứ tự tích hợp và quy tắc gắn `customerId` giữ lịch sử. Dữ liệu mặc định có 4 danh mục và tối đa 2 biến thể mỗi dịch vụ. Các ca nghiệm thu Authentication vẫn theo checklist riêng. [Kế hoạch tích hợp DB-05](ROADMAP.md#chuẩn-bị-tích-hợp-db-05)

## DB-05 · Cổng phê duyệt schema và Security Rules

- Người dùng duyệt DB-05 có điều kiện. Xác minh checkout `D:\NailWeb\Nail-OrangeUI\Nail-OrangeUI`, branch `develop`, HEAD `49a381e`, cấu hình local `nail--dev` và Rules v1 đang hoạt động trên DEV khớp repo. Thay đổi DB-01 đến DB-04 được giữ. Chưa có backup được cấp quyền nên đợt này dùng dữ liệu giả hoàn toàn.
- Rules v1 qua ở 6/6/6/20 và từ chối phần tử hợp lệ kế tiếp của từng danh sách. Bản mở rộng riêng trong Emulator vẫn kiểm tra từng dòng và tái hiện lỗi trần 1.000 biểu thức ở hóa đơn 24 dòng. Nguyên mẫu v2 lưu từng mục đã kiểm tra và công bố snapshot nguyên tử, qua 24 dòng hóa đơn, 24 dòng lịch, 16 biến thể và 40 ID danh mục. Đã kiểm tra cách ly UID, khách chưa đăng nhập/email chưa xác minh, từ chối công bố thiếu mục, mục sai/trùng, tổng giả, sửa snapshot đã khóa và chuyển lịch sai snapshot. Chuyển lịch hợp lệ ghi hóa đơn đích và xóa lịch nguồn cùng commit. [Kiến trúc schema v2](ARCHITECTURE.md#db-05--schema-v2-trên-emulator-và-firebase-dev)
- Kiểm thử tự động đạt schema **5/5**, Repository **10/10**, Security Rules **12/12**, regression **10/10**, type-check app/Node, build Vite/PWA và `git diff --check`. Localhost cổng 3000 trả HTTP 200. Build còn cảnh báo Tailwind và kích thước bundle.
- Tại mốc nguyên mẫu, công việc dừng để người dùng duyệt phương án v2. [Thứ tự tích hợp và cách kiểm tra localhost](ROADMAP.md#chuẩn-bị-tích-hợp-db-05)

## DB-05 · Tích hợp v2 trên Emulator

- Người dùng đã duyệt phương án v2 cho Emulator. Checkout `develop` vẫn ở `49a381e`. Bản Rules và cấu hình triển khai của DB-03 được giữ. Tất cả thao tác ứng dụng thử chạy trên `demo-nail-orangeui` loopback với tài khoản và dữ liệu giả. `VITE_DATA_SOURCE=firestore-emulator` chỉ kích hoạt ở Vite dev trên localhost. Local Storage là mặc định và bản build mặc định loại repository thử ra khỏi bundle. Luồng Auth hiện hành dùng địa chỉ Auth Emulator chỉ trong chế độ thử.
- Đã nối dịch vụ, danh mục và thứ tự, cài đặt, hồ sơ khách hàng, hóa đơn, lịch hẹn, doanh thu và JSON export vào repository v2. Chủ UID đã xác minh ghi từng mục đã kiểm tra, sau đó công bố phiên bản và cập nhật revision nguyên tử. Rules khóa snapshot đã công bố, đối chiếu tổng và chiết khấu, kiểm tra tập danh mục và từ chối document con chéo UID. Chuyển lịch giữ snapshot, dùng ID cố định và retry trên cùng hóa đơn. Khách trùng tên phân biệt theo `customerId`, hồ sơ đổi/xóa vẫn giữ lịch sử đã lập.
- **Kiểm thử tự động:** schema nguyên mẫu **5/5**, schema v2 trên Rules ghép **4/4**, Repository v1 **10/10**, Security Rules v1 **12/12**, regression **10/10**, type-check app/Node, build PWA và `git diff --check`. V2 đã thử 24 dòng hóa đơn/lịch, 16 biến thể, 22 danh mục cùng thêm/sắp/đổi tên/xóa, mất mạng và tiếp tục phiên bản đang ghi dở, kiểm tra snapshot và dọn phiên bản không còn tham chiếu. Hai thiết bị chuyển cùng lịch chỉ có một hóa đơn.
- **Chrome localhost:** đã tạo dịch vụ, danh mục, cài đặt, hai khách trùng tên, hóa đơn/lịch 8 dòng, chuyển lịch đến hạn, sửa/xóa hóa đơn, kiểm tra doanh thu, tải JSON đủ sáu nhóm, thử offline rồi lưu lại và đổi UID. Giá trị hai khóa Local Storage mẫu giữ nguyên. Build còn cảnh báo Tailwind và kích thước bundle. [Hướng dẫn nghiệm thu](ROADMAP.md#nghiệm-thu-db-05-trên-localhost)
- **Chi phí và vận hành:** mỗi hóa đơn v2 có thêm manifest và các mục. Báo cáo chỉ đọc header đã xác nhận, danh sách và export đọc chi tiết theo lô. Đã tính theo 650 hóa đơn/tháng, 4 dòng mỗi hóa đơn, hai thiết bị và mức sử dụng free tier. Dọn phiên bản đã có API kiểm tra tham chiếu và tiếp tục theo bộ đếm. Lịch dọn tự động và đồng bộ realtime thuộc phạm vi sau. [Ước tính](ARCHITECTURE.md#db-05--v1-và-v2-ở-25-hóa-đơnngày)
- Tại mốc Emulator, đã tạo bản xem trước Rules ghép v1/v2 để xin duyệt cloud.

## DB-05 · Triển khai và smoke test Firebase DEV

- Người dùng phê duyệt áp dụng schema v2 cùng Rules tương thích v1/v2. Xác minh checkout `D:\NailWeb\Nail-OrangeUI\Nail-OrangeUI`, `develop`, HEAD `49a381e`. Firebase CLI có quyền trên `nail--dev`, database `(default)`, Standard/Native, `asia-southeast1`, free tier bật. Kiểm tra metadata bằng `listCollectionIds` và danh sách user documents với `showMissing` xác nhận database rỗng trước khi tạo dữ liệu thử.
- Triển khai đúng phạm vi `firestore:rules`. Rules active `7b4d8ec8-5616-4f2b-977b-0394275c32e1` khớp bản ghép đã kiểm thử, SHA-256 sau chuẩn hóa xuống dòng `09f7e3653f4dfdda46dcff347224ac1e24adbea8f82283b33a7a78c37452da44`. Hai composite indexes `bills` và `bookings` hiện có đều `READY` và truy vấn v1 thực tế đều qua. Truy vấn v2 dùng index sẵn có.
- Rollback chuẩn bị tại `%TEMP%/nail-db05-dev-9gG6PB/rollback/firebase.json`, chứa đúng Rules v1 đã hoạt động trước lần triển khai (`d9116715-a62f-4c33-aafe-12308a3d8e14`). Khi cần và đã được duyệt, chỉ áp dụng cấu hình đó với `--project nail--dev --only firestore:rules --non-interactive`, rồi đọc lại release và so SHA-256 v1 `1383441cd0624c298a93c0b0bfb5a1613ee647f5668fb5aa0f6bb604bfdaa3ed`. Khôi phục Rules v1 sẽ chặn truy cập v2 và giữ các document đã có.
- **Smoke DEV 12/12.** Kiểm tra quyền, v1, các thao tác hiện có cho sáu nhóm v2, hóa đơn 8 dòng, lịch 9 dòng, 8 biến thể, hai khách trùng tên, từ chối truy cập chéo UID và tài khoản chưa xác minh, khóa snapshot và từ chối tổng giả, chuyển lịch đồng thời/retry, doanh thu và JSON đủ sáu nhóm. Chrome dùng localhost `firestore-dev` xác nhận mất mạng giữ bản nhập, thử lại ghi thành công, hai khóa Local Storage mẫu giữ nguyên từng byte, đăng xuất và UID khác thấy workspace trống.
- Đã xóa **80 document thử còn lại** và **2 tài khoản do đợt này tạo**, đối chiếu tài khoản biến mất và Firestore trở lại rỗng. Các lần xóa chức năng và dọn phiên bản cũ trong smoke đã được kiểm tra riêng trước bước dọn cuối.
- Kiểm tra local đạt Rules ghép v2 **5/5**, schema nguyên mẫu **5/5**, Rules v1 **12/12**, Repository v1 **10/10**, regression **10/10**, type-check app/Node, build PWA và `git diff --check`. Build còn cảnh báo Tailwind và kích thước bundle. [Nghiệm thu localhost dùng Firebase DEV](ROADMAP.md#nghiệm-thu-db-05-với-firebase-dev-từ-localhost)

## DB-05 · Hoàn thành

- Người dùng chấp nhận triển khai Firebase DEV và smoke test **12/12**, đồng thời phê duyệt commit và push `origin/develop`. Checkout đóng giai đoạn bắt đầu từ `49a381e`. Local Storage là nguồn mặc định, chế độ Firestore được chọn rõ ràng trên localhost.
- Kiểm tra lại chỉ đọc xác nhận Rules ghép active vẫn là `7b4d8ec8-5616-4f2b-977b-0394275c32e1`, SHA-256 khớp bản ghép đã kiểm thử. Hai composite indexes vẫn `READY`. Hai tài khoản thử đã vắng mặt trong Auth, hai nhánh UID thử không có dữ liệu và database DEV rỗng tại thời điểm kiểm tra. File và cấu hình rollback ngoài repo gọi đúng Rules v1, khớp cả `firestore.rules` lẫn Ruleset v1 lưu trên DEV. [Hướng dẫn rollback](ROADMAP.md#rollback-db-05-trên-firebase-dev)
- Kiểm tra đóng giai đoạn đạt schema v2 **5/5**, schema nguyên mẫu **5/5**, Rules v1 **12/12**, Repository **10/10**, regression **10/10**, type-check app/Node, build PWA và `git diff --check`. Đối chiếu bản build mặc định xác nhận repository v2 không được đóng vào bundle. Cài sạch lockfile trong thư mục tạm với `npm ci --ignore-scripts` thành công. Audit đầy đủ và runtime đều báo 0 mục tại thời điểm kiểm tra.
- Các giới hạn còn theo dõi gồm lượt đọc khi mở workspace lớn, chi phí ghi theo số dòng và công bố lại thứ tự danh mục, dọn phiên bản bỏ dở/chưa còn tham chiếu bằng thao tác có kiểm tra quyền, và reconnect nhiều thiết bị. Build còn cảnh báo Tailwind và kích thước bundle. Checklist Authentication vẫn được theo dõi riêng.
- Đề xuất **DB-06 · Realtime Synchronization** trên Emulator sau phê duyệt. Dùng một listener theo phạm vi truy vấn và UID, phân trang server, đo reads/listener và kiểm tra đổi UID, reconnect, Strict Mode cùng hai thiết bị. [Roadmap Firestore](ROADMAP.md#3-firestore-và-đồng-bộ)

## DB-06 · Đồng bộ realtime và phân trang trên Emulator

- Chế độ `firestore-emulator` dùng chung listener cho cùng UID và phạm vi truy vấn. Repository ngắt ngay listener và xóa cache phiên khi đăng xuất hoặc đổi UID. Khi mất mạng, các màn hình giữ dữ liệu đã được server xác nhận trong RAM. Ghi vẫn cần server xác nhận và bản đang sửa giữ revision lúc mở để phát hiện chỉnh sửa đồng thời.
- Danh sách hóa đơn và lịch hẹn dùng trang 20 dòng, sắp theo thời điểm và ID document. Trang đầu cập nhật realtime. Các trang đã mở được làm mới khi revision đổi và cursor chỉ tiếp tục trong cùng phạm vi và revision. Dashboard và lịch doanh thu đọc header trong khoảng ngày nghiệp vụ cần thiết. Nhắc hẹn chỉ theo dõi hai ngày nghiệp vụ bao phủ cửa sổ nhắc bù 24 giờ. Tìm theo chuỗi, gợi ý và lịch sử khách tải đủ header theo nhu cầu. JSON export vẫn đọc và đối chiếu đầy đủ cả sáu nhóm.
- Kiểm thử Emulator bắt đầu từ checkout lồng `develop`, HEAD `f682348`. Local Storage là nguồn mặc định. Tại mốc kiểm thử Emulator, Firebase DEV vẫn dùng hành vi DB-05.

### Số document trả về trên Emulator

| Workspace giả, hóa đơn / lịch hẹn | Mở app DB-05 | Mở app DB-06 | Mở danh sách hóa đơn sau Dashboard, DB-05 → DB-06 | Một cập nhật từ thiết bị khác, DB-06 | Snapshot khi reconnect, DB-06 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Nhỏ, 30 / 5 | 38 | 16 | 0 → 21 | 1 | 24 |
| Vừa, 300 / 30 | 333 | 16 | 0 → 21 | 1 | 24 |
| Lớn, 1.800 / 180 | 1.983 | 16 | 0 → 21 | 1 | 24 |

- Kịch bản cố định 13 hóa đơn thuộc cửa sổ Dashboard, 2 lịch trong cửa sổ nhắc và 1 document cài đặt. DB-05 đã tải toàn bộ header trước khi chuyển màn hình và cần tải lại workspace để thấy thay đổi từ thiết bị khác. DB-06 có 3 listener đang hoạt động trong kịch bản chuyển màn hình và reconnect, trang đầu nhận thêm 1 document để xác định còn trang, và cột cập nhật đếm document mới hoặc đổi trong snapshot.
- Các số đo là document Emulator trả về cấp SDK, gồm toàn bộ snapshot trong cột reconnect. Hóa đơn thực tế phụ thuộc chi phí query, index, Security Rules và reconnect. Với cache RAM, Firebase có thể tính lại truy vấn khi listener kết nối lại. [Định giá Firestore](https://firebase.google.com/docs/firestore/pricing)

### Giới hạn và nghiệm thu

- Lượt tải đầu khi tìm theo chuỗi hoặc mở lịch sử khách tăng theo số header. Export đầy đủ tải cả chi tiết. Khi đã mở nhiều trang, revision toàn workspace có thể khiến danh sách đọc lại phần đang mở sau một thay đổi ở nhóm khác. Cập nhật liên tục có thể làm truy vấn lịch sử cần thử lại khi revision đổi trong lúc đọc.
- Kiểm thử đạt schema v2 và Rules ghép **9/9**, schema nguyên mẫu **5/5**, Security Rules v1 **12/12**, Repository **10/10**, regression **10/10**, type-check ứng dụng và cấu hình Node, build PWA với 7 mục precache và `git diff --check`. Build vẫn báo cảnh báo Tailwind và kích thước bundle.
- Chrome localhost kiểm tra hai phiên độc lập cùng UID, đổi sang UID khác, tạo/sửa/xóa từ thiết bị khác, mất mạng và reconnect, phân trang, tìm ngoài trang đầu, doanh thu tháng lịch sử, danh sách lọc theo ngày nghiệp vụ và giữ dữ liệu Local Storage.
- Để nghiệm thu trên PowerShell, dùng JDK 21 và chạy `npm.cmd run emulators:v2`. Trong Terminal thứ hai, chạy `$env:VITE_DATA_SOURCE = 'firestore-emulator'` rồi `npm.cmd run dev -- --port 3002 --strictPort --bypass-lock`. Mở `http://localhost:3002` với hai phiên trình duyệt độc lập và tài khoản Emulator đã xác minh email.
### Nghiệm thu Firebase DEV và đóng DB-06

- Người dùng chấp nhận kết quả Emulator và duyệt nghiệm thu tiếp trên `nail--dev`. Chế độ localhost `firestore-dev` dùng chung đường đọc realtime với `firestore-emulator`. Firebase DEV `(default)` là Firestore Native Standard tại `asia-southeast1`. Rules ghép v1/v2 active vẫn là `7b4d8ec8-5616-4f2b-977b-0394275c32e1`, khớp từng nội dung sau chuẩn hóa xuống dòng với bản ghép từ repo. Hai composite index sẵn có đều `READY`. Các truy vấn mới đã chạy thành công với Rules và indexes hiện tại.
- Hai phiên Chrome độc lập cùng UID thấy thao tác tạo, sửa và xóa trên DEV. Kiểm tra đạt phân trang theo thời điểm trùng nhau, tìm ngoài trang đầu, lịch sử khách theo ID, tổng doanh thu sau giảm giá, JSON export đầy đủ sáu nhóm, xung đột revision, giữ bản nhập offline và retry chỉ ghi một lần. Phiên đổi UID sau đăng xuất chỉ thấy workspace mới. Dữ liệu Local Storage mẫu giữ nguyên. Firestore đã được xác nhận rỗng trước khi tạo dữ liệu giả. Đã dọn các lượt chạy thử và đối chiếu riêng hai tài khoản thử cùng 88 document còn lại của lượt đạt. Sau khi dọn, hai tài khoản đã vắng mặt và database trở lại rỗng.
- SDK trên DEV ghi nhận **5 document** khi mở Dashboard và **21 document** cho trang hóa đơn đầu tiên, với **3 listener** hoạt động. Truy vấn cursor trả **20 + 5 hóa đơn** với ID duy nhất. Đây là số document quan sát trên SDK. Chi phí Firebase còn phụ thuộc index, Rules, reconnect và truy vấn rỗng. [Định giá Firestore](https://firebase.google.com/docs/firestore/pricing)
- **Mở lại PWA lúc offline trên Chrome:** với phiên đăng nhập được ghi nhớ và còn hợp lệ, sau khi đóng hoàn toàn tiến trình Chrome, Workbox mở được app shell từ precache. Firestore hết dữ liệu RAM và ứng dụng hiển thị yêu cầu kết nối để tải dữ liệu. Khi có mạng, ứng dụng tải lại dữ liệu đã xác nhận. Phiên đang chạy có thể xem kết quả đã tải trong RAM. App chưa có cache Firestore lâu bền hoặc hàng đợi ghi offline bền vững.
- Kiểm tra đóng giai đoạn đạt regression **10/10**, Repository **10/10**, Security Rules v1 **12/12**, schema nguyên mẫu **5/5**, schema v2 và Rules ghép **9/9**, type-check app và Node, build PWA mặc định với **7 mục precache** và `git diff --check`. Bản build mặc định không đóng gói repository Firestore v2. Build vẫn báo cảnh báo Tailwind và kích thước bundle. Đã rà soát danh sách file và nội dung thay đổi để loại credential, file môi trường, backup và dữ liệu khách hàng khỏi commit.
- Local Storage vẫn là nguồn mặc định. DB-07 theo [ROADMAP](ROADMAP.md#3-firestore-và-đồng-bộ) tập trung vào các vòng đời offline còn lại, gồm Safari/iOS PWA vào nền hoặc khởi động lại, hết hạn phiên và mất mạng giữa lúc ghi. IndexedDB và hàng đợi ghi bền vững cần quyết định riêng. DB-07 chờ phê duyệt.

## DB-07 · Offline Support trên localhost và Emulator

Ngày **10/12/2026**, người dùng duyệt phạm vi cache RAM, bản nháp trong phiên, kiểm tra kết nối/phiên, đối chiếu kết quả ghi, xung đột revision và cách ly UID. Fast-forward sạch trên `develop` từ `b113ae3` lên `1ed0d9bb89a1cbb4926633c063993012d5dead4b`, khớp `origin/develop`. Hash của `.env.local` giữ nguyên qua lần đồng bộ. Dùng Node 24.23.0, npm 11.21.3, JDK 21 và Firebase CLI 15.38.1. `npm ci --strict-allow-scripts` khôi phục đủ dependency theo lockfile, `npm ls --depth=0` sạch.

### Hành vi đã triển khai

- Workbox phục vụ app shell. Workspace cloud chỉ hiển thị snapshot đã được server xác nhận trong RAM của phiên. Cờ cache ở listener và lần đọc mốc từ server giúp phân biệt dữ liệu đã tải với phạm vi cần có mạng để tải. Sự kiện mạng và foreground kích hoạt kiểm tra, còn kết quả từ Firebase quyết định trạng thái kết nối. Các listener nghiệp vụ tiếp tục dùng chung theo truy vấn và UID.
- Form và lần lưu đang chờ sống trong RAM. Khi làm mới token tạm thất bại sau khi token hết hạn, ẩn workspace và chặn lệnh mới. Chỉ mở lại bản nháp sau khi xác minh đúng phiên. Đăng xuất, đổi tài khoản hoặc mất quyền xác minh đóng workspace và bỏ callback cũ. Cảnh báo khi đăng xuất hoặc tải lại trang bằng cơ chế trình duyệt hỗ trợ.
- Mỗi lần lưu giữ nội dung, ID, mã thao tác và revision/định danh gốc. Retry đối chiếu server trước khi tiếp tục manifest hoặc công bố. Tại phiên bản đã công bố, dùng dấu thao tác, ID tạo hoặc manifest đã khóa để xác nhận. Với thao tác xóa đã mất phản hồi hoặc lần sửa bị thay dấu mà không còn chứng cứ, giữ trạng thái chưa rõ. Thử lại dùng chính lần lưu trước. Xung đột giữ bản nháp và có thể xem giá trị hiện hành trên server trước khi mở lại bản ghi. Chuyển lịch vẫn ghi hóa đơn ID cố định và xóa lịch trong cùng transaction.

### Kiểm thử và đối chiếu dữ liệu

| Nhóm | Kết quả |
| --- | --- |
| Tự động | Regression **10/10**, Repository v1 **10/10**, schema nguyên mẫu **5/5**, Security Rules v1 **12/12**, schema v2 và Rules ghép **13/13**. Type-check app và Node, build PWA và `git diff --check` qua. |
| Emulator v2 | Kiểm tra nhiều lần retry, xung đột revision, bản ghi xóa rồi tạo lại, mất bằng chứng sau khi bản khác ghi tiếp, chuyển lịch nguyên tử và đổi UID trong lúc đọc, ghi, xuất. Listener cùng phạm vi được tái sử dụng xuyên reconnect. Tập báo cáo và số bản ghi vẫn khớp. |
| Chrome headless | Chặn Firebase khi `navigator.onLine` vẫn đúng, chặn phản hồi của lượt commit đã được Emulator xác nhận, kiểm tra retry giữ một bản ghi/revision, xung đột với bản server, hết hạn phiên và phục hồi nháp, cảnh báo tải lại/đăng xuất, đổi UID và giữ nguyên 7 khóa legacy. Cắt mạng sau khi đã ghi dòng đầu của hóa đơn cho thấy dashboard chưa có doanh thu của hóa đơn đó. Thử lại công bố đúng một hóa đơn hai dòng, tổng 140.002 VND. Bản PWA mặc định mở được màn hình đăng nhập offline. |
| WebKit mô phỏng trên Windows | Đạt cùng nhóm ca Chrome. Ca reconnect có thể cần thử lại sau khi SDK nối được Firebase. Các lần chưa xác nhận tiếp tục giữ lượt lưu cũ. Mở lại app shell offline với service worker đã cài cũng đạt. |
| Safari/iPhone thật | Chờ nghiệm thu thiết bị với origin HTTPS thử riêng. |

### Tệp thay đổi

- Workspace và giao diện nghiệp vụ gồm `App.tsx`, `components/CloudApp.tsx`, `components/BillEditor.tsx`, `components/CustomerList.tsx` và `components/ServiceManager.tsx`.
- Phiên và theo dõi bản nháp gồm `components/AuthGate.tsx`, `lib/auth.ts` và `hooks/useSessionDraft.ts`.
- Kết nối, retry và repository gồm `hooks/useCloudWorkspace.ts`, `hooks/useRealtimeWorkspace.ts`, `lib/data/firestoreRepositoryV2.ts` và `tests/schema/firestoreV2.test.ts`.
- Biên bản nghiệm thu nằm trong `docs/PROGRESS.md`. Các thay đổi đang ở working tree, chờ nghiệm thu DB-07 trước khi commit hoặc push. Kiểm thử nghiệp vụ của đợt này chỉ dùng dữ liệu giả trên Emulator.

### PWA và nghiệm thu iPhone

- Service worker khai báo 7 mục precache, gồm icon 512×512 được liệt kê hai lần, tương ứng 6 URL riêng. Icon 192×192 trong manifest chưa có. Các lớp giao diện cần Tailwind CDN ở lần tải không có cache trình duyệt. Khi chặn CDN, app shell vẫn tải nhưng giao diện mất định dạng Tailwind. Các lỗi asset/CDN thuộc baseline. Bản build mặc định vẫn chọn Local Storage và không chứa repository Firestore v2.
- Đề xuất origin HTTPS trên mạng thử riêng với chứng chỉ CA cục bộ được iPhone tin cậy. Dùng cấu hình thử tách riêng, giới hạn hostname và project `demo-nail-orangeui`, phục vụ app shell và đưa kết nối Auth/Firestore Emulator qua HTTPS trên máy thử. Cần duyệt bổ sung cấu hình build, điểm kết nối Emulator dành cho HTTPS và sửa asset/CDN trước khi thực hiện. Giữ môi trường thử ngoài public preview và Production.
- Trên iPhone, kiểm tra Safari và app được thêm vào Home Screen. Cài online, xác minh icon và app shell, rồi thử chế độ máy bay sau khi đã tải dữ liệu và khi khởi động lạnh. Tạo nháp, chuyển nền rồi quay lại, mô phỏng hết hạn phiên, khôi phục mạng và kiểm tra một lần lưu duy nhất. Thử buộc đóng, cập nhật service worker, đổi sang UID khác khi đang lưu hoặc xuất, chuyển lịch và đối chiếu doanh thu với Chrome dùng cùng UID. Ghi phiên bản iOS, trạng thái phiên ghi nhớ, số bản ghi, revision và kết quả ở từng bước.
- Giới hạn theo thiết kế. Nháp và thông tin đối chiếu mất khi tiến trình bị giải phóng. Safari/iOS có thể bỏ qua cảnh báo tải lại. Các lần ghi chưa rõ mà schema hiện tại thiếu bằng chứng cần đối chiếu thủ công. Lưu nháp qua restart, biên nhận thao tác lâu dài và thay đổi cache PWA cần duyệt riêng.

## DB-07 · Hoàn thiện PWA sau nghiệm thu có điều kiện

Giữ baseline `develop` tại `1ed0d9bb89a1cbb4926633c063993012d5dead4b` và các thay đổi DB-07 trong working tree. Nguồn mặc định vẫn là Local Storage. Phạm vi bổ sung gồm tài nguyên PWA và bản nghiệm thu iPhone dùng Emulator.

- Tailwind **3.4.19** được biên dịch qua PostCSS và Autoprefixer. Palette, shadow, radius và breakpoint hiện hành được giữ. Các lớp động cho theme, trạng thái và kích thước lưu dưới dạng tên lớp đầy đủ trong các file Tailwind quét. Noto Sans Variable được đóng gói tại chỗ, gồm bộ ký tự tiếng Việt. App shell và cửa sổ in lấy CSS/font từ build hoặc cache. Đã bỏ CDN Tailwind, Google Fonts và import map CDN dư.
- Manifest dùng logo 192×192 mới, logo 512×512 hiện có và bản 512×512 maskable chừa biên để giữ nội dung logo. Workbox khai báo **16 URL riêng** cho build mặc định, gồm CSS và WOFF2. Build iPhone có thêm chunk cloud nên có **17 URL riêng**. Worker mới chờ các client cũ đóng trước khi thay bộ asset. Cách này giữ trang cũ cùng phiên bản CSS/JS và tránh reload tự động khi còn nháp.
- Mode `iphone-emulator` xuất `dist-iphone/`, chỉ chấp nhận origin HTTPS IPv4 nội bộ đã cấu hình và proxy Auth/Firestore về Emulator loopback. Chính sách CSP giới hạn tài nguyên và kết nối vào origin thử, gồm chặn ảnh kiểm tra mạng bên ngoài của SDK. Kiểm tra bundle iPhone không chứa API key, Sender ID hay App ID của Firebase DEV. Các lệnh Windows, quy tắc tường lửa, chứng chỉ iPhone, cài/gỡ PWA và checklist thiết bị nằm trong [Hướng dẫn nghiệm thu iPhone](IPHONE_PWA_TEST.md).

| Kiểm thử | Kết quả |
| --- | --- |
| Tự động | Regression **10/10**, Repository **10/10**, schema **5/5**, Security Rules **12/12**, schema v2/Rules ghép **13/13**. Type-check app và Node, build mặc định và build iPhone, `git diff --check` qua. Audit đầy đủ và runtime đều 0 mục. Lockfile giữ các phiên bản đã có và các gói mới không yêu cầu install script. |
| Chrome và WebKit mô phỏng | Đạt DB-07 với lỗi mạng được chèn trước ghi, giữa các dòng và sau commit. Đã kiểm tra khởi động lại tiến trình offline sau khi precache, font tiếng Việt và bố cục ở 390 px, icon đúng kích thước, giữ nguyên 7 khóa legacy và bật worker mới sau khi client cũ đóng. Trong ca cập nhật, URL asset cũ bị gỡ phía máy chủ và trang cũ vẫn dùng bộ CSS/JS đã cache. |
| HTTPS thử trên Windows | Xác minh TLS bằng CA thử, đăng nhập và ghi Auth/Firestore qua proxy loopback bằng Chrome, cắt mạng rồi kiểm chứng thao tác in nhận đúng nội dung, CSS và font từ cache. Chưa thử máy in vật lý. |
| Safari/iPhone thật | Chờ người dùng nghiệm thu. Cache trình duyệt và RAM phụ thuộc vòng đời iOS. Bản build vẫn báo cảnh báo kích thước JS. |

**Tệp bổ sung hoặc sửa trong lượt này.** `.gitignore`, `App.tsx`, `components/BillViewModal.tsx`, `hooks/useCloudWorkspace.ts`, `index.html`, `index.css`, `lib/auth.ts`, `lib/firebase.ts`, `lib/firestore.ts`, `package.json`, `package-lock.json`, `postcss.config.js`, `tailwind.config.js`, `vite-env.d.ts`, `vite.config.ts`, `public/pwa-192x192.png`, `public/pwa-maskable-512x512.png`, `public/noto-sans-LICENSE.txt`, `docs/IPHONE_PWA_TEST.md` và `docs/PROGRESS.md`. Các thay đổi chờ nghiệm thu trên iPhone trong working tree.

## UI bổ sung · Âm lịch trong biểu đồ doanh thu

- Thêm ngày âm dưới ngày dương và công tắc **Âm lịch** căn phải dưới điều hướng tháng. Công tắc bật mặc định và lưu theo trình duyệt/origin tại `nailSpa:ui:revenueLunarCalendar`. Ngày thường chỉ hiện số ngày. Mùng 1 hiện `1/tháng`, với thông tin tháng nhuận trong nhãn trợ năng.
- Chuyển đổi ngày dân sự của ô lịch tại UTC+7 bằng `@lichta/core@3.0.1`, theo thuật toán Hồ Ngọc Đức. Phép tính nằm trong trình duyệt và dùng được offline. Tổng doanh thu, ngày chọn hóa đơn, truy vấn và schema Firestore giữ nguyên. Đây là tính năng UI độc lập với DB-07. [Tài liệu thuật toán](https://github.com/zeforc/lichta/blob/main/docs/ALGORITHM.md)
- Regression **13/13**, gồm giao tháng/năm dương, ranh giới tháng 6 nhuận năm 2025 và Tết Việt Nam. Type-check app và Node, build PWA, `git diff --check` và audit đầy đủ/runtime đều đạt. Dependency mới không có install script.
- Chrome ở 1280 px và WebKit mô phỏng ở 390 px đạt các ca mặc định bật, hiển thị Tết `1/1`, tắt qua bàn phím, nhớ sau tải lại và bật lại khi offline. Safari/iPhone thật chưa kiểm thử tính năng này.
- Nghiệm thu tại `http://127.0.0.1:3002/` bằng tài khoản Emulator hiện có. Tính năng đang ở working tree để người dùng kiểm tra trước khi commit, push hoặc triển khai.

## DB-07 · PWA Auto Update có bảo vệ nghiệp vụ

- Trước khi sửa, HTTPS trả bundle âm lịch `index-Do8B0N3y.js`, scope `/`, 17 mục precache khớp asset và `Cache-Control: no-cache` cho HTML và worker. Mã đăng ký chỉ gọi `register()` lúc tải trang, không yêu cầu `update()` hay gửi thông điệp kích hoạt. Đã tái hiện trên Chrome và WebKit bằng hai bản cũ thực tế: bản server mới đã có, worker mới ở `waiting`, worker active tiếp tục phục vụ app shell cũ. Trạng thái worker của iPhone thực tế chưa được quan sát trực tiếp.
- Đăng ký cùng scope với `updateViaCache: 'none'`. Kiểm tra lúc khởi động, foreground, reconnect và mỗi 5 phút khi hoạt động. Worker đợi tất cả cửa sổ đồng ý và khóa thao tác ngắn trước khi gọi `skipWaiting()`. Bản nháp, lượt ghi, retry, revision conflict và kết quả chưa rõ giữ bản hiện tại. Đổi controller rồi mới reload một lần theo build ID, sau đó hiện toast. Cơ chế tiếp tục dùng Workbox để mở app shell offline. Vite Preview dùng cache kiểm tra lại cho HTML/worker và immutable cho asset có hash.
- Chrome và WebKit mô phỏng đã qua ca A → B khi mở lại và khi app đang chạy, mất mạng/lỗi tải asset, reconnect, chu kỳ timer mô phỏng, hai tab có nháp hóa đơn và lịch hẹn, transaction thật đang chờ phản hồi từ Emulator, giữ phiên đăng nhập ghi nhớ, bảy khóa legacy, một lần reload và mở app shell mới offline. Regression **16/16**, type-check app/Node và build cả hai chế độ đạt. Không chạy lại bộ Rules/Repository độc lập trong đợt này để tránh dùng chung cổng với Emulator đang phục vụ iPhone.
- HTTPS thử trên mạng nội bộ đã phục vụ build `mxhb5pz6-a1d933`, bundle `index-NkgOR979.js`, 16 mục precache và coordinator theo build. Hồ sơ Chrome mới xác nhận đúng scope, worker active và header cache. Giữ bundle cũ cho các cửa sổ đang mở. Build vẫn có cảnh báo kích thước bundle.
- Safari/PWA trên iPhone thật chờ người dùng nghiệm thu. Lần đầu chuyển từ bản chưa có giao thức điều phối, lưu và xử lý xong nghiệp vụ rồi đóng các cửa sổ cũ cùng origin một lần. Những lần sau tự cập nhật khi các cửa sổ phản hồi an toàn. [Checklist iPhone](IPHONE_PWA_TEST.md#4-checklist-nghiệm-thu-trên-thiết-bị-thật)

### Chẩn đoán Standalone khi chỉ có Windows và iPhone

- Người dùng xác nhận Safari trên iPhone thấy âm lịch, trong khi icon Home Screen vẫn mở bản cũ sau khi đóng tác vụ. Safari và Home Screen web app có vùng dữ liệu riêng. Chưa có quan sát worker của icon trên iPhone để xác nhận nó chưa tải, cài thất bại hay đang chờ.
- HTTPS Emulator bổ sung log vòng đời và request asset tại `/__nail_pwa_lab.json`. Có thể quan sát request `sw.js`, lần cài và lần kích hoạt từ máy chủ dù bundle cũ vẫn mở. Log giới hạn 200 dòng trong RAM, không ghi UID, nội dung nghiệp vụ hay cookie. Điều kiện an toàn Auto Update, scope, manifest và dữ liệu dùng thử giữ nguyên.
- Build `mxhc0dxc-bf131c` đang chạy tại HTTPS iPhone. Chrome thử ghi đủ `install-start`, `installed`, `activate-start`, `controller-seen`; 16 mục precache, type-check app/Node, build iPhone và regression **16/16** đạt. Chờ một lượt mở icon có ghi giờ trên iPhone thật. [Hướng dẫn Windows và iPhone](IPHONE_PWA_TEST.md#nghiệm-thu-trên-windows-và-iphone-khi-không-có-mac)

### Giao diện · Bai Jamjuree

- Đặt Bai Jamjuree làm font sans toàn cục. Tailwind, body, form, biểu đồ và nội dung in kế thừa cùng font. Dùng `@fontsource/bai-jamjuree@5.3.1`, 16 tệp WOFF2 cho bốn weight 400/500/600/700 và các bộ ký tự, gồm tiếng Việt. Giữ kích thước chữ và quy tắc bố cục hiện có. Kèm giấy phép OFL.
- Chrome desktop 1280 px và WebKit mô phỏng 390 px đã kiểm tra dấu tiếng Việt ở cả bốn weight, login shell khi offline, Dashboard và lịch doanh thu sau đăng nhập, cùng bề rộng trang. Chrome qua HTTPS xác nhận popup in hóa đơn dùng Bai Jamjuree lúc offline. Regression **16/16**, type-check app/Node, build mặc định và build iPhone, audit đầy đủ/runtime và `git diff --check` đạt.
- HTTPS iPhone đang phục vụ build `mxhd1946-0339e8`. Xác minh đủ 16 file font hợp lệ trong Workbox precache và worker mới kích hoạt trong hồ sơ Chrome thử. Giữ cơ chế Auto Update và bản cũ cho client còn đang mở. Safari/PWA iPhone thật chờ nghiệm thu.

## UI-01 · Deep Red & Cream Design System · 10/12/2026

Triển khai trên `develop` tại `1ed0d9bb89a1cbb4926633c063993012d5dead4b`, cùng các thay đổi chưa commit của DB-07, âm lịch và Bai Jamjuree. Bảng màu dùng chung chạy tại `http://127.0.0.1:3002/` với Firebase Emulator. Bản build mặc định tiếp tục dùng Local Storage. UI-01 chờ nghiệm thu trước khi commit, push hoặc triển khai.

### Design tokens và giao diện

- Màu thương hiệu gồm `primary` #850C0E, `primary-dark` #610709, `primary-accent` #A52228, `primary-light` #F5DCDC và `on-primary` #FFF9F2. Nền gồm `background` #FFF9F2, `surface` #FFFCF8 và `surface-secondary` #F5EAE2. Chữ gồm `text-primary` #30201F, `text-secondary` #796B66 và `border` #E8D9D2 cho đường viền.
- Token ngữ nghĩa bao phủ chữ và icon, đường phân cách, viền điều khiển, hover, pressed, focus, selected, disabled, success, warning, error, info, overlay và bảng màu biểu đồ. Các nền nhuộm màu dùng `text-muted-strong` khi chữ phụ cần thêm tương phản. Màu huy chương thứ hạng là một phần của minh họa. Mẫu hóa đơn giữ nguyên ID hiện có và dùng các màu riêng theo mẫu.
- Token nền tảng gồm radius 8, 12, 16, 20, 24, 32 px và `full`, bốn bóng mềm, gradient đỏ thương hiệu và gradient nền kem. Giao diện đầu trang và thanh điều hướng dùng token nền trong mờ, độ nhòe, viền sáng và bóng cho hiệu ứng hiện có. Transition 150/200/300 ms dùng easing chung. Chế độ giảm chuyển động tắt transition, bounce, pulse và animation biểu đồ.
- Áp dụng cho đăng nhập, đăng ký, đặt lại mật khẩu, tài khoản, Tổng quan, biểu đồ, lịch doanh thu và âm lịch, danh sách và chi tiết hóa đơn, trình soạn hóa đơn/lịch hẹn, dịch vụ, khách hàng, lịch sử khách, cài đặt, hộp thoại và thông báo. Trạng thái đang tải, trống, lỗi và mất kết nối dùng các màu theo ngữ nghĩa. Bai Jamjuree và metadata nhận diện PWA được giữ nguyên.

**Tệp UI-01.** `styles/theme.css`, `index.css`, `tailwind.config.js`, `App.tsx`, `components/AuthGate.tsx`, `components/Dashboard.tsx`, `components/RevenueCalendar.tsx`, `components/BillEditor.tsx`, `components/BillList.tsx`, `components/BillViewModal.tsx`, `components/CustomerList.tsx`, `components/CustomerHistoryModal.tsx`, `components/ServiceManager.tsx` và `docs/PROGRESS.md`. Các tệp DB-07, Auth/Firebase, schema/Rules, cấu hình môi trường và service worker trong working tree thuộc các đợt trước.

### Kiểm thử và ảnh nghiệm thu

| Kiểm tra | Kết quả |
| --- | --- |
| Regression và build | `npm test` 16/16, type-check app và Node, production build PWA, `git diff --check` đạt. Build đóng gói 1 CSS và 16 WOFF2 trong precache. Vite vẫn cảnh báo bundle JS vượt 500 kB. |
| Chrome desktop và WebKit mô phỏng mobile | Kiểm tra 10 giao diện chính ở 1280×900 và 390×844, đúng font, không phát hiện tràn ngang hay lỗi runtime trong các luồng thử. Kiểm tra focus bằng Tab, hover nút chính, đăng ký/đặt lại mật khẩu, giảm chuyển động, công tắc âm lịch, màu lỗi đăng nhập và màu mất kết nối Emulator. Bảy khóa Local Storage legacy giữ nguyên giá trị giả trong hồ sơ thử. |
| Offline | Chrome và WebKit mở app shell đăng nhập khi ngắt mạng sau precache. CSS Deep Red–Cream và Bai Jamjuree tiếng Việt tải được từ cache. |
| Tương phản | 19 cặp token đại diện đạt ngưỡng WCAG AA tương ứng. Chữ trên nền nút chính 9,77:1, chữ phụ trên nền kem 4,89:1, chữ phụ đậm trên nền chọn 5,11:1, viền điều khiển trên surface 4,30:1. |
| Safari/iPhone thật | Chưa kiểm thử trên thiết bị. HTTPS iPhone đang chạy build tiếp nhận từ đợt trước. |

Ảnh mẫu đăng nhập và Tổng quan đã được lưu trong [bộ ảnh bàn giao](review/README.md). Dòng cảnh báo dưới ảnh do Firebase Authentication Emulator hiển thị.

**Đề xuất UI-02.** Sau khi UI-01 được nghiệm thu, thử Liquid Glass trước ở thanh điều hướng và menu cài đặt. Dùng chung các token đã có, chuẩn bị nền đặc khi trình duyệt không hỗ trợ `backdrop-filter`, sau đó kiểm thử tương phản trên nội dung cuộn và độ mượt trên Safari/iPhone thật trước khi áp dụng rộng hơn.

## Project Skill · nail-design-system · 10/12/2026

- Tạo [skill cấp repository](../.agents/skills/nail-design-system/SKILL.md) trên `develop` và thêm một dòng dẫn trong [AGENTS.md](../AGENTS.md). Skill định hướng Deep Red – Cream Liquid Glass và Bai Jamjuree theo source UI-01, hướng dẫn 32 component, quy trình nghiệm thu ở sáu chiều rộng và các ranh giới bảo vệ nghiệp vụ/PWA.
- Skill gồm `SKILL.md`, `agents/openai.yaml` và 11 reference. Các tài liệu phân biệt token có trong source với các cấp kính đề xuất cho công việc được duyệt về sau. Các điểm cần xác minh khi triển khai UI liên quan gồm safe area của thanh nav, giới hạn zoom và quản lý focus ở các popup riêng.
- `quick_validate.py` của skill-creator, kiểm tra hai YAML, 50 liên kết tương đối, 11 màu gốc khớp CSS và rà mẫu dữ liệu nhạy cảm đều đạt. Codex App Server nhận diện `nail-design-system` ở scope `repo`, `enabled: true`, đọc được metadata và trả về danh sách lỗi rỗng. Có thể gọi bằng `$nail-design-system`. Tự chọn skill được bật cho các task có mô tả khớp.
- Bốn skill bổ trợ được nêu trong yêu cầu chưa xuất hiện dưới các tên tương ứng trong danh sách cục bộ. Hướng dẫn phối hợp áp dụng khi chúng có sẵn. Thay đổi trong lượt này thuộc tài liệu và metadata skill, giữ nguyên source ứng dụng và trạng thái nghiệm thu UI-01/UI-02. Chờ nghiệm thu trước khi commit, push hoặc triển khai.

## Công cụ chuẩn bị Layout Redesign

Người dùng nghiệm thu task tạo `nail-design-system`. Đã cài bốn skill bổ trợ ở cấp repo dưới `.agents/skills/` từ checkout Git được ghim. Các lượt Layout Redesign được duyệt có thể đổi bố cục và cấu trúc trình bày theo phân cấp mới. `nail-design-system` quyết định thương hiệu và tiêu chuẩn UI, các skill bổ trợ hỗ trợ theo vai trò đã ghi trong skill và AGENTS.md.

| Skill | Nguồn và commit | Thư mục repo |
| --- | --- | --- |
| `$frontend-skill` | [OpenAI](https://github.com/openai/skills/tree/82d2c5b44ac234ec0f204f647562a4349d90ef43/skills/.curated/frontend-skill) · `82d2c5b44ac234ec0f204f647562a4349d90ef43` | `frontend-skill/` |
| `$ui-ux-pro-max` | [nextlevelbuilder](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/tree/95b29e8302d486bb41278b3e0d3602637d7e059a/.claude/skills/ui-ux-pro-max) · `95b29e8302d486bb41278b3e0d3602637d7e059a` | `ui-ux-pro-max/` |
| `$vercel-react-best-practices` | [Vercel Labs](https://github.com/vercel-labs/agent-skills/tree/5a37a6329fbad3666c3207392a6a7c0110e92efb/skills/react-best-practices) · `5a37a6329fbad3666c3207392a6a7c0110e92efb`, metadata 1.0.0 | `vercel-react-best-practices/` |
| `$playwright` | [OpenAI curated](https://github.com/openai/skills/tree/49f948faa9258a0c61caceaf225e179651397431/skills/.curated/playwright) · `49f948faa9258a0c61caceaf225e179651397431` | `playwright/` |

- OpenAI đã gỡ Frontend Skill khỏi danh mục chính tại [commit gỡ](https://github.com/openai/skills/commit/11c643813b4645ca9f25d49ca180697732e0141a). Bản ghim giữ nguyên nội dung upstream trước khi gỡ. Skill Playwright dùng CLI từ Microsoft. Wrapper upstream dùng Bash, đã kiểm tra lệnh tương ứng từ PowerShell với CLI 0.1.25.
- Đối chiếu file với nguồn và xác nhận Git có thể đồng bộ các file skill. Giữ giấy phép đi kèm, bổ sung bản LICENSE của repo upstream vào thư mục UI/UX Pro Max. Codex App Server nhận diện cả bốn skill ở scope repo, đều bật và trả danh sách lỗi rỗng. Tra cứu UX bằng Python và mở Chrome/lấy snapshot bằng Playwright CLI đều đạt trong lượt smoke test.
- Người dùng đã nghiệm thu bộ công cụ và duyệt commit riêng skill cùng tài liệu. Các đợt DB-07 và UI-01 có thay đổi riêng đang ở working tree. Push cần bảo đảm nhánh develop không kích hoạt Vercel Preview theo yêu cầu của lượt nghiệm thu.

## UI-02 · Layout Redesign Planning

- Đã audit UI-01 bằng Chrome và WebKit mô phỏng ở sáu chiều rộng, đối chiếu các component và trạng thái còn lại qua source. Các điểm ưu tiên gồm thanh cố định và safe area, phân cấp Tổng quan, khả năng quét danh sách và vùng lưu trong form trên iPhone.
- [Kế hoạch UI-02](UI-02_LAYOUT_REDESIGN_PLAN.md) nêu vấn đề, phương án và tiêu chí theo từng màn hình. Đề xuất duyệt App shell, Tổng quan, danh sách và form Hóa đơn làm nhóm mẫu. Safari/PWA trên iPhone thật nằm trong cổng nghiệm thu UI-02.
- Tài liệu kế hoạch ở working tree, chờ người dùng duyệt trước khi triển khai.

## UI-02 · Đợt 1 · Bố cục App Shell, Tổng quan, danh sách và form Hóa đơn

- App Shell dùng điều hướng trái ở màn hình rộng và thanh dưới ổn định trên mobile. Header cuộn cùng nội dung. Đã dành safe area và khoảng cuối trang cho thanh dưới, cho phép zoom, dùng trạng thái điều hướng có ngữ nghĩa và chuyển thông báo cloud vào luồng đọc của workspace.
- Tổng quan đưa doanh thu hôm nay và nút Tạo hóa đơn vào một khối, gộp số liệu tuần và tháng, để biểu đồ bảy ngày và lối vào lịch doanh thu xuất hiện sớm hơn. Danh sách Hóa đơn dùng hàng phẳng theo ngày, dành chỗ cho tên khách, ngày và số tiền. Hành động sửa/xóa nằm trong vùng mở rộng theo hóa đơn. Ô ngày vẫn dùng picker native và hiển thị trạng thái lọc bằng tiếng Việt.
- Form dùng chung một bộ điều khiển dịch vụ theo mọi viewport, thu gọn nhóm khách/ngày/giờ và tách thanh toán. Mobile có thanh tổng tiền/lưu gần đáy, điều hướng chính nhường chỗ trong lúc sửa. Thanh lưu về luồng cuộn khi phát hiện bàn phím làm giảm chiều cao Visual Viewport. Desktop dùng panel thanh toán bên phải. Bố cục mới cũng áp dụng cho form Lịch hẹn dùng chung.
- Sau khi xem ảnh vòng đầu, chuyển CTA tạo hóa đơn từ nút nổi sang dải thao tác có nền đặc, làm rõ ô lọc ngày trống trên WebKit, đặt lối vào lịch cùng hàng tiêu đề biểu đồ khi đủ chỗ và gộp phần thanh toán desktop thành một panel. Mở [ảnh trước/sau cho bốn nhóm](review/README.md) ở 390 và 1440 px.
- Playwright kiểm tra WebKit ở 375/390/430 px và Chrome ở 768/1024/1440 px. Đạt 10 giao diện tại mỗi chiều rộng, với các ca tìm khách, lọc và bỏ lọc ngày, mở chi tiết, mở/hủy xóa, tạo hóa đơn hai dịch vụ có giảm giá với tổng 250.000 ₫. Ca chỉnh sửa có biến thể và số lượng tại 390/1440 px cho tổng 410.000 ₫. Dữ liệu thử nằm trong browser context cô lập. Bảy khóa legacy giữ nguyên và không phát hiện tràn ngang trong các ca đã thử.
- Regression 16/16, type-check app/Node, build PWA và `git diff --check` đạt. Đối chiếu source xác nhận các phép tính doanh thu, lưu/xóa hóa đơn và tính tổng khớp UI-01. Vite vẫn cảnh báo bundle JS vượt 500 kB. Safari/PWA Standalone trên iPhone thật và bàn phím vật lý iOS chưa được nghiệm thu. HTTPS đang chạy từ đợt trước giữ bản build hiện có.
- Tệp triển khai gồm `App.tsx`, `index.css`, `index.html`, `components/Dashboard.tsx`, `components/BillList.tsx`, `components/BillEditor.tsx` và tài liệu này. Bản thử lúc triển khai dùng localhost cổng 3002 trên máy công ty.

## Bàn giao sang máy nhà · 10/12/2026

- `develop` nhận snapshot WIP của các thay đổi đã có từ DB-07, âm lịch, Bai Jamjuree, UI-01 và UI-02 đợt 1. Bộ kỹ năng nằm trong commit `2f2982a` ngay trước snapshot. UI-02 đợt 1 đạt kiểm thử kỹ thuật và chờ người dùng nghiệm thu thẩm mỹ, Safari và PWA Standalone trên iPhone thật. Tạm dừng chỉnh sửa giao diện ở mốc này.
- Nguồn chính thức của Design System là [theme.css](../styles/theme.css), [cấu hình Tailwind](../tailwind.config.js) và [nail-design-system](../.agents/skills/nail-design-system/SKILL.md). Bai Jamjuree dùng WOFF2 nội bộ với subset tiếng Việt và bốn độ đậm 400/500/600/700. Git đồng bộ cả tài nguyên font qua lockfile và giấy phép, cùng token và CSS.
- Bốn skill bổ trợ, URL và commit nguồn nằm ở bảng “Công cụ chuẩn bị Layout Redesign” phía trên. Tất cả nằm dưới `.agents/skills/` và theo repo sang máy nhà. Mở repo trong Codex để tự nhận diện. Gọi trực tiếp bằng `$nail-design-system`, `$frontend-skill`, `$ui-ux-pro-max`, `$vercel-react-best-practices` hoặc `$playwright`. Tra cứu UI/UX Pro Max cần Python 3. Playwright dùng runtime riêng ngoài dependency app, bản CLI đã thử là 0.1.25.

### Checklist máy nhà

1. Mở hoặc clone repo, chuyển sang `develop` và đồng bộ bằng `git pull --ff-only origin develop`. Kiểm tra `git status --short --branch` và `git rev-parse --short HEAD`.
2. Dùng Node 24 và JDK 21 cho Emulator. Chạy `npm.cmd ci --strict-allow-scripts`. Tạo `.env.local` của máy nhà từ [mẫu biến](../.env.example) và Firebase Web App config DEV đã được cấp. Tạo tài khoản và dữ liệu giả mới trong Emulator khi cần. Cấu hình local, phiên, dữ liệu Emulator, chứng chỉ và dữ liệu người dùng theo origin nằm ngoài Git.
3. Chạy `npm.cmd run emulators:v2` ở cửa sổ riêng. Với Vite dev, chọn `$env:VITE_DATA_SOURCE='firestore-emulator'` trong PowerShell của phiên thử và chạy `npm.cmd run dev -- --host 127.0.0.1 --port 3002`. Mở localhost và đối chiếu [bộ ảnh trong repo](review/README.md).
4. Nghiệm thu lần lượt App Shell, Tổng quan, danh sách và form hóa đơn. Chú ý cuộn, tên dài, đọc số tiền, lọc ngày, thứ tự Tab, thanh lưu và thao tác một tay. Khi dựng lại origin HTTPS ở nhà, dùng IPv4 và chứng chỉ của máy mới theo [hướng dẫn iPhone](IPHONE_PWA_TEST.md). Ghi model, iOS, build ID và kết quả Safari/Standalone riêng.
5. Sau khi đổi origin thử, kiểm tra phiên ghi nhớ và khởi động offline trên chính origin mới. Kiểm tra bàn phím, safe area, Home Screen, quay về foreground và cập nhật khi còn bản nháp. Trạng thái của bản PWA từng cài trên origin cũ không dùng để kết luận cho origin mới.
6. Chốt thẩm mỹ và nghiệm thu iPhone trước khi mở đợt UI-02 tiếp theo. Theo dõi riêng cảnh báo bundle lớn, điều kiện bàn phím/Visual Viewport và lần chuyển từ PWA legacy sang Auto Update trên iPhone thật.

## UI-02A · Environment Readiness · 10/12/2026

- Người dùng xác nhận máy nhà đã đồng bộ `develop` tại `625d088` và duyệt phạm vi UI-02A. Trước khi cài, Windows chỉ có alias Microsoft Store, chưa tìm thấy runtime đã đăng ký hoặc `py`. Đã cài Python 3.14.11 x64 theo tài khoản hiện tại từ [Python Software Foundation](https://www.python.org/downloads/release/python-31411/) sau khi đối chiếu SHA-256 và chữ ký Authenticode. `python --version`, `py -3 --version` và `py -0p` xác nhận runtime mới qua PATH người dùng.
- Đã dùng thực tế cả năm skill cấp repo. `nail-design-system` hướng dẫn dùng màu cảnh báo hiện có và kiểm tra sáu chiều rộng. `frontend-skill` dùng để rà phân cấp thị giác và đặt nhãn trong header hiện có. `ui-ux-pro-max` chạy thành công các truy vấn Design System, layout, typography và UX, có kết quả cho điều hướng mobile và Bai Jamjuree. `vercel-react-best-practices` dùng để rà cách render theo cờ boolean hiện có. `playwright` CLI 0.1.25 chạy luồng trình duyệt và chụp ảnh.
- Dùng nhãn `Firebase Emulator` trong màn hình đăng nhập và thanh trên của app. CSS ẩn banner SDK dưới màn hình khi nhãn đã render. Điều kiện hiển thị dùng cờ Emulator hiện có, áp dụng cho phiên dev dùng Emulator và bản thử iPhone dùng Emulator. Bản build mặc định khi mở preview hiện màn hình đăng nhập không có nhãn hoặc banner Emulator. Thay đổi nằm ở phần trình bày, giữ nguyên luồng Authentication, Firestore và PWA.
- Playwright đạt trên WebKit mô phỏng 390 px và Chrome 1440 px với dữ liệu giả. Kiểm tra đăng nhập, nhãn môi trường, menu Cài đặt, điều hướng bằng chạm ở mobile và Enter ở desktop, tạo và lưu hóa đơn 150.000 ₫ rồi đọc lại từ danh sách. Rà thêm 375, 430, 768 và 1024 px, không phát hiện tràn ngang hoặc nhãn đè nút. WebKit mô phỏng vẫn ghi lỗi `rewinding of the data stream failed` trên kênh Listen của Firestore Emulator trong hai lượt thử, dù thao tác lưu và đọc lại đều đạt.
- Regression 16/16, type-check app và Node, build PWA với 23 mục precache và `git diff --check` đạt. Localhost Emulator tiếp tục chạy ở `http://127.0.0.1:3002/`. Thay đổi UI-02A đang ở working tree. Cảnh báo bundle trên 500 kB nằm ngoài phạm vi đợt này. Nghiệm thu thẩm mỹ UI-02 và Safari/PWA Standalone trên iPhone thật vẫn đang chờ.

## UI-02B · Visual Design Refinement · 10/12/2026

- Người dùng duyệt tinh chỉnh App Shell, Tổng quan, danh sách và form hóa đơn. Mốc đầu là `develop` tại `625d088` cùng các thay đổi UI-02A đang có. Đã chụp trước khi sửa và review hai vòng với dữ liệu mẫu trên Firebase Emulator. Ảnh trước/sau tại 390 và 1440 px (lưu cục bộ trên máy nhà).
- **Vòng 1.** Rà theo Nail Design System và Frontend Skill, tra UI/UX Pro Max về thanh dưới, vùng chạm, focus, số liệu và vật liệu kính. Ảnh đầu cho thấy khung viền cạnh tranh với số doanh thu, danh sách có nhiều hàng phụ và vùng thao tác dưới dày. Giữ doanh thu hôm nay làm điểm nhấn đỏ, tách tuần/tháng và biểu đồ bằng khoảng trắng. Gộp ngày và dịch vụ vào dòng phụ để tên khách và số tiền dễ quét hơn. Bỏ vỏ card quanh nhóm trường, giữ vùng thanh toán rõ và hành động chính trong tầm ngón cái.
- **Vòng 2.** Đối chiếu ảnh trên hai viewport đại diện, tăng độ đặc của thanh điều hướng để hạn chế chữ lọt qua, giữ phản chiếu mép trên, viền trong và bóng mềm cùng nền đặc dự phòng. Căn lại số kỳ báo cáo, đồng bộ ô chọn dịch vụ trên WebKit và thu gọn vùng khách hàng để thấy dịch vụ sớm hơn. Phản hồi nút và trạng thái chọn dùng CSS với `prefers-reduced-motion`. Rà theo Vercel React Best Practices để tái sử dụng trạng thái có sẵn và tránh thêm listener hoặc state cho hiệu ứng.
- Playwright kiểm tra 375/390/430 px trên WebKit mô phỏng và 768/1024/1440 px trên Chrome. Không tràn ngang trong Tổng quan, danh sách và form. Các đích điều hướng và nút Lưu kiểm tra đạt tối thiểu 44×44 CSS px. Kiểm tra focus bàn phím, đích bàn phím của biểu đồ và reduced motion. Cặp màu đã đo đạt AA, gồm chữ phụ trên kính mô phỏng nền tối 5,81:1, CTA 9,77:1 và viền trường 4,20:1. Tạo hóa đơn hai dòng có giảm giá ra 290.000 ₫, tìm theo tên, lọc rồi bỏ lọc ngày, sửa số lượng ra 450.000 ₫ và đọc lại từ danh sách ở cả 390 và 1440 px.
- Regression 16/16, type-check app/Node, build PWA với 23 mục precache và `git diff --check` đạt. WebKit mô phỏng vẫn báo lỗi `rewinding of the data stream failed` trên kênh Firestore Listen, trong khi luồng lưu và đọc lại đạt. Bundle trên 500 kB vẫn được Vite cảnh báo. Localhost Emulator tiếp tục chạy ở `http://127.0.0.1:3002/`. UI-02B ở working tree, chờ người dùng nghiệm thu thẩm mỹ và thử Safari/PWA Standalone trên iPhone thật.

### Vite dev dùng chung qua HTTPS LAN

- Desktop và iPhone dùng cùng Vite dev server ở `https://<IP-Windows>:3002/`, mode `iphone-emulator`. Dùng chung proxy HTTPS đến Auth và Firestore Emulator trên loopback. Hai chế độ dev và PWA preview dùng chung cấu hình TLS và proxy. [Cách chạy lại trên mỗi máy](IPHONE_PWA_TEST.md#chế-độ-phát-triển-chung-cho-desktop-và-iphone).
- Máy nhà chạy tại `https://192.168.79.106:3002/`. Kiểm tra trình duyệt ở viewport desktop và mobile xác nhận đăng nhập, đọc hóa đơn mẫu và nhận cập nhật CSS qua WebSocket mà vẫn giữ màn hình hiện tại. Giữ nguyên tiến trình Emulator, tài khoản và dữ liệu mẫu. Type-check app/Node đạt. Safari và PWA Standalone trên iPhone thật vẫn chờ nghiệm thu.

## UI-02B-R1 · Reverse Color Theme và Liquid Glass · 10/12/2026

- Người dùng duyệt đảo vai trò màu cho App Shell, Tổng quan, danh sách và form hóa đơn. Giữ phần thay đổi UI-02A và UI-02B đã có trên `develop`. Dùng cả năm skill của repo, tra UI/UX Pro Max về chất liệu kính, vùng chạm, active và focus. Định hướng và token mới đã được ghi vào `nail-design-system`.
- **Vòng 1.** Chụp Before ở 390 và 1440 px. Đặt shell đỏ #850C0E, rail đỏ sâu #610709, tiêu đề và điều hướng màu kem. Gom doanh thu, biểu đồ, danh sách và trường nhập thành các mặt kem #FFF9F2 có khoảng đỏ phân cách. Giữ chữ #30201F và Bai Jamjuree trên mặt nội dung.
- **Vòng 2.** Rà ảnh khi kính nằm trên nền đỏ và danh sách kem. Hạ độ sáng phản chiếu để giữ tương phản khi cuộn, giữ viền trong và lớp active trượt. Thu gọn nhãn trục biểu đồ, tăng khoảng an toàn dưới thanh lưu mobile. Kính có nền đỏ sâu dự phòng và hỗ trợ reduced motion. Đổi bốn icon điều hướng sang Phosphor regular/fill với import từng icon theo hướng dẫn Vercel React Best Practices. Ảnh Before/After (lưu cục bộ trên máy nhà).
- Playwright xác nhận không tràn ngang tại 375/390/430 px trên WebKit và 768/1024/1440 px trên Chrome. Kiểm tra vùng chạm 44 px, chuyển trạng thái active, fallback kính và reduced motion. Tương phản 9,77:1 cho chữ kem trên nền đỏ. Ước tính bảo thủ khoảng 5,06:1 cho chữ kem trên tab active qua các lớp kính với nền trắng phía dưới. Tìm và lọc hóa đơn đạt. Hóa đơn thử tạo ở 350.000 ₫, sửa lên 570.000 ₫ và đọc lại thành công trên cả hai trình duyệt. Đã dọn hóa đơn thử của lượt này và đối chiếu dữ liệu mẫu còn 12 hóa đơn, 6 khách, 5 lịch hẹn và 4 dịch vụ.
- Vite HTTPS ở cổng 3002 tiếp tục phục vụ hai thiết bị và nhận CSS Hot Reload trên cả hai trình duyệt kiểm thử. Regression 16/16, type-check app/Node, build PWA, `git diff --check`, audit đầy đủ và runtime đều đạt. Lockfile chỉ thêm Phosphor 2.1.10, không có install/postinstall script ở gói này. Cảnh báo bundle 500 kB vẫn còn. Chờ nghiệm thu trên Safari và PWA Standalone trên iPhone thật.

## UI-02B-R2 · Component Consistency · 10/12/2026

- Hóa đơn và Lịch hẹn dùng chung một bộ segmented control, nhóm ngày, hàng phẳng có divider, nút ba chấm và nút tạo theo ngữ cảnh trong `BillList`. Bỏ thẻ riêng, bóng và dải nền dưới của Lịch hẹn. Tên khách có thể xuống dòng. Ngày giờ, dịch vụ và ghi chú nằm dưới tên. Tiền dùng đỏ đậm, tiến độ hiển thị bằng thanh nhỏ và phần trăm dùng nguyên phép tính. Đã cập nhật skill `nail-design-system`. Ảnh đối chiếu Before/After (lưu cục bộ trên máy nhà).
- Playwright so sánh hai tab ở 390 và 1440 px. Đã kiểm tra tab, tìm theo tên, tạo lịch, sửa giờ và ghi chú, hủy và xác nhận xóa qua nút ba chấm. Kiểm tra hàng cuối cuộn lên trên FAB và FAB nằm trên điều hướng mobile. Tài khoản Emulator riêng dùng để xác nhận luồng nhắc hẹn, hoãn 5 phút và chuyển lịch đã đến hạn thành hóa đơn.
- Regression 16/16, type-check app, build PWA với 23 mục precache và `git diff --check` đạt. Giữ Vite HTTPS cổng 3002 và Firebase Emulator. Cảnh báo bundle 500 kB vẫn còn. Thay đổi đang ở working tree.

## UI-02B-R3 · Clear Liquid Glass Navigation · 10/12/2026

- Chỉ sửa vật liệu navbar mobile. Dùng kính trắng trung tính bán trong suốt, chữ và icon than đậm, viền phản chiếu, viền trong và capsule active trung tính. Giữ Phosphor, Bai Jamjuree, safe area và chuyển động hiện có. Dùng nền trắng đặc khi thiếu backdrop-filter. Đã cập nhật skill `nail-design-system`.
- Một vòng Playwright ở 390 px trên Chrome và WebKit mô phỏng, đối chiếu kính trên nền đỏ của Tổng quan và nền kem của Hóa đơn. Kiểm tra chuyển tab, chỉ báo active, vùng chạm 44 px và reduced motion đều đạt. Ảnh nằm trong `output/playwright/ui-02b-r3/`.
- Type-check, regression 16/16, build PWA và `git diff --check` đạt. Giữ một Vite HTTPS cổng 3002 với Hot Reload và Firebase Emulator. Cảnh báo bundle 500 kB vẫn còn.

### Bàn giao máy công ty · 10/12/2026

- Dừng phát triển ở UI-02B-R3. Bản WIP gồm UI-02A, UI-02B, R1, R2, R3, token và skill thiết kế đã cập nhật, cùng cấu hình Vite HTTPS cổng 3002 dùng chung desktop/mobile.
- Trên máy công ty, dùng cấu hình DEV riêng và dựng lại IP, chứng chỉ, firewall và dữ liệu giả Emulator theo hướng dẫn iPhone. Ảnh kiểm thử và tệp cục bộ của máy nhà nằm ngoài Git.
- Việc tiếp theo là nghiệm thu R3 trên Safari và PWA Standalone iPhone thật. Theo dõi safe area, bàn phím, thao tác một tay, offline và cập nhật PWA. Lỗi Firestore Listen từng thấy trên WebKit mô phỏng và cảnh báo bundle 500 kB vẫn cần theo dõi.
- Chỉ push develop khi đã xác minh không kích hoạt deployment ngoài phạm vi. Repo từng dùng Vercel Preview và cấu hình hiện có trong Git chưa xác nhận đã tắt auto-deploy cho develop.

## STAGING-01 · Build DEV cố định · 11/12/2026

- Bổ sung mode `staging` yêu cầu HTTPS origin cụ thể. Build từ chối nguồn dữ liệu xung đột và Firebase sai cấu hình. Runtime kiểm tra đúng origin trước Auth và chọn workspace Firestore `nail--dev`. Build mặc định, Vite localhost và mode Emulator giữ cách chọn nguồn hiện có.
- Nhãn DEV có trên màn đăng nhập và thanh ứng dụng. Build Staging phát hành manifest, Apple touch icon và bộ icon có dấu DEV riêng. Giữ logo gốc, scope, build ID trong Cài đặt và quy trình Auto Update DB-07.
- Kiểm tra cục bộ gồm regression 18/18, type-check app/Node, build Staging và build mặc định. Build từ chối HTTP origin, sai project và nguồn Emulator xung đột. Chrome và WebKit mô phỏng render nhãn DEV ở đúng origin và dừng trước Auth ở origin khác trong kiểm tra cô lập. Manifest và precache chứa tài nguyên DEV, build mặc định không chứa chúng. Localhost đang hoạt động.
- Phiên Vercel CLI đăng xuất và Firebase CLI cần đăng nhập lại. Domain đề xuất trả 404 thời điểm kiểm tra. Cloud chưa được cấu hình, chưa phát hành và chưa kiểm tra được gói hoặc quyền quản trị. Push chờ xác minh cấu hình Git của project Vercel cũ. Chưa nghiệm thu dữ liệu DEV nhiều thiết bị, cách ly UID, reconnect/offline trên domain cố định và Vercel Authentication trên iPhone thật.
- Hướng dẫn dùng chung cho hai máy nằm trong [STAGING](STAGING.md). Giữ nguyên lockfile, Security Rules, project Vercel đang chạy và Production.

### Kiểm tra quyền và cổng push · 11/12/2026

- Vercel xác nhận `omega-cop` là Owner trên scope Hobby. Firebase CLI 15.38.1 qua npm exec đọc được một Web App của `nail--dev`. API xác nhận billing đang tắt, tài khoản có quyền đọc và sửa cấu hình Auth DEV, hostname dự kiến chưa có trong Authorized Domains.
- Project Vercel cũ `nail-orange-ui` liên kết cùng repo, Production Branch là `main`, Git auto-deploy đang bật và chưa có Ignored Build Step. API xác nhận Preview cho `develop` tại `2bca859` và `625d088` đã ở trạng thái READY. Push commit Staging vào lúc này sẽ kích hoạt thêm Preview ở project cũ.
- Commit Staging `4c18b21` vẫn ở local. Dừng trước khi sửa project cũ, tạo project DEV, thêm domain hoặc push. Đề xuất xin duyệt Ignored Build Step tại riêng project cũ để bỏ qua `develop`, giữ cách xử lý các nhánh khác. Xác nhận điều kiện sử dụng Hobby trước khi tạo project DEV. Các ca cloud và iPhone vẫn chờ nghiệm thu.

### Kiểm tra trước áp dụng bộ lọc nhánh

- Đã ghi nhận trạng thái rollback từ Vercel API. Project `nail-orange-ui` có Production Branch `main`, Git deployments bật, Ignored Build Step trống, Production Deployment `dpl_CLLvh5tMzKERfhT6emGfe7EkzS6y`.
- Đã kiểm tra bằng Bash hai điều kiện dự kiến. Project cũ dùng `test "$VERCEL_GIT_COMMIT_REF" = develop` để skip riêng `develop`. Project DEV dùng `test "$VERCEL_GIT_COMMIT_REF" != develop` để chỉ build `develop`. Cả hai qua ca `develop`, `main`, nhánh khác và biến không có giá trị. Exit 0 là skip.
- Tạm dừng trước thay đổi cloud do scope đang dùng Hobby và repo mô tả ứng dụng phục vụ vận hành tiệm. Nếu Staging phục vụ phát triển hoặc kiểm thử cho hoạt động kinh doanh, việc dùng dữ liệu giả và giới hạn tester không chuyển mục đích đó thành phi thương mại. Cần xác nhận mục đích đủ điều kiện hoặc dùng scope phù hợp đã được duyệt. Chưa áp dụng bộ lọc, tạo DEV project, cập nhật Firebase hay push. [Điều kiện Vercel Hobby](https://vercel.com/docs/limits/fair-use-guidelines#commercial-usage)

### Chuyển STAGING-01 sang Firebase Hosting Spark · 11/12/2026

- Người dùng xác nhận mục đích kinh doanh và chuyển Staging sang Firebase Hosting. CLI xác nhận site mặc định `nail--dev` thuộc project `nail--dev`, HTTPS `https://nail--dev.web.app/`, billing tắt. Hostname đã có trong Firebase Authorized Domains. Chưa có ứng dụng Staging được phục vụ tại đây.
- Áp dụng riêng Ignored Build Step `test "$VERCEL_GIT_COMMIT_REF" = develop` cho Vercel `nail-orange-ui`. Giá trị trước thay đổi trống (Automatic). Đọc lại xác nhận Production Branch vẫn là `main` và deployment `dpl_CLLvh5tMzKERfhT6emGfe7EkzS6y` giữ nguyên. Xác minh Vercel bỏ qua build thực tế chờ lượt push được duyệt sau cổng tester. Việc Production hiện dùng Vercel Hobby được xử lý riêng ở giai đoạn sau.
- Dùng lại build mode Staging, nhãn/tên/icon DEV, build ID và Auto Update. Chuẩn bị [cấu hình Hosting](../firebase.hosting-dev.json) và [GitHub Actions](../.github/workflows/firebase-hosting-dev.yml) chỉ cho `develop`, chỉ deploy Hosting của `nail--dev` và có biến kiểm soát phát hành. Chưa bật workflow hoặc tạo credential CI.
- Rules đang active trên Firebase DEV có UID isolation và `email_verified`, chưa có claim tester. Auth API chưa tắt client signup. Chờ duyệt phương án claim `stagingTester`, chặn workspace khi thiếu claim và siết Rules DEV v1/v2. Chưa thay Auth, Rules, tạo bản ghi test, push hoặc deploy.
- Regression liên quan 5/5 và build Staging đạt. Hosting Emulator xác nhận SPA rewrite, 404 cho asset thiếu, cache revalidation, asset immutable và manifest DEV. Chrome và WebKit mô phỏng mở màn đăng nhập trên origin đã cấu hình và chặn alias `nail--dev.firebaseapp.com`. [Workflow tiếp tục và checklist iPhone](STAGING.md)

### STAGING-01 · Quyền tester và pipeline Hosting · 11/12/2026

- Bắt đầu từ `0296000`. Workspace Staging kiểm tra claim từ ID token sau bước xác minh email, ẩn đường đăng ký và cho người dùng chọn **Kiểm tra lại quyền** để lấy token mới. Rules DEV v1/v2 yêu cầu boolean `stagingTester`, đồng thời giữ nguyên kiểm tra email, UID và điều kiện ghi. Các mode Emulator giữ Rules hiện hành.
- Type-check App và Node, build Staging, regression 18/18 và kiểm thử Rules trên Emulator 2/2 đạt. Hai ca Rules kiểm tra người chưa đăng nhập, claim thiếu/sai kiểu/sai giá trị, email chưa xác minh, truy cập chéo UID và từ chối payload sai. Chrome và WebKit mô phỏng xác nhận chặn trước Firestore và vào workspace sau khi refresh token. Chrome xác nhận localhost đăng nhập qua Auth Emulator mà không cần claim.
- Đã cấp claim cho một UID được duyệt và xác nhận Rules của Firestore `(default)` trong `nail--dev` chuyển từ ruleset `7b4d8ec8-5616-4f2b-977b-0394275c32e1` sang `80eba8e0-1044-4466-9413-f9aac6276787`. GitHub environment `nail-dev-staging` chỉ cho phép deploy từ `develop`. Khóa của tài khoản CI riêng được lưu trong GitHub environment secret. IAM gồm Firebase Hosting Admin và API Keys Viewer của DEV.
- Push `ef65b77` phát hành thành công lên [Nail Spa DEV](https://nail--dev.web.app/) qua [GitHub Actions](https://github.com/omega-cop/Nail-OrangeUI/actions/runs/48705620262). Vercel Preview cho commit này trả `CANCELED`, còn Production Deployment vẫn là `dpl_CLLvh5tMzKERfhT6emGfe7EkzS6y`.
- Trên domain thật, manifest có ID `/?env=staging` và icon riêng. Đã kiểm tra cache headers, asset trong precache, build ID `mxifb08v-0c383a` của lượt đầu và Firestore từ chối truy cập không đăng nhập. Chrome và WebKit mô phỏng cài service worker rồi mở được màn đăng nhập khi reload offline.
- Nghiệm thu còn lại gồm đăng nhập cùng tài khoản trên hai trình duyệt, đối chiếu đồng bộ bản ghi giả, build ID trong Cài đặt, reconnect khi đang đăng nhập và Safari/PWA Standalone trên iPhone. Xem [hướng dẫn iPhone và quản lý quyền tester](STAGING.md).

### Dữ liệu demo nghiệm thu DEV · 11/12/2026

- Đã tạo bộ demo cho đúng UID tester đã duyệt trên Firestore DEV schema v2. Đọc lại xác nhận 6 danh mục, 30 dịch vụ, 50 khách hàng giả, 40 lịch hẹn và 150 hóa đơn. Doanh thu từ hóa đơn hôm nay là 2.110.250 ₫, tuần này 10.743.000 ₫ và tháng này 22.780.750 ₫ theo giờ Việt Nam.
- Đã kiểm tra quan hệ khách, danh mục, dịch vụ, biến thể và tổng hóa đơn. Chạy lại seed xác nhận cùng bộ dữ liệu. Kiểm tra điều kiện dọn demo đạt và giữ bộ demo trên DEV. Kiểm tra hiển thị sau đăng nhập vẫn cần phiên tester. [Lệnh seed, xác minh và dọn](STAGING.md#dữ-liệu-demo)

### UI-FIX-01 · Thẻ khách hàng mobile · 11/12/2026

- Nút **Thêm khách hàng** dùng Phosphor UserPlus 18 px. Thẻ mobile dùng huy chương 36 px và ba hàng cho tên, ngày giờ gần nhất, lượt sử dụng và tổng chi tiêu. Bố cục thẻ desktop giữ nguyên ở 1280 px theo phép đo trước/sau.
- Chrome và WebKit đạt ở 320, 360, 375, 390, 414 và 430 px với dữ liệu giả. Đã kiểm tra tên tiếng Việt dài, chi tiêu đến 231.250.000 ₫, 1–3 chữ số lượt, thêm khách, mở chi tiết và cuộn tới thẻ cuối phía trên Navbar. Type-check và regression 18/18 đạt. Ảnh WebKit ở 320 và 390 px nằm trong `output/playwright/`. Chờ nghiệm thu giao diện.

- Đã duyệt phát hành UI-FIX-01 qua GitHub Actions trên nhánh develop để nghiệm thu tại Firebase Hosting Staging. Ảnh kiểm thử lưu cục bộ.

### UI-FEATURE-01 · Khách mới tháng này · 11/12/2026

- Trang Khách hàng hiển thị badge xanh khi có hồ sơ mới trong tháng theo giờ Việt Nam. Firestore DEV và Emulator lấy `createdAtServer` từ listener khách hiện có. Local Storage lấy ngày tạo từ ID do ứng dụng sinh. Hồ sơ legacy thiếu mốc tin cậy được bỏ qua, nên số đếm lịch sử có thể thấp hơn thực tế. Nếu cần bổ sung lịch sử, chỉ đối chiếu từ hồ sơ nguồn có ngày tạo đáng tin cậy.
- Type-check, kiểm thử bộ đếm 0/1/10/100 và ranh giới tháng đều đạt. Ca Emulator hai phiên xác nhận listener nhận khách mới và giữ nguyên mốc tạo sau sửa hồ sơ. Chrome và WebKit đạt ở 320–430 px và đối chiếu bố cục thẻ desktop 1280 px. Phạm vi phát hành là Firebase Hosting Staging qua `develop`.

## Onboarding Claude Code · 11/12/2026

- Claude Code tiếp quản luân phiên với Codex từ `develop` tại `9fd1e97`, khớp `origin/develop` theo `git ls-remote`. Bước onboarding chỉ đọc, không sửa source, không chạy test, không thao tác cloud.
- Đề xuất `CLAUDE.md` tối giản (chưa tạo do lần ghi file bị chặn quyền, chờ người dùng tạo hoặc cấp quyền): import `@AGENTS.md`, ghi cách Claude dùng skill trong `.agents/skills/` (đọc trực tiếp `SKILL.md`, bỏ qua `agents/openai.yaml`), cách đọc PROGRESS theo heading và cảnh báo push `develop` sẽ deploy Staging. Không sao chép hay tạo symlink skill.
- Còn mở: máy hiện chưa có `gh` nên chưa xác minh lượt GitHub Actions của `9fd1e97`. PROGRESS chưa ghi người dùng nghiệm thu UI-FIX-01 và UI-FEATURE-01. `output/` (ảnh Playwright cục bộ) chưa được Git ignore, chờ duyệt nếu cần thêm vào `.gitignore`. Chưa commit hoặc push.

## AI-GUARD · Tiếp quản và AI-GUARD-05/06-FIX · 11/12/2026

- Claude tiếp quản thay đổi AI-GUARD-01 đến 06 chưa commit của Antigravity/Gemini trên `develop` tại `9fd1e97`. Không còn tác vụ test/build nền của Gemini. Repo chính không đặt `core.hooksPath`. Tài liệu chính: [AI_GUARD](AI_GUARD.md), gồm đặc tả nghiệm thu AI-GUARD-05/06 ở mục 8.
- Review handover: Guard, Quality Gate và Trusted Review dùng được. Trusted Review tĩnh không có phát hiện bảo mật, 18 file AI-GUARD thuộc vùng RED. Đã sửa: Conditional Gate thêm `test:schema-v2`, dùng `fileURLToPath` cho đường dẫn có dấu cách, bổ sung `scripts/install-hooks.d.mts` vào danh sách stage. Số test AI-GUARD thực tế là 29 ca, khác số 43 được báo trước đó.
- AI-GUARD-05/06-FIX: `install-hooks.mjs` bắt buộc `--hooks-dir` nằm ngoài worktree, git dir và common git dir theo canonical path (symlink/junction, hoa/thường trên Windows, chặn đường dẫn device), fail closed và bỏ `--dot-git`. `pre-push` xử lý mọi ref, từ chối xóa ref, ref khác `HEAD`, ref mới thiếu baseline tin cậy, baseline không có sẵn hoặc không phải tổ tiên, stdin rỗng/sai định dạng, và chỉ chạy unit test một lần. `pre-commit` giữ kiểm tra staged và unstaged, tài liệu đã cập nhật theo đúng hành vi.
- Kiểm thử: typecheck đạt, `tests/hooksAndCi.test.ts` 8/8 (thêm ca 4 installer và ca 5 pre-push), `tests/qualityGate.test.ts` đạt ở lượt trước, `git diff --check` sạch. Lượt handover đạt `npm test` 49/49 và build Vite 23 mục precache vào thư mục tạm. Lượt FIX không đổi đầu vào build ứng dụng nên không build lại.
- Còn mở: **CI chưa chạy thật** cho workflow Staging đã sửa và `pr-verify.yml`. **Branch protection/Rulesets chưa áp dụng.** Chưa kích hoạt hook trên repo nào thật. Installer chưa bắt buộc `--trusted-dir` nằm ngoài repo đích. Chưa commit, push hoặc deploy, chờ duyệt commit.
- Bổ sung trước checkpoint commit: installer bắt buộc `--trusted-dir` tồn tại và nằm ngoài worktree, git dir và common git dir, dùng lại kiểm tra canonical path, fail closed với symlink/junction. Thư mục ngoài repo vẫn cần quyền OS bảo vệ. `tests/hooksAndCi.test.ts` 8/8, typecheck đạt. Mục "Installer chưa bắt buộc `--trusted-dir`" ở trên đã được xử lý. Commit local được duyệt, push chưa được duyệt.

## AI-GUARD-06 · Xác minh CI thật · 11/12/2026

- **G06-1 PASS.** Push `f03945c` lên `develop` chạy workflow Firebase Hosting DEV [run 48731359931](https://github.com/omega-cop/Nail-OrangeUI/actions/runs/48731359931): typecheck, unit test, build Staging và deploy Hosting `nail--dev` đều thành công. `https://nail--dev.web.app/` trả HTTP 200, tiêu đề "Nail Spa DEV".
- **G06-2 PASS.** Draft PR #1 từ nhánh tạm `ai-guard/ci-verify` vào `develop`. Lượt đầu thất bại ở bước build vì `lib/firebaseConfig.ts` bắt buộc cấu hình Firebase DEV. Bản sửa chỉ thêm env cho bước build trong `pr-verify.yml`: project ID, auth domain và bucket là định danh công khai của `nail--dev`, còn API key, sender ID và App ID là giá trị giả. Không dùng secret hay `vars.NAIL_DEV_FIREBASE_*`, không nới lỏng validation, không deploy. Lượt chạy lại [run 48735716801](https://github.com/omega-cop/Nail-OrangeUI/actions/runs/48735716801) đạt typecheck, test và build.
- PR #1 được squash merge vào `develop` thành `a8588c3` (không dùng admin bypass). Workflow Staging sau merge [run 48736169229](https://github.com/omega-cop/Nail-OrangeUI/actions/runs/48736169229) đạt cả 4 bước và deploy `nail--dev`. Nhánh tạm đã được xóa ở local và remote.
- **Vercel Ignored Build Step đã kiểm chứng.** Người dùng đặt `case "$VERCEL_GIT_COMMIT_REF" in develop|ai-guard/*) exit 0 ;; *) exit 1 ;; esac` cho project `nail-orange-ui`. Cả hai commit trên nhánh tạm và commit merge `a8588c3` đều báo "Canceled by Ignored Build Step", không có GitHub deployment phát sinh. Production không thay đổi.
- **G06-3 PASS.** Repo public hỗ trợ Branch Protection/Rulesets ở gói Free. Ruleset đã được áp dụng sau phê duyệt theo mục 6.3 của [AI_GUARD](AI_GUARD.md). Chi tiết xác minh ở mục bên dưới.

### G06-3 · Bảo vệ nhánh develop · 11/12/2026

- **PASS qua GitHub REST API.** Sau khi người quản lý phê duyệt, đã tạo và đọc lại ruleset [Protect develop](https://github.com/omega-cop/Nail-OrangeUI/rules/29262521) ở trạng thái `Active`, chỉ áp dụng `refs/heads/develop`. Bắt buộc PR với 0 lượt phê duyệt, tắt yêu cầu CODEOWNERS, danh sách bypass trống, chặn force-push và xóa nhánh.
- API xác nhận check `verify` của workflow `PR Verification` phải đến từ GitHub Actions (App ID `15368`), với chế độ strict yêu cầu nhánh PR cập nhật với `develop`. Đã đối chiếu cả cấu hình ruleset và các quy tắc áp dụng thực tế trên `develop`.
- Quy trình phát triển qua feature branch → PR vào `develop` → CI → merge. Nếu `develop` tiến lên, cập nhật nhánh PR và chờ `verify` đạt trước khi merge. Người quản lý có thể tự merge PR khi CI đạt. Sau merge, workflow Staging chạy theo cấu hình hiện hành.

## AI-GUARD-07 · Kilo Isolation · 11/12/2026

- **Chờ phê duyệt thiết lập.** Windows 11 Pro hỗ trợ Windows Sandbox. Tính năng đang tắt, máy báo ảo hóa firmware chưa bật và phiên Codex hiện tại không có quyền quản trị. ACL repo chính đang kế thừa quyền sửa của `Authenticated Users`, nên chạy Kilo dưới một tài khoản Windows riêng mặc định vẫn chưa đủ.
- Đã ghi [quy trình giao task và kiểm duyệt](AI_GUARD.md#9-ai-guard-07--kilo-isolation-trên-windows). Đã chuẩn bị `Nail-Kilo.wsb` và đầu vào mẫu từ `a8588c3` tại `%LOCALAPPDATA%\Nail-Kilo-G07`. Cấu hình chỉ ánh xạ `Input` ở chế độ đọc và `Output` để nhận kết quả. Manifest smoke và các script kiểm duyệt nằm trong `Trusted`, ngoài phần chia sẻ. Smoke test dự kiến chỉ cho sửa `index.css` và kiểm tra từ chối ghi `styles/theme.css`. Chưa chạy Sandbox, chưa thử quyền thực tế và chưa nghiệm thu G07.

### Tạm dừng AI-GUARD để ưu tiên UI/UX · 11/12/2026

- **AI-GUARD-01 đến 06 đã hoàn thành** theo kết quả hiện tại. Kế thừa kiểm thử cục bộ của 01–05 và kết quả PASS của G06-1, G06-2, G06-3.
- **AI-GUARD-07 đã chuẩn bị và tạm dừng.** Windows Sandbox và ảo hóa firmware chưa bật, nên chưa kiểm thử quyền thực tế và chưa nghiệm thu. Giữ nguyên cấu hình, bộ mẫu và bộ kiểm duyệt đã chuẩn bị để tiếp tục sau.
- **AI-GUARD-08 chưa triển khai.** Chưa sử dụng Kilo Code để chỉnh sửa repository chính.

## UI-FEATURE-02 · Ngày lễ trên lịch doanh thu · 11/12/2026

- Đã nghiệm thu bản localhost với SVG ngày lễ nhiều màu và thông qua phát hành Staging. [PR #2](https://github.com/omega-cop/Nail-OrangeUI/pull/2) chỉ gồm bốn file tính năng và kiểm thử. Commit `7ba7bc6` được push qua `ai-guard/ui-feature-02` để Vercel bỏ qua Preview. `verify` PASS và PR squash merge thành `f615d25` qua ruleset `develop`.
- [Firebase Hosting DEV run 48742403992](https://github.com/omega-cop/Nail-OrangeUI/actions/runs/48742403992) deploy thành công. [Nail Spa DEV](https://nail--dev.web.app/) trả HTTP 200 và build ID `mxiphfl5-dc6dd5` khớp bản build CI. Vercel báo `Canceled by Ignored Build Step` cho cả commit PR và commit merge. Local `develop` đã fast-forward đến `f615d25`.

## UI-FEATURE-03 · Header mobile, tài khoản và hiệu ứng theo mùa · 11/12/2026

- Đã nghiệm thu header mobile, menu tài khoản, sáu avatar WebP, ảnh Google và ba cảnh theo lịch Việt Nam. Commit `3ca6e55` được push qua `ai-guard/ui-feature-03`. [PR #3](https://github.com/omega-cop/Nail-OrangeUI/pull/3) chỉ gồm 15 file tính năng và kiểm thử. [CI verify](https://github.com/omega-cop/Nail-OrangeUI/actions/runs/48758221872) PASS. PR squash merge thành `8c72c94` theo ruleset và local `develop` đã đồng bộ.
- [Firebase Hosting DEV run 48758343401](https://github.com/omega-cop/Nail-OrangeUI/actions/runs/48758343401) deploy thành công. [Nail Spa DEV](https://nail--dev.web.app/) trả HTTP 200 và build ID `mxit6ia2-4b754f` khớp CI. Vercel báo `Canceled by Ignored Build Step` cho commit PR và commit merge. Fixture, dữ liệu giả và cơ chế ép mùa chỉ có ở localhost.

## UI-FEATURE-04 · Luxury Manicure Loading · 11/12/2026

- Đã nghiệm thu visual và tích hợp cho khôi phục phiên và tải workspace cloud. Giữ ba WebP 129 KiB và chu kỳ 12 giây. Commit `b4c69d0` được push qua `ai-guard/ui-feature-04`. [PR #4](https://github.com/omega-cop/Nail-OrangeUI/pull/4) chỉ gồm chín file tính năng. [CI verify](https://github.com/omega-cop/Nail-OrangeUI/actions/runs/48766128986) PASS. PR squash merge thành `0f72043` theo ruleset và local `develop` đã đồng bộ.
- [Firebase Hosting DEV run 48766250906](https://github.com/omega-cop/Nail-OrangeUI/actions/runs/48766250906) deploy thành công. [Nail Spa DEV](https://nail--dev.web.app/) trả HTTP 200 và build ID `mxiuy5l2-e17dc8` khớp CI. Vercel bỏ qua build cho commit PR và commit merge. Fixture, tài khoản thử và dữ liệu giả giữ ở localhost.

## UI-FEATURE-05 · App Icon và logo thương hiệu · 11/12/2026

- Đã nghiệm thu logo và bộ icon, gồm dấu DEV trên icon cài đặt Staging. Commit `c494886` được push qua `ai-guard/ui-feature-05`. [PR #5](https://github.com/omega-cop/Nail-OrangeUI/pull/5) chỉ gồm file nhận diện. [CI verify](https://github.com/omega-cop/Nail-OrangeUI/actions/runs/48770834885) PASS. PR squash merge thành `f0aab10` theo ruleset và local `develop` đã đồng bộ.
- [Firebase Hosting DEV run 48770954145](https://github.com/omega-cop/Nail-OrangeUI/actions/runs/48770954145) deploy thành công. [Nail Spa DEV](https://nail--dev.web.app/) trả HTTP 200 và build ID `mxiw0jf0-8b3d56` khớp CI. Đã xác minh manifest giữ nguyên nhận diện và sáu PNG được phục vụ khớp SHA-256 với asset đã duyệt, gồm Apple Touch Icon, favicon 16/32 và ba icon manifest có dấu DEV. Vercel bỏ qua build cho commit PR và commit merge. Chưa thử Add to Home Screen trên iPhone thật.

## UI-FEATURE-06 · Lịch hẹn hôm nay · 14/12/2026

- Đã bỏ popup nhắc hẹn, thêm box cuối Tổng quan và lọc lịch theo ngày Việt Nam. Playwright với dữ liệu giả đạt 0/1/3/4 lịch, loại lịch ngày trước, chuyển ngày, xem tất cả, hủy và lưu từ form hiện có trên luồng local. Đã kiểm tra vùng cuối trang ở 320, 375, 390, 430 và 1440 px. Typecheck và build Staging cục bộ đạt.
- Đã duyệt thay đổi Rules v2 cho Firebase DEV. Tổng quan và Lịch hẹn dùng chung form, giữ `customerId` và ID hóa đơn theo lịch nguồn. Transaction xác minh revision, niêm phong snapshot hóa đơn và xóa lịch trong cùng lượt lưu. Luồng chuyển nguyên trạng của bản đang chạy vẫn tương thích.
- Emulator PASS 44/44 qua Rules v1, v2, manifest, repository và cổng tester DEV. [PR #7](https://github.com/omega-cop/Nail-OrangeUI/pull/7) qua `verify` và squash merge thành `1ecc01f`. Rules ghép trên Firestore DEV `(default)` được đọc lại và khớp bản đã kiểm thử, ruleset `27c067c3-04b7-4b7d-91cf-7dac6f19e78e`.
- [Hosting DEV](https://github.com/omega-cop/Nail-OrangeUI/actions/runs/49244267607) phát hành build `mxn0f93i-413d7d`, khớp `sw.js` trên site. Smoke test Chrome 390 px với tester tạm đạt hủy form, thêm/xóa dịch vụ, chỉnh số lượng, đúng tổng tiền và liên kết khách, một hóa đơn, lịch nguồn bị xóa và box tự ẩn. Đã dọn dữ liệu và tài khoản thử.

## UI-03 · Danh sách Hóa đơn và Lịch hẹn · 14/12/2026

- Đã chỉnh bố cục mobile, dùng chung thanh lọc và mặt danh sách theo ngày. Số lượng chỉ hiện khi có đủ dữ liệu để đếm. Lịch hẹn giữ cách tính tiến độ, mở rộng để đọc dịch vụ và ghi chú, và dùng lại luồng chuyển hóa đơn UI-FEATURE-06.
- Typecheck, build và Playwright với dữ liệu giả đạt ở 320–430, 768, 1024 và 1440 px. Đã kiểm tra tìm kiếm, ngày, phân trang, danh sách rỗng, chi tiết, menu xóa/hủy, chuyển hóa đơn/hủy và vùng cuộn cuối. Hai ảnh 390 px nằm trong `output/playwright/`. Chờ nghiệm thu giao diện trước merge hoặc deploy.
- Đã deploy Firebase Hosting DEV qua [PR #9](https://github.com/omega-cop/Nail-OrangeUI/pull/9), squash merge 6edec5d sau verify PASS. Build mxn122e3-7b99be khớp Staging và [CI Hosting](https://github.com/omega-cop/Nail-OrangeUI/actions/runs/49247117601). Chờ nghiệm thu giao diện trên thiết bị thật.
- Đã chỉnh cả hai tab để mặt kem kéo dài dưới CTA đỏ và Liquid Glass navbar, với khoảng cuộn cuối tính cả safe area. Typecheck và Playwright đạt ở 320, 390, 430 px và desktop. Đã duyệt phát hành DEV qua CI, chờ nghiệm thu trực tiếp trên thiết bị thật.
- UI-03-FIX-02 khôi phục chiều rộng header, dành chỗ cho người tuyết và badge DEV, đồng thời tăng blur navbar lên 32 px với nền trắng 20%. Playwright Chromium và WebKit đạt kiểm tra layout ở 320, 375, 390, 430 và 1440 px. Chromium làm mờ chữ phía sau navbar. WebKit trên Windows báo filter trong CSS nhưng không dựng blur trong ảnh chụp, kể cả mẫu CSS độc lập. Chờ kiểm chứng độ mờ trên Safari/iOS PWA thật.
- UI-03-FIX-03 đồng bộ container kem mobile của Hóa đơn, Lịch hẹn và cả hai tab Quản lý dịch vụ. Playwright xác nhận lề trong 16 px, không tràn ngang, cùng bo góc và nền kéo tới đáy ở 320, 390 và 430 px. Đã kiểm tra header/navbar và mốc desktop 1440 px. Typecheck đạt.

## UI-FEATURE-07 · Tự ẩn navbar mobile khi cuộn · 14/12/2026

- Navbar ẩn sau 24 px cuộn xuống, hiện sau 12 px cuộn lên, khi về đầu hoặc khi chuyển tab. Theo dõi cả trang và vùng cuộn lồng, giới hạn vị trí tại hai đầu và tắt tương tác khi ẩn. Không đưa trạng thái cuộn vào React.
- Typecheck và Playwright Chromium/WebKit đạt ở 320, 390, 430 px, gồm cuộn nhỏ, nhanh, đổi hướng, đầu/cuối, đổi tab, cuộn lồng, overscroll mô phỏng, reduced motion và desktop. Safe area 34 px đã thử trên Chromium. Chờ nghiệm thu iOS PWA trên thiết bị thật.

## UI-04 · Mobile UI Consistency · 14/12/2026

- CTA nổi và nút lên đầu trang dùng trạng thái navbar hiện có, hạ/nâng theo kích thước thật của navbar. Khách hàng mobile dùng mặt kem 16 px và danh sách có divider, giữ dữ liệu và thao tác hiện hành.
- Chuẩn hóa các nút nghiệp vụ theo mẫu Tạo hóa đơn đã đo và cập nhật skill Nail Design System. Typecheck, hồi quy khách mới 2/2 và Playwright Chromium/WebKit đạt ở 320, 390, 430 và 1440 px. Safe area 34 px được mô phỏng trên Chromium. Chờ nghiệm thu thiết bị thật.
- UI-04-FIX-01 đồng bộ kích thước trường Ngày/Giờ trong form tạo/sửa Hóa đơn và Lịch hẹn, giữ native picker. PWA dùng status bar xuyên nền header Deep Red và giữ padding safe area hiện có. Typecheck, kiểm tra manifest và Playwright Chromium/WebKit đạt ở 320, 375, 390, 430 và 1440 px. Mô phỏng Chromium xác nhận safe area trên 47 px và dưới 34 px. Cần nghiệm thu picker và status bar trên iOS PWA thật.

## AUTH-FIX-01 · Ghi nhớ đăng nhập PWA · 14/12/2026

- Bật mặc định **Ghi nhớ trên thiết bị tin cậy**. Email/Mật khẩu và Google dùng chung lựa chọn `browserLocalPersistence` hoặc `browserSessionPersistence` khi bỏ chọn. Phiên theo phiên bản cũ áp dụng mặc định mới ở lần đăng nhập kế tiếp. Firebase quản lý thông tin phiên.
- Type-check, build và 56/56 test local đạt. Chromium với phản hồi Firebase giả đạt các ca chế độ thiết bị dùng chung, đóng/mở trình duyệt, chờ khôi phục phiên, refresh token, đổi service worker, đăng xuất, đổi UID và khóa email chưa xác minh. Luồng Production vẫn chờ nghiệm thu riêng.
- Phạm vi phát hành đã duyệt là Firebase DEV qua PR vào `develop`. Nghiệm thu còn lại trên iPhone Home Screen bằng tài khoản DEV đã duyệt, gồm Email/Mật khẩu và Google với tùy chọn bật/tắt, buộc đóng rồi mở lại cùng origin, và cập nhật giữa hai build cùng origin.

## PROD-01 · Chuẩn bị Firebase Production · 14/12/2026

- Đối chiếu `develop` và `origin/develop` tại `b70905c`. Firebase CLI 15.38.1 đã xác thực và có `resourcemanager.projects.create` tại một Google Cloud organization. Quota tạo project và khả năng áp dụng Spark trong organization đó còn chờ xác nhận khi chọn project ID và nơi quản lý. Phiên kiểm tra cloud dùng thao tác chỉ đọc.
- Xác nhận `nail--dev` có Email/Mật khẩu, Google và domain Hosting DEV được cấp phép. Firestore `(default)` là Native Standard tại Singapore, free tier bật. Rules active `27c067c3-04b7-4b7d-91cf-7dac6f19e78e` khớp bản ghép v1/v2 `--dev-testers`. Hai composite indexes `bills(customerId ASC, date DESC)` và `bookings(customerId ASC, date ASC)` đều `READY`.
- Chuẩn bị cục bộ bản Rules v1/v2 từ `scripts/composeFirestoreV2.ts`, bản deny-all để khởi tạo hoặc khóa khẩn cấp, và đúng hai composite indexes DEV đã kiểm thử. Kiểm tra đối chiếu cục bộ xác nhận Rules cơ sở khớp bản ghép DEV sau khi bỏ điều kiện `stagingTester`, hai indexes khớp repo và 2/2 test cấu hình Staging đạt. Bản Rules cơ sở giữ mặc định từ chối, UID sở hữu, xác minh email và kiểm tra schema. Cần chốt chính sách cấp quyền Production trước khi dùng bản cơ sở. Nếu chỉ mở cho tài khoản được duyệt, kiểm tra claim PROD riêng trong UI và Rules.
- Phương án cấu hình gồm Emulator `demo-nail-orangeui` giới hạn mạng thử, DEV `nail--dev` giới hạn origin DEV và PROD có build mode, project ID, Web App, origin và CI environment riêng. Sau khi chốt project ID/domain, cập nhật kiểm tra ở Vite, bootstrap, Auth/Firestore và đường nạp `CloudApp` để từ chối thiếu cấu hình, nhầm môi trường hoặc nhầm origin. Dùng project và database `(default)` đã duyệt ở mỗi lệnh cloud. Cloud Storage nằm ngoài nhu cầu của ứng dụng. Cho phép bỏ trống `storageBucket` trong build PROD để dùng Spark mà không cần cấp bucket.
- Ưu tiên Firebase Hosting tĩnh trên Spark và Firestore Native Standard `(default)` tại `asia-southeast1`. `nail-orange-ui.vercel.app` phục vụ qua Vercel. Giữ hostname khi có tên miền riêng và quyền DNS. Nếu chỉ có hostname do Vercel cấp, dùng `<site-id>.web.app`, xuất JSON từ địa chỉ cũ trước khi chuyển origin và cài lại PWA. Chủ project chọn email hỗ trợ Google, cấu hình OAuth và xác minh/reset email ở PROD. Danh sách Authorized Domains chỉ gồm các hostname PROD được duyệt.
- Baseline chỉ xuất JSON. Migration cần chạy trước trên Emulator/DEV với dữ liệu giả hoặc đã ẩn danh. Xem trước sáu nhóm, tổng `Bill.total`, phạm vi thời gian, lỗi schema và xung đột ID. Giữ ID, thời điểm nghiệp vụ, ngày thuần và liên kết từ nguồn. Đối chiếu `(projectId, UID)` đang đăng nhập trước khi xác nhận, ghi có checkpoint và dừng khi đổi UID. Giữ bản xuất legacy và đối chiếu lại export từ Firestore sau mỗi lượt. Dịch vụ import/export quản trị của Firestore yêu cầu Blaze.
- Chờ chủ dự án chốt project ID, quyền quản lý, Spark/Singapore, phương án hostname, email hỗ trợ OAuth và chính sách truy cập. Cấu hình cloud, áp Rules/indexes, phát hành/cutover DNS và nhập dữ liệu theo từng UID cần phê duyệt riêng. Các ca Authentication còn mở trong ROADMAP, AUTH-FIX-01 trên iPhone thật và nghiệm thu Migration là điều kiện trước release.

## PROD-02 · Khởi tạo Firebase Production và chuẩn bị migration · 14/12/2026

- Firebase CLI tạo `Nail Spa Production` / `nail--prod` bằng tài khoản Gmail cá nhân. Cloud Resource Manager xác nhận quyền Owner và project không thuộc organization. Firestore `(default)` là Native Standard tại `asia-southeast1` và xác nhận free tier. Rules active `b1017d7c-eb8f-4b3c-b372-b204ee920ca1` khớp deny-all. Cloud Billing API đang tắt, project được tạo theo chế độ mặc định không liên kết billing.
- Đã tạo Web App và chuẩn bị site `https://nail--prod.web.app`, hiện chưa phục vụ bản app. Firebase CLI đã bật Email/Password và Google, dùng email chủ dự án làm địa chỉ hỗ trợ OAuth. Cấu hình Auth trả đúng `nail--prod.web.app` và `nail--prod.firebaseapp.com`. Chưa thử đăng nhập Google với tài khoản thật.
- Build mode `nail-prod` dùng Web App và origin riêng, bỏ trống `storageBucket`. Chromium xác nhận từng build chỉ chứa Web config của đúng môi trường, và cùng build mở sai origin bị chặn trước request Firebase. Các ca sai API key hoặc ép nguồn dữ liệu DEV vào build PROD đều fail. Cấu hình bootstrap Rules và Hosting có predeploy guard theo project ID. Rules v2 ứng viên kiểm tra UID, email đã xác minh và claim `productionUser`; bộ Rules và indexes mở workspace chờ phê duyệt.
- Script Admin SDK nội bộ kiểm tra sáu nhóm JSON, xác minh project + email Google + UID, dry-run, SHA-256 gắn file và đích, tạo mới theo checkpoint và đối chiếu doanh thu. Auth/Firestore Emulator với dữ liệu giả qua ca sai tài khoản, xung đột, khôi phục checkpoint, chạy lại không trùng, truy cập theo claim và đọc lại đủ sáu nhóm. Tính năng export giữ hành vi hiện tại.
- Type-check app/Node, 58/58 test thường, 15/15 schema v2, 1/1 migration Emulator và build DEV/PROD/iPhone Emulator đạt. Build PROD local `mxnimihv-4ee176`. Audit đầy đủ/runtime đều 0 mục và cài sạch theo CI với `--ignore-scripts` đạt. `npm ci --strict-allow-scripts` trên npm máy nhà vẫn gặp mục `fsevents` ở cả baseline và thay đổi này.
- Chờ phê duyệt mở điểm đăng nhập Google để tạo UID, xác nhận dry-run trước khi nhập thật, rồi phê duyệt indexes, Roles/Rules truy cập và phát hành Hosting. [Quy trình PROD-02](PROD-02.md)

## MIGRATION-FIX-01 · Tương thích bản xuất legacy

- Script bỏ trường `dob` nếu nguồn lưu chuỗi rỗng và giữ kiểm tra lịch đối với ngày sinh có giá trị. Bộ mã hóa chuyển giới hạn theo caller cho biến thể dịch vụ, giữ mặc định 6 của v1. Migration và đường đọc/ghi Firestore v2 xử lý đủ 8 biến thể. Không cần đổi UI hoặc Rules.
- Bản xuất thật được giữ nguyên SHA-256. Dry-run chuẩn hóa 4 trường `dob` trống và chuẩn bị 1 danh mục **Chưa phân loại** theo ID `cat-design` cho 8 dịch vụ đang tham chiếu. Giữ toàn bộ tên trên 287 giao dịch và không thêm `customerId`. Đối chiếu 286 hóa đơn, 1 lịch hẹn, 4 khách hàng, 59 dịch vụ, 6 danh mục gốc, 1 bộ cài đặt, 1.263 dòng dịch vụ và doanh thu 104.055.350 đồng.
- Regression trên Auth/Firestore Emulator với fixture giả kiểm tra giữ liên kết danh mục, ID và giá, đọc lịch sử không có `customerId`, tiếp tục từ checkpoint và chỉnh sửa dịch vụ 8 biến thể. Chromium mở đủ giá, lưu dịch vụ và hiển thị tên trên hóa đơn legacy. Dry-run chỉ đọc đối với UID đã xác minh trên Firebase PROD trả `existingDocuments: 0`. Chờ phê duyệt trước khi import thật.

## MIGRATION-02 · Nhập dữ liệu đã duyệt vào Production

- Người dùng duyệt file nguồn và mã phê duyệt. Script đối chiếu project `nail--prod`, tài khoản Google đã xác minh, SHA-256 file nguồn, mã phê duyệt và workspace trống trước khi nhập.
- Script nhập thành công 2.113 document dữ liệu và ghi một document checkpoint. Lượt đọc độc lập đối chiếu Firestore với file gốc đạt 286 hóa đơn, 1 lịch hẹn, 4 khách hàng, 59 dịch vụ, 7 danh mục, 1 bộ cài đặt, 1.263 dòng dịch vụ và tổng doanh thu 104.055.350 đồng. Checkpoint `offset=2113` khớp SHA-256 nguồn. Xác minh cả hai bộ 8 biến thể, 4 ngày sinh rỗng đã chuẩn hóa và 8 liên kết tới `cat-design`; giữ tên khách và `customerId` vắng mặt trên 287 giao dịch.
- Rules active vẫn là deny-all và tài khoản chưa có `productionUser`. Chờ quyết định kích hoạt Production.

## PROD-03A · 15/12/2026

- Phạm vi được duyệt gồm trang đăng nhập Google riêng cho Nail Spa Production. Xem [quy trình](PROD-03A.md). Firestore tiếp tục deny-all và tài khoản chờ kích hoạt.

## UI-BILL-REDESIGN-01 · Chi tiết hóa đơn · 16/12/2026

- Đưa chi tiết hóa đơn lên top layer bằng dialog native. Overlay phủ App Shell, khóa cuộn nền và chừa safe area cho panel. Vùng nội dung cuộn riêng với footer thao tác cố định trong panel.
- Bố cục hóa đơn dùng Bai Jamjuree, nền đỏ rượu vang và kem. Giữ tổng tiền đã lưu, cách hiện giảm giá và biến thể dịch vụ. Ảnh PNG và cửa sổ in chỉ chứa nội dung hóa đơn.
- Playwright trên Chrome localhost với dữ liệu giả đã qua ở 320, 375, 390, 430, 768, 1024 và 1440 px. Đã kiểm tra safe area mô phỏng, focus, cuộn hóa đơn 24 dòng, ảnh PNG và định dạng cửa sổ in. Type-check và build đã qua. Chờ nghiệm thu, gồm Safari/iPhone thật và hộp thoại in hệ thống.

### Luxury Boutique Receipt

- Header kem dùng nguyên logo master 1:1 từ assets. Bố cục làm nổi bật tổng thanh toán, khu vực Vietcombank và lời cảm ơn. Footer còn Đóng và Lưu ảnh hóa đơn.
- VietQR động tạo trong trình duyệt bằng `qrcode-generator@2.0.4`, mã hóa tài khoản nhận, tổng tiền VND đã lưu và mã hóa đơn. Luồng này không gọi API thanh toán hay ghi nhận trạng thái giao dịch.
- Chrome localhost với dữ liệu giả đạt ở 320/375/390/430 px và các chiều rộng desktop đã kiểm tra. ZXing giải mã QR từ giao diện và hai PNG xuất thật, đối chiếu tài khoản, tổng tiền, nội dung và CRC. PNG 24 dòng chứa phần cuối hóa đơn. Type-check, build và npm audit đầy đủ/runtime đạt. Chờ nghiệm thu trên iPhone thật và trong ứng dụng ngân hàng. Logo master đã đối chiếu với Git, chưa so byte với tệp đính kèm.

### UI-BILL-SAVE-01

- Chuẩn bị PNG khi mở hóa đơn để gọi chia sẻ tệp `image/png` ngay trong lần chạm Lưu. Hủy chia sẻ kết thúc im lặng. Trình duyệt thiếu hỗ trợ chia sẻ tệp vẫn tải PNG.
- Playwright Chrome và WebKit đạt với Web Share API mô phỏng, gồm kích hoạt người dùng, hủy và tải thực tế khi thiếu hỗ trợ. Type-check và build đạt. Cần nghiệm thu native Share Sheet, Lưu hình ảnh vào Photos, chia sẻ sang ứng dụng nhắn tin và hóa đơn dài trên iPhone PWA thật.

### NOTI-02 · Nền tảng thông báo DEV

- Worker riêng tại `workers/push-dev`, dùng D1 cho thiết bị và giới hạn một lần gửi thử mỗi phút theo UID. Token phải đúng project `nail--dev`, email đã xác minh và có `stagingTester`. Cron chỉ dọn đăng ký và hạn mức hết hạn. Payload thử không chứa lịch hẹn.
- Worker nhận VAPID qua secrets. Trong thư mục Worker, chạy `npm ci --ignore-scripts`, `npm test`, `npx wrangler@4.174.0 d1 migrations apply DB --local` và `npx wrangler@4.174.0 dev --local`. Khi cần khóa local, `node generate-vapid.mjs contact@example.com` ghi cặp khóa vào `.dev.vars` đã ignore và từ chối ghi đè. Không dùng lại cặp khóa giữa môi trường.
- Mock token/D1/provider và Service Worker đạt. Wrangler local chạy migration, chặn origin PROD và chạy Cron dọn dẹp. Build có cấu hình push Staging giữ coordinator hiện tại, build thường loại handler DEV. Mã hóa/ký thử trên Node local ghi nhận p95 4 ms sau khởi động, lượt đầu khoảng 15 ms theo thời gian thực. Cần đo CPU trên Workers Free và thử iPhone thật sau khi được duyệt triển khai DEV.
- Trước khi triển khai, cần duyệt Worker Free, D1 DEV riêng, secret bindings và URL `NAIL_PUSH_DEV_ORIGIN`. Firebase vẫn Spark. Chưa provision, deploy hoặc bật lịch gửi nghiệp vụ.

### NOTI-02-CLOUD · Worker DEV · 16/12/2026

- Worker `nail-orangeui-push-dev` tại `https://nail-orangeui-push-dev.nail-orangeui-dev.workers.dev`, phiên bản `dd7380d6-9a7b-4f93-803a-a3628cd591ac`. D1 DEV cùng tên, ID `fb16a4b8-b463-48f6-ab20-0b2417262b06`, vùng APAC, đã áp dụng `0001_push.sql`. VAPID nằm trong Worker Secrets. Giữ Cloudflare Free và Firebase Spark.
- Qua kiểm thử token Firebase DEV thật, email chưa xác minh, thiếu `stagingTester`, origin PROD, cách ly UID, đăng ký/thu hồi thiết bị và giới hạn gửi. Hai Web Push thật qua Mozilla Autopush đã nhận và giải mã độc lập đúng payload mẫu. Worker tail ghi lượt gửi thành công 5 ms CPU, dưới mức 10 ms Free trong mẫu thử. Đã dọn tài khoản, subscription và hạn mức thử.
- Chờ nghiệm thu iPhone PWA. Chưa deploy Firebase Hosting DEV hoặc bật ba nghiệp vụ thông báo tự động.

### NOTI-03 · Lịch hẹn · Kiểm thử local

- Chỉ gửi lịch mới, nhắc 24 giờ và nhắc 2 giờ. Sau xác nhận ghi, app gửi ID lịch như tín hiệu đồng bộ. Worker đọc lại theo UID đã xác thực, đối soát `updatedAt` và mốc đến hạn mỗi phút. D1 giữ tùy chọn từng thiết bị, lease, retry và trạng thái chống trùng. Thông báo nhắc hết hạn sau tối đa 120 giây và TTL giảm theo thời gian còn lại. Deep link mở chi tiết chỉ sau xác thực đúng UID.
- Đã kiểm tra tài khoản Cloudflare không có subscription trả phí, Worker ID `26e7b21e2dd1416fa81f9e378dd0d19d` và issuer discovery `https://oidc.cloudflare.com/accounts/2c2e8dc932e70d94def326e364453244/federated`. Cloudflare công bố Federated Credentials open beta. Quyền chạy binding thật trên tài khoản Free và CPU của luồng mới vẫn cần nghiệm thu trên Worker DEV.
- Cấu hình WIF dự kiến cố định subject `worker:26e7b21e2dd1416fa81f9e378dd0d19d`, execution `deployed`, audience `https://iam.googleapis.com/projects/335177231823/locations/global/workloadIdentityPools/nail-workers/providers/cloudflare-dev`. Chỉ principal đó được impersonate `nail-push-reader@nail--dev.iam.gserviceaccount.com`. Role tùy chỉnh chỉ có `datastore.entities.get`, `datastore.entities.list`, với IAM condition `resource.name == "projects/nail--dev/databases/(default)"`. Binding dùng scope Datastore và Cloudflare tái sử dụng access token ngắn hạn bên ngoài Worker. Chưa tạo IAM hay bật binding cloud.
- D1 migration chỉ chạy local. Kiểm thử đồng hồ giả, Firestore Emulator và mock bao gồm thay đổi giờ, hủy/chuyển hóa đơn, khoản trễ, nhiều thiết bị, chéo UID, token sai, quyền ghi không được cấp cho client và retry/chống trùng. Chờ kiểm tra quyền ghi bị từ chối với service account thật, giới hạn truy vấn, tải cao trên Workers Free và iPhone PWA.

### NOTI-03-CLOUD-A · DEV · 17/12/2026

- Bật IAM API trên nail--dev với billing tắt. Tạo service account nail-push-worker-dev và custom role nailPushFirestoreReadDev gồm datastore.entities.get và datastore.entities.list, ràng buộc vào database (default). OAuth đọc DEV thành công; cập nhật và xóa trả 403. Khóa đi qua bộ nhớ vào Worker Secret, không tạo file. Sau rollback đã xác minh khóa bị vô hiệu hóa.
- D1 áp dụng 0002 theo hướng cộng thêm, giữ subscription. Phiên bản d3f7310e-bda3-4def-8eca-2891084874e0 gửi và giải mã thực tế BOOKING_CREATED đúng một lần. Hai reminder chưa nhận trong cửa sổ thử. Mẫu tổng hợp 15 lượt có P50 3,487 ms và P99 11,917 ms, chưa tách cold/warm. OAuth mock đạt cache, refresh và vô hiệu cache khi gặp 401. Worker test 9 pass, 1 Emulator skip.
- Đã rollback về dd7380d6-9a7b-4f93-803a-a3628cd591ac, khôi phục Cron dọn dẹp 15 20 * * *, giữ migration 0002 và dọn fixture Firestore, Auth, D1. Giữ Firebase Spark và Workers Free.
- Khi nghiệm thu lại, đo riêng OAuth cold/warm, Cron và Web Push theo invocation. Xoay khóa bằng cách chuyển khóa mới qua stdin vào Secret, kiểm thử trước khi vô hiệu/xóa khóa cũ. Khi cần thu hồi khẩn cấp, vô hiệu khóa và gỡ IAM binding để chặn cả access token còn hiệu lực.

### NOTI-03-PERF-FIX · Local · 17/12/2026

- Lần thử Cloud trước chỉ có BOOKING_CREATED trong D1, hai fixture reminder dựa hoàn toàn vào Cron mới. Trigger bị rollback trước khi hết thời gian lan truyền tối đa 15 phút. Đây là nguyên nhân khả dĩ nhất. Nhóm Analytics 00:39 UTC có 15 invocation thành công, P50 3,487 ms và P99 11,917 ms; không có mẫu lúc 00:40. API log chi tiết trả 403 nên chưa xác minh event Cron và CPU từng bước.
- Cron xử lý job đã xếp hàng trước, đối soát rồi xử lý thêm tối đa một lô. Mỗi lô tối đa 16, ưu tiên hạn gần nhất, không lấy job hết hạn. Đối soát nhìn trước 60 giây và giữ dung sai 120 giây. Giữ cache CryptoKey/OAuth, bỏ parse khóa lúc refresh, cache VAPID theo origin và giữ mã hóa riêng cho từng thông báo.
- Local 12 pass, 1 Emulator skip; Cron giả lập gửi 25 job đến hạn trong một tick và xếp job phút tiếp theo. Wrangler dry-run đạt. Cloud vẫn ở bản rollback, không tạo khóa hoặc deploy.
- Lần đo cloud sau phê duyệt cần xác nhận ít nhất hai Cron tick thực tế trước khi tạo fixture. Tách invocation OAuth cold, cache hit, refresh, Firestore read/query, D1, Cron và Web Push bằng fixture giả; đọc CPU và wall time ở trường riêng. Sau đó đo end-to-end theo tải đơn và dồn job, kiểm tra exceededCpu, số lượt đọc và job còn hạn.

### NOTI-03-CLOUD-RETEST · DEV · 17/12/2026

- Bản thử 79f05946-4166-4b51-bcc3-621130cd948c ghi nhận hai tick Cron đúng phiên bản trước khi tạo fixture, lúc 01:12 và 01:13 UTC. Analytics xác nhận lần thử trước rollback lúc 00:41 UTC, trước tick mới đầu tiên lúc 00:44 UTC trên bản đã rollback.
- Nghiệp vụ PASS. Autopush nhận và giải mã 11 thông báo gồm một lịch mới và 10 reminder cùng hạn đủ hai loại. D1 xác nhận đổi giờ, hủy, mô phỏng chuyển hóa đơn, chống trùng và hết hạn. Đã dọn 29 tài liệu Firestore, 1 tài khoản Auth và dữ liệu D1 của fixture.
- Biên CPU FAIL theo Wrangler tail. Cron 2 ms CPU lúc rỗng, tối đa 8 ms CPU và 9.923 ms wall khi có tải. RPC refresh lịch 1–6 ms CPU, deliver tối đa 14 ms CPU và 1.912 ms wall ở cùng invocation, reconcile tối đa 21 ms CPU và 4.389 ms wall. OAuth trao đổi thực tế đã hoạt động, chưa có phép đo tách riêng cache hit, cold hoặc làm mới vì hết hạn. Không dùng wall time thay CPU.
- Đã rollback về dd7380d6-9a7b-4f93-803a-a3628cd591ac, phục hồi Cron dọn dẹp 15 20 * * * và thu hồi khóa DEV mới. Giữ migration, subscription, Spark và Workers Free.

### NOTI-03-CPU-SPLIT · Local

- Dùng Service Bindings loopback hiện có để Cron gọi AppointmentTask, sau đó tách mỗi trang đối soát và bước chuẩn bị gửi sang AppointmentWork RPC. Mỗi trang tối đa 10 lịch, tối đa 4 trang mỗi truy vấn logic và giữ giới hạn 40 lịch. Sau bước chuẩn bị, deliver vẫn đọc lại lịch từ Firestore và xác nhận lease, thiết bị, opt-in và TTL trước khi gửi. Không thêm Queue hoặc migration.
- Wrangler dry-run và workerd smoke với nested RPC, D1 local, Firestore mock đạt. Node test đúng phạm vi 8 pass, 1 Emulator skip. Test race đổi giờ/hủy giữa hai RPC không gửi.
- CPU process local trung bình mỗi phép đo, không tính wall time: OAuth cold 1,511 ms, warm 0,003 ms, refresh 0,833 ms, Firestore parse 10 docs 0,059 ms, SQLite transaction 30 upsert 0,025 ms, Web Push mã hóa 1,219 ms. OAuth, Firestore và provider dùng mock; SQLite là surrogate. Đây không phải CPU Workers Free, nên biên 7–8 ms còn chờ đo cloud theo RPC.
- Với một UID bật đủ reminder, khoảng 4.320 Firestore reads tối thiểu/ngày và 7.200 lượt Cron/RPC quan sát được/ngày khi mỗi truy vấn trả một trang, chưa tính gửi, lịch dày hoặc thao tác app. Mỗi lần gửi đủ điều kiện giữ hai booking reads và một services query. Cron gọi tối đa 40 RPC trực tiếp mỗi tick. Workers Free không cần Queue mới hoặc phí bổ sung trong quota. D1 giới hạn 5 triệu rows read và 100.000 rows written/ngày, Firestore Standard free 50.000 reads/ngày dùng chung với app.
- Chưa deploy hoặc tạo credential/tài nguyên. Bước nghiệm thu cần đo riêng reconcilePage, prepareDelivery, deliver và Cron ở tải dồn, đối chiếu số lượt đọc/ghi và kiểm tra max CPU cùng exceededCpu.

### NOTI-03-CPU-SPLIT-CLOUD · DEV · 17/12/2026

- Bản thử bad377aa-2fdf-4539-8075-2f92792e9640 chạy đủ hai tick Cron thực tế trước fixture. Wrangler tail ghi AppointmentTask và AppointmentWork thành invocation RPC riêng. Max/P95/P99 theo tail (ms, mẫu nhỏ): prepareDelivery 4/4/4, reconcilePage 12/12/12, reconcile 10/10/10, refresh 13/13/13, deliver 14/14/14. Analytics toàn phiên theo event: RPC 19,078/13,606/19,078 ms, Cron 12,621/12,621/12,621 ms, không ghi nhận exceededCpu trong mẫu. Không tách được OAuth cold, warm, refresh cloud.
- Tải 25 reminder cùng hạn và 1 lịch mới. D1 ghi 26 job sent ở lần thử đầu, Autopush nhận và giải mã 17/26 gồm đủ ba loại. Job đổi giờ chuyển mốc, hủy và chuyển hóa đơn bị vô hiệu, không ghi nhận trùng hoặc gửi fixture hết hạn. Thay đổi đúng giữa hai RPC chỉ xác minh local. Dọn 59/59 tài liệu Firestore, 1/1 Auth và các hàng D1 giả lập.
- Không đạt dưới 10 ms và không xác nhận giao đủ tải dồn. Giữ 0002, subscription, Spark và Free. Đã rollback dd7380d6-9a7b-4f93-803a-a3628cd591ac, trả lịch dọn dẹp 15 20 * * * và xác minh không còn khóa DEV hoạt động. Dừng tối ưu theo quyết định nghiệm thu.

### RELEASE-PREP-01 · Hóa đơn DEV

- Push mặc định tắt. Staging chỉ bật lại nếu chủ động đặt NAIL_PUSH_DEV_ENABLED=1 với origin Worker DEV hợp lệ. Giữ toàn bộ source và checkpoint Push. Build thử với URL Worker còn trong env và flag 0 xác nhận bundle và Service Worker không có UI, đăng ký subscription, endpoint hoặc handler Push.
- Type-check, build Staging và 15 test Auth/PWA/config đạt. WebKit 390px kiểm tra logo, VietQR, PNG Web Share có user activation, hủy chia sẻ không tải file, PNG fallback và hiển thị lịch hẹn giả. Bundle DEV hiển thị Auth gate khi giả lập origin DEV và không gọi Worker. Logo trong build trùng SHA-256 với asset gốc. Quét source được Git quản lý, file chưa track không bị ignore và dist-staging không thấy dấu hiệu credential hoặc khóa JSON.
- Sẵn sàng chờ phê duyệt deploy Firebase Hosting DEV. Cần nghiệm thu native Share Sheet, Photos và cài đặt/cập nhật PWA trên iPhone thật. Chưa deploy, commit hoặc push.

### RELEASE-DEV-01 · Firebase Hosting DEV

- Đã deploy riêng Hosting site nail--dev từ dist-staging đã nghiệm thu, build mxqwa8ml-4fb4f6. Kiểm tra live HTTP 200, manifest, toàn bộ JS và Service Worker trùng file local; WebKit hiển thị Auth gate, chạy kiểm tra cập nhật và đọc đúng build từ Service Worker active. Không thấy mã Push hoặc request Worker.
- Đang chờ nghiệm thu iPhone thật. Không ghi Firestore, sửa Rules, deploy PROD, commit hoặc push.

### VERCEL-CLEANUP-01 · Kiểm tra trước khi ngắt Git Integration

- Đăng nhập lại Vercel CLI qua trình duyệt. API xác nhận tài khoản omega-cop, project nail-orange-ui liên kết omega-cop/Nail-OrangeUI, Production Branch main và Git deployments đang bật. Ignored Build Step hiện bỏ qua develop và ai-guard/*; lịch sử gần đây xác nhận các nhánh này bị CANCELED. Workflow Firebase Hosting DEV chỉ chạy khi push develop.
- Domain nail-orange-ui.vercel.app trả HTTP 200 và deployment Production dpl_CLLvh5tMzKERfhT6emGfe7EkzS6y ở trạng thái READY. Project không có Deploy Hook và có sáu biến Firebase Web App cho Preview. Có thể ngắt repository ở cấp project để dừng deploy từ Git và giữ deployment/domain đang phục vụ. Chờ phê duyệt trước khi ngắt.
- Người dùng xác nhận nghiệm thu iPhone build mxqwa8ml-4fb4f6. Build lại Staging cục bộ với Push tắt đối chiếu đủ 46 file sau khi quy đổi build ID, tên chunk, revision precache và tên biến trong bộ nạp Service Worker. Chín file chính trên DEV trùng byte với artifact đã nghiệm thu. Bản dựng không chứa dấu hiệu Worker Push. Không chạy lại QA.
- Quét 396 file Git theo dõi hoặc chưa theo dõi và không bị ignore. Không thấy dấu hiệu credential, khóa JSON service account hoặc bản xuất dữ liệu khách hàng. .env.example chỉ có tên biến và giá trị rỗng. .env.local, .dev.vars và artifact được Git ignore. Source VietQR chứa thông tin nhận tiền đã hiển thị trên hóa đơn. Chưa stage, commit, push hay đổi cấu hình dịch vụ.

### RELEASE-SYNC-01 · Checkpoint đồng bộ GitHub

- Phê duyệt đồng bộ source hóa đơn đã nghiệm thu trên iPhone ở build DEV mxqwa8ml-4fb4f6 lên nhánh ai-guard/release-bill-01. Giữ logo gốc, VietQR động, Web Share và source Push tạm hoãn. Push mặc định tắt.
- Dùng kết quả đối chiếu artifact và cấu hình Vercel từ VERCEL-CLEANUP-01. Nhánh thuộc bộ lọc bỏ qua build Vercel và nằm ngoài bộ lọc deploy Firebase Hosting DEV. Phạm vi chỉ gồm source và checkpoint.

### PROJECT-WORKFLOW-01 · Đồng bộ source và nguồn phát hành

- Bổ sung quy trình hai máy vào AGENTS.md. GitHub là nguồn chuẩn. Giữ cổng phê duyệt merge main và deploy PROD.
- Dùng guard chung trong workflow Hosting DEV và predeploy DEV/PROD. Guard kiểm tra working tree sạch, tip GitHub của develop/main, môi trường, SHA PROD được người dùng duyệt và SHA-256 artifact. Metadata chứa SHA, build ID và đích build. Config CLI khác hoặc API trực tiếp vẫn có thể bỏ qua hook nếu tài khoản có quyền.
- Type-check và 59/59 test local đạt. Fixture xác nhận source sạch đã đồng bộ được chấp nhận và chặn source bẩn, commit chưa push, sai đích, PROD thiếu phê duyệt và artifact bị sửa. Bắt đầu từ checkpoint 2b2afe3 trên ai-guard/release-bill-01. Build DEV nghiệm thu gần nhất là mxqwa8ml-4fb4f6. Giai đoạn này không phát hành build mới.

### UI-UPGRADE-02A · Tích hợp icon 3D

- Đã tích hợp đủ tám WebP gốc qua `Icon3D` trong worktree riêng `ai-guard/ui-upgrade-02a` từ `origin/develop` tại `700f107`. Giữ nguyên working tree ADMIN-MINI-01, logic xếp hạng và cơ chế Push.
- Type-check, build PWA local `mxu7cqes-666c9a` và `git diff --check` đạt. Edge và WebKit qua 320, 375, 390, 430 và 1440 px với dữ liệu giả, gồm trạng thái trống, Top 3 và hộp thoại lịch hẹn giả lập. Chờ nghiệm thu trực quan. Chưa commit, push hoặc deploy.

### UI-UPGRADE-02A-FIX-02 · Phản hồi sau khi tạo hóa đơn

- Mở chi tiết theo ID đã lưu và hiện toast sau khi xác nhận tạo mới. Giữ luồng sửa, chuyển lịch và xuất ảnh. Không đọc thêm Firestore để mở chi tiết.
- Edge và WebKit đạt ở 320, 390 và 1440 px với dữ liệu giả. Kiểm tra chờ xác nhận, thất bại, submit liên tiếp, ID, toast, giảm chuyển động, đóng hộp thoại và tải PNG. Type-check, PWA local `mxu8chgg-7bfc6a` và `git diff --check` đạt. Chờ nghiệm thu iPhone thật. Chưa commit, push hoặc deploy.

### UI-UPGRADE-02A-FIX-03 · Toast khi sửa và xóa hóa đơn

- Dùng lại toast sau xác nhận sửa hoặc xóa. Kiểm tra thành công, lỗi ghi, hủy xóa và luồng tạo trên Edge (Chromium) và WebKit ở 390 px với dữ liệu cục bộ. Type-check, PWA local mxu8kniv-0e7c44 và git diff --check đạt. Chờ nghiệm thu localhost. Chưa commit, push hoặc deploy.

### UI-UPGRADE-02A-FIX-04 · Input giảm giá

- Giảm giá 0 hiển thị ô trống với placeholder 0. Chuẩn hóa số 0 đầu cho VNĐ và %, giữ nguyên giá trị số khi tính và lưu.
- Edge và WebKit tại 390 px đạt ca nhập, xóa, chèn số có 0 đầu, đổi đơn vị, mở lại và kiểm tra tổng tiền. Type-check và git diff --check đạt. Chờ nghiệm thu localhost.

### UI-UPGRADE-02A-FIX-05 · Âm thanh khi tạo hóa đơn

- MP3 gốc khớp byte và có trong precache PWA. Mở khóa Web Audio lúc gửi form, chỉ phát sau xác nhận tạo mới. Edge xác minh phát thật; WebKit Windows thiếu AudioContext nên kiểm tra luồng bằng giả lập. Chờ nghiệm thu iPhone PWA.
- Type-check, PWA local mxu9af0s-c79269 và git diff --check đạt. Chưa commit, push hoặc deploy.

### UI-UPGRADE-02A-FIX-06 · Toast dùng chung

- Áp dụng SuccessToast cho lịch hẹn, khách hàng, dịch vụ, danh mục và cài đặt sau xác nhận ghi. Giữ điều hướng, hộp thoại và phạm vi âm thanh Cashier.
- Edge và WebKit ở 390 px đạt các ca thành công, lỗi ghi giả lập và hủy. Regression hóa đơn, giảm giá và Cashier đạt trên Edge. Type-check, PWA local mxu9kl39-ed2a6a và git diff --check đạt. Chưa commit, push hoặc deploy.

### UI-UPGRADE-02B · Dừng trước phát hành DEV

- Baseline local và GitHub develop cùng 700f107d8f668ed01c0382eba7324637c6f032bc. Ruleset yêu cầu PR và check verify. Pipeline DEV đang bật. Site hiện phục vụ build mxrix01q-e4d4a3 của baseline.
- Lỗi chặn phát hành tái hiện bằng fixture cục bộ: khi chuyển lịch hẹn, lỗi ghi lúc xóa lịch nguồn để lại hóa đơn đã tạo. Nhấn Lưu lần hai tạo hóa đơn thứ hai, lịch nguồn vẫn còn. Cần xử lý chuyển lịch an toàn khi retry trước khi tiếp tục phát hành.
- Local type-check, PWA mxu9kl39-ed2a6a, git diff --check và 59/59 test đạt. Bundle JS chính gzip 295.102 → 334.879 byte. Cả hai build cùng cảnh báo Vite 500 kB. Candidate precache thêm MP3 80.248 byte.
- Nguồn MP3: [som_matricula · u_oepgi4ep3v](https://pixabay.com/sound-effects/som-matricula-464025/), [Pixabay Content License](https://pixabay.com/service/license-summary/). Asset dùng làm phản hồi trong ứng dụng. Chưa đồng bộ WIP, chưa tạo PR, deploy hoặc ghi thử DEV; ADMIN-MINI-01 được giữ riêng.

### UI-UPGRADE-02B · Sửa P0 chuyển lịch thành hóa đơn

- Tái hiện trên baseline 700f107: xóa lịch ghi lỗi nhưng form báo xong, reload thấy lại lịch và chuyển lần nữa tạo hóa đơn thứ hai. UI Upgrade làm lỗi lộ ngay khi retry trong form do đã trả false khi xóa thất bại.
- Local Storage dùng một snapshot hóa đơn/lịch theo UID, ghi nguyên tử bằng một setItem và khóa Web Locks giữa các tab. Hai khóa cũ chỉ dùng đọc nếu chưa có snapshot. Không xóa hay gộp hóa đơn tồn tại. Firestore giữ transaction DB-05/DB-07 và ID đích theo lịch, giữ mã thao tác cho cùng bản nhập qua reload trong phiên tab. Phản hồi thành công chỉ hiện sau xác nhận và không phát lại cho chuyển đổi đã hoàn tất.
- Edge/WebKit 390 px đạt ghi lỗi, mất xác nhận, reload, offline, submit liên tục, hai tab và doanh thu mẫu. Edge đạt popup đúng ID, Cashier một lần, tải PNG và regression tạo hóa đơn/giảm giá. Unit 65/65, Firebase Emulator v2 16/16, type-check, PWA local mxua938c-7733b2 và git diff --check đạt.
- Trong phần tăng 39,8 kB gzip trước P0, bỏ thử tám WebP nhúng khỏi JS giảm khoảng 38,6 kB. MP3 là asset riêng 80,2 kB. Không tối ưu bundle trong đợt này. Chờ nghiệm thu localhost, chưa commit, push, PR, deploy hoặc ghi DEV/PROD.

### UI-UPGRADE-02B · Phát hành DEV đã nghiệm thu kỹ thuật

- [PR #23](https://github.com/omega-cop/Nail-OrangeUI/pull/23) qua [verify](https://github.com/omega-cop/Nail-OrangeUI/actions/runs/50478030177), squash merge vào develop tại 0eb025674aad66710e38089203bfaee179c0ebf1. [Pipeline Hosting DEV](https://github.com/omega-cop/Nail-OrangeUI/actions/runs/50478122084) phát hành build mxuao3jn-a342ab. Metadata khớp remote SHA, 47 artifact khớp SHA-256.
- [DEV](https://nail--dev.web.app) PASS trên Edge mobile với tester tạm: tạo/sửa/xóa hóa đơn, chống bấm Lưu trùng, chuyển lịch đúng một hóa đơn 25.000 đồng và không còn lịch nguồn; toast, Cashier, icon 3D, Service Worker và precache MP3 đạt. Đã dọn workspace và tài khoản do task tạo.
- [Firebase PROD](https://nail--prod.web.app) chỉ đọc: build mxrj6p4s-2b4d19 tại 2a6c9650a9659f21aa3ee97cf9668a9457291594. Source dùng CloudApp và transaction Firestore với ID hóa đơn cố định theo lịch, nên không chạy nhánh Local Storage gây P0. Alias Vercel cũ không có metadata để xác minh SHA. Không truy vấn dữ liệu nghiệp vụ, sửa hoặc deploy PROD.
- Local develop khớp GitHub. Checkpoint sau phát hành được đồng bộ riêng trên nhánh ai-guard/ui-upgrade-02a để không kích hoạt deploy lại. ADMIN-MINI-01 giữ nguyên.

### UI-UPGRADE-02D · Preflight Production, chờ phê duyệt

- [PR nháp #24](https://github.com/omega-cop/Nail-OrangeUI/pull/24) từ develop 0eb025674aad66710e38089203bfaee179c0ebf1 (DEV mxuao3jn-a342ab) vào main 2a6c9650a9659f21aa3ee97cf9668a9457291594. [CI verify](https://github.com/omega-cop/Nail-OrangeUI/actions/runs/50478976647) PASS. Tree merge thử khớp DEV, diff 39 file chỉ từ #23. Không có branch protection trên main; PR nháp và không bật auto-merge.
- Preflight chỉ đọc: 42 artifact PROD và 47 artifact DEV khớp SHA-256. Firebase PROD Web App và cấu hình local khớp; auth persistence giữ nguyên, có một tài khoản enabled, email xác minh và productionUser. Rules live khớp cấu hình repo, hai indexes READY, billing tắt. Không cần migration. Quyền Hosting và API Keys cho CLI đã xác minh.
- Rollback chỉ Hosting: version FINALIZED 3db8f30cf5a7c2cf, release live 1797510304878000, build mxrj6p4s-2b4d19. Merge main không kích hoạt Firebase Hosting; PROD chỉ deploy qua guard khi có SHA được duyệt. vercel.json tắt deploy main, Vercel báo bỏ qua DEV và alias cũ giữ asset index-DA5SL_T-.js.
- Dừng trước merge/deploy PROD. Sau khi duyệt, kiểm tra lại hai SHA và CI, phát hành Hosting only; smoke chỉ đọc rồi kiểm tra cập nhật từ icon iPhone hiện có, không xóa dữ liệu hoặc phiên. ADMIN-MINI-01 giữ riêng. Checkpoint đồng bộ trên ai-guard/ui-upgrade-02a, không đổi source PR.

### UI-UPGRADE-02D · Phát hành Firebase Hosting PROD

- Người dùng phê duyệt merge [PR #24](https://github.com/omega-cop/Nail-OrangeUI/pull/24) và Hosting only. [CI verify](https://github.com/omega-cop/Nail-OrangeUI/actions/runs/50478976647) PASS. Tree của main sau merge 8adfc2d4c025cfbec0dd3cda23bf4e0400fc6ac1 khớp DEV đã duyệt 0eb025674aad66710e38089203bfaee179c0ebf1.
- [Firebase PROD](https://nail--prod.web.app) build mxub7v3f-c39dc3 qua guard build/predeploy, version FINALIZED 07bff89dd0edb6ee. Khớp remote SHA và SHA-256 của 43 artifact. Rollback Hosting giữ version FINALIZED 3db8f30cf5a7c2cf của build mxrj6p4s-2b4d19.
- Smoke chỉ đọc trên Edge 390 px đạt trang đăng nhập, mặc định ghi nhớ, manifest, Service Worker active và precache Cashier. Không có request Firestore. Vercel legacy giữ nguyên entry asset; không deploy Vercel. Không sửa Firebase Auth, IAM, billing, schema, Rules, indexes hoặc dữ liệu nghiệp vụ.
- iPhone: lưu bản nháp nếu có, đóng và mở lại từ icon Nail Spa khi online, đợi báo cập nhật và xem build ID trong Cài đặt. Không cần cài lại hoặc xóa dữ liệu Safari. Local main/develop khớp GitHub; checkpoint đồng bộ riêng, giữ nguyên ADMIN-MINI-01.
