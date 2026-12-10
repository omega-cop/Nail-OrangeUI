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
