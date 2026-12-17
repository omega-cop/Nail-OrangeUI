# STAGING-01 · Nail Spa DEV trên Firebase Hosting

Đích là **https://nail--dev.web.app/**, site mặc định thuộc Firebase project nail--dev. Project dùng Spark, billing tắt. Hostname đã có trong Auth Authorized Domains.

## Quyền tester

- Workspace Staging và Rules DEV v1/v2 yêu cầu custom claim **stagingTester=true**. Rules còn kiểm tra đúng UID, email đã xác minh và các điều kiện dữ liệu hiện có. Màn đăng nhập Staging ẩn đường tạo tài khoản. API Auth vẫn có thể tạo tài khoản tùy theo phương thức đăng nhập, nhưng tài khoản mới chưa có quyền truy cập dữ liệu.
- Xác nhận từng UID được duyệt trong Authentication của đúng project `nail--dev`. Quản trị viên DEV có quyền đọc và sửa người dùng có thể dùng Google Cloud CLI hoặc Cloud Shell. Thay UID trong lệnh và chạy lần lượt để tránh ghi đè thay đổi claim đồng thời. Lệnh giữ các claim khác và không in access token.

```sh
gcloud auth print-access-token | node scripts/setStagingTester.mjs grant "<approved-UID>"
gcloud auth print-access-token | node scripts/setStagingTester.mjs revoke "<approved-UID>"
```

