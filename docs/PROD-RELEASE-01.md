# PROD-RELEASE-01

Firebase Hosting Production dùng site `nail--prod` và cấu hình `firebase.hosting-prod.json`. Mã nguồn phát hành đi qua PR Verification vào `develop` và `main`. Vercel giữ bản đang phục vụ, với auto-deploy nhánh `main` bị chặn bằng `git.deploymentEnabled`. Giữ nguyên bản phát hành Firebase DEV trong khi tích hợp nhánh.

## Cổng release

- Cấu hình Web App cục bộ dùng `NAIL_PROD_PROJECT_ID`, `NAIL_PROD_AUTH_DOMAIN`, `NAIL_PROD_API_KEY`, `NAIL_PROD_MESSAGING_SENDER_ID`, `NAIL_PROD_APP_ID` và `NAIL_PROD_STORAGE_BUCKET` để trống. Giá trị thực tế lưu trong `.env.nail-prod.local`.
- Sau khi người dùng duyệt triển khai SHA cụ thể, đặt `NAIL_PROD_APPROVED_SHA` bằng SHA đó trong phiên shell dùng cho cả build và deploy. Từ working tree sạch tại tip `main` trên GitHub đã qua CI, chạy `node scripts/hosting-release.mjs build prod nail--prod`. Luồng Hosting dùng `firebase deploy --only hosting --project nail--prod --config firebase.hosting-prod.json`. Hook đối chiếu lại SHA đã duyệt, project đích, build ID và SHA-256 từng file với `build-metadata.json`. Xác minh Web App PROD, origin, manifest, service worker, build ID và danh sách tài nguyên. Build PROD chỉ mount workspace Firestore.
- Dùng bộ Rules từ `node scripts/composeFirestoreV2.ts .firebase/firestore.prod.rules --prod-users` và `firebase.firestore-prod.json`, với đích duy nhất là `nail--prod`. Kiểm tra cách ly UID và từ chối khi thiếu phiên, email xác minh hoặc claim. Chờ indexes `READY` trước khi mở truy cập.
- Xác nhận phiên bản Firebase Hosting trước release và giữ phiên bản này để rollback. Đọc lại dữ liệu từ Firestore, đối chiếu với checkpoint của lượt migration đã duyệt, rồi cấp `productionUser` duy nhất cho tài khoản được duyệt. Smoke test dùng lượt đọc, dữ liệu nghiệp vụ giữ nguyên.

Biến phê duyệt ghi nhận SHA đã được người dùng duyệt trong quy trình vận hành. Quyền deploy hiện có vẫn do Firebase kiểm soát. Người có quyền Hosting có thể bỏ qua hook nếu dùng config khác hoặc gọi API trực tiếp. Metadata dùng để truy xuất và đối chiếu artifact, không phải chữ ký độc lập.

## Rollback

Khóa truy cập Firestore bằng config `firebase.firestore-prod-bootstrap.json` đã duyệt cho project `nail--prod`. Sau khi xác nhận Rules deny-all đã active, gỡ riêng claim `productionUser` của UID đã được cấp và thu hồi refresh token của UID đó nếu cần vô hiệu hóa phiên. Dùng **Hosting → Release history → Roll back** để khôi phục phiên bản trang đăng nhập đã ghi nhận từ trước release. Giữ Firestore, indexes và checkpoint để đối chiếu. Service worker đã cài có thể còn phục vụ app shell cũ trên thiết bị, trong khi Rules deny-all chặn các thao tác dữ liệu phía server.

## Nghiệm thu iPhone

1. Mở `https://nail--prod.web.app/` trong Safari, đăng nhập Google bằng tài khoản được duyệt và giữ **Ghi nhớ trên thiết bị tin cậy**.
2. Xem build ID trong Cài đặt, kiểm tra Tổng quan và dữ liệu đã nhập bằng thao tác đọc.
3. Thêm vào Màn hình chính, mở từ icon Nail Spa, đăng nhập nếu lần đầu mở app chưa có phiên, rồi vuốt tắt và mở lại cùng icon. Kiểm tra khôi phục phiên và build ID.
4. Trong lần cập nhật được duyệt tiếp theo, mở lại PWA online và xác nhận build ID đổi, giao diện khôi phục đúng tài khoản.