- Sau khi được cấp quyền, giữ phiên đăng nhập và chọn **Kiểm tra lại quyền**. Ứng dụng yêu cầu Firebase cấp ID token mới. Sau khi thu hồi, token đã phát hành có thể còn hiệu lực đến khi hết hạn, thường tối đa một giờ. Khi cần cắt quyền ngay, phối hợp quản trị viên xử lý phiên đang hoạt động và chặn riêng UID đó ở Rules theo phạm vi được duyệt. [Custom claims của Firebase](https://firebase.google.com/docs/auth/admin/custom-claims)
- Tạo bản Rules ghép bằng `node scripts/composeFirestoreV2.ts <file-mới-ngoài-repo> --dev-testers`. Triển khai riêng Rules cho Firestore `(default)` của `nail--dev` sau khi đối chiếu phiên bản đang active và thử trên Emulator. Giữ bản rollback có giới hạn tester nếu site còn mở. Rules ghép DEV cũng áp dụng khi localhost chọn Firestore DEV thật. Localhost dùng Emulator giữ cấu hình riêng.
- Chạy ca quyền trên **Firestore Emulator loopback riêng** với project `demo-nail-staging-testers` và cổng khác Emulator đang dùng. Khi Emulator đã chạy, đặt `FIRESTORE_EMULATOR_HOST=127.0.0.1:<cổng>` rồi chạy `node --test --test-force-exit tests/rules/stagingTester.test.ts`.

## Build và workflow

- Build Command là **node scripts/hosting-release.mjs build dev nail--dev**, với **NAIL_STAGING_ORIGIN=https://nail--dev.web.app**. Cấu hình Firebase chỉ dùng Web App config của nail--dev theo [.env.example](../.env.example). Giữ VITE_DATA_SOURCE trống trong build Staging. Guard kiểm tra origin trước Auth và yêu cầu đúng project DEV. Alias firebaseapp.com không phải origin mở ứng dụng Staging.
- [Cấu hình Hosting DEV](../firebase.hosting-dev.json) chỉ chứa Hosting của site **nail--dev** và Hosting Emulator loopback. Route SPA không có phần mở rộng rơi về index.html. HTML, manifest, service worker và icon DEV được revalidate. Asset có hash dùng immutable. Kiểm tra header thật sau khi phát hành. [Cấu hình Hosting](https://firebase.google.com/docs/hosting/full-config)
- [GitHub Actions](../.github/workflows/firebase-hosting-dev.yml) chỉ chạy khi push develop và repo variable **NAIL_DEV_HOSTING_ENABLED** bằng **true**. Environment **nail-dev-staging** cho phép riêng nhánh develop. Các biến NAIL_DEV_FIREBASE_* lấy từ Web App config. Environment secret **NAIL_DEV_HOSTING_SERVICE_ACCOUNT** chứa khóa service account riêng của Hosting. IAM giới hạn ở Firebase Hosting Admin và API Keys Viewer của project nail--dev. Khi xoay khóa, xác minh workflow dùng khóa mới trước khi xóa khóa cũ. [IAM Firebase Hosting](https://firebase.google.com/docs/projects/iam/roles-predefined-product)
- Guard yêu cầu working tree sạch và HEAD khớp tip GitHub của nhánh develop trước khi build. Hook predeploy kiểm tra lại SHA, đích và SHA-256 từng file trong build-metadata.json. Tác vụ chỉ gọi **firebase deploy --only hosting --project nail--dev --config firebase.hosting-dev.json**. Chỉ bật biến GitHub sau khi vượt cổng tester. Xác minh log deploy và domain sau lượt push. Giữ billing tắt, theo dõi quota Hosting/Firestore trên Spark.

## Vercel cũ

Chỉ cập nhật Ignored Build Step cho project nail-orange-ui để bỏ qua develop. Trước khi đổi, giá trị trống, Production Branch là main và deployment hiện tại là dpl_CLLvh5tMzKERfhT6emGfe7EkzS6y. Nếu cần rollback đã được duyệt, đặt Ignored Build Step về Automatic. Kiểm tra Preview develop bị bỏ qua sau lượt push thực tế. Xử lý điều kiện Vercel Hobby của Production hiện tại trong giai đoạn riêng.

## Dữ liệu demo

Dùng Node của repo và tài khoản quản trị Firebase DEV đã xác thực qua Google Cloud CLI. Thay `<approved-UID>` bằng đúng UID tester đã duyệt. Script chỉ gọi API của `nail--dev` và xác minh UID có claim tester trước khi ghi. Chạy `plan` để xem số lượng và doanh thu dự kiến mà không gọi Firebase.

```sh
node scripts/seedStagingDemo.ts plan
gcloud auth print-access-token | node scripts/seedStagingDemo.ts seed "<approved-UID>"
gcloud auth print-access-token | node scripts/seedStagingDemo.ts verify "<approved-UID>"
gcloud auth print-access-token | node scripts/seedStagingDemo.ts check-clean "<approved-UID>"
gcloud auth print-access-token | node scripts/seedStagingDemo.ts clean "<approved-UID>"
```

Seed dùng danh mục demo riêng, nên lần tạo đầu tiên cần workspace chưa có catalog. Chạy lại cùng UID để kiểm tra hoặc tiếp tục batch còn thiếu. Ngày gốc được lưu trong journal của seed, vì vậy chạy lại không dời lịch. Muốn tạo bộ demo theo ngày mới, chạy kiểm tra dọn trước, đóng các form đang mở, rồi dọn bộ cũ và seed lại. Dọn sẽ dừng nếu thấy bản ghi demo đã sửa, ID bị trùng hoặc bản ghi bên ngoài tham chiếu dữ liệu demo. Các bản ghi khác, cài đặt cửa tiệm và Firestore Rules nằm ngoài thao tác này.

Bộ demo gồm 6 danh mục, 30 dịch vụ, 50 khách, 40 lịch hẹn và 150 hóa đơn. Ghi chú mẫu nằm ở lịch và hóa đơn vì hồ sơ khách chưa có trường ghi chú. Số điện thoại bắt đầu bằng `000000` để nhận diện dữ liệu giả. Từ giao diện, đối chiếu Tổng quan, Hóa đơn, Lịch hẹn, Khách hàng và Dịch vụ sau khi đăng nhập.

## Nghiệm thu sau khi phát hành

1. Đăng nhập bằng tài khoản tester DEV trên hai trình duyệt hoặc hai thiết bị và đối chiếu UID. Nếu được báo chưa có quyền sau khi đã được cấp, chọn **Kiểm tra lại quyền**. Tạo một bản ghi giả rồi xác nhận thiết bị kia nhận dữ liệu. Kiểm tra tài khoản B bị chặn chéo UID, tài khoản chưa được duyệt bị từ chối, và reconnect sau khi ngắt mạng.
2. Mở **https://nail--dev.web.app/** bằng Safari iPhone. Kiểm tra nhãn DEV và build ID trong Cài đặt. Dùng **Chia sẻ → Thêm vào màn hình chính**, mở icon **Nail Spa DEV**, rồi đăng nhập Firebase trong PWA nếu cần. Giữ icon của môi trường đang dùng trên máy.
3. Mở online lần đầu để worker precache. Sau đó thử mở offline, quay lại foreground và nối mạng. Thử hai build cùng origin, xác nhận worker mới chờ khi đang có nháp rồi cập nhật một lần khi an toàn. Kiểm tra tên/icon riêng, build ID và trạng thái lưu.
4. Trong lúc chờ mở Hosting, dùng [HTTPS nội bộ và Emulator](IPHONE_PWA_TEST.md) cho các ca Safari/PWA. Origin nội bộ và domain Hosting có phiên và cache riêng.
