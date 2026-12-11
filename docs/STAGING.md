# STAGING-01 · Nail Spa DEV trên Firebase Hosting

Đích là **https://nail--dev.web.app/**, site mặc định thuộc Firebase project nail--dev. Project đang ở Spark với billing tắt. Hostname đã có trong Auth Authorized Domains. Giao diện Staging đang chờ mở sau khi duyệt và kiểm tra giới hạn tester.

## Điều kiện trước phát hành

- Giới hạn dữ liệu DEV bằng custom claim **stagingTester=true** trên các UID đã duyệt. Chỉ quản trị viên DEV được cấp/thu hồi claim. Đề xuất bổ sung điều kiện này vào cả Rules v1/v2 của DEV, giữ kiểm tra UID, email đã xác minh và các kiểm tra schema/revision. Giao diện Staging cũng cần chặn trước khi mở workspace nếu thiếu claim và ẩn đường tự đăng ký. Cho phép đăng nhập lại hoặc refresh ID token để đồng bộ claim.
- Rules hiện tại cách ly theo UID và yêu cầu email đã xác minh, nhưng chưa phân biệt tester. API Auth cũng chưa tắt client signup. Chặn giao diện hoặc thêm Authorized Domain riêng không ngăn truy cập SDK trực tiếp. Việc siết Rules sẽ ảnh hưởng cả truy cập localhost dùng Firebase DEV, nên cấp claim cho các UID thử được duyệt trước và thử từ chối tài khoản thường, email chưa xác minh, UID khác và người chưa đăng nhập. Emulator giữ Rules riêng hiện có.
- Chờ duyệt riêng trước khi sửa Rules DEV hoặc thay đổi chính sách Auth. Lưu bản Rules đang active và chuẩn bị rollback an toàn trước khi triển khai quyền tester. [Custom claims của Firebase](https://firebase.google.com/docs/auth/admin/custom-claims)

## Build và workflow

- Build Command là **npm run build -- --mode staging --outDir dist-staging**, với **NAIL_STAGING_ORIGIN=https://nail--dev.web.app**. Cấu hình Firebase chỉ dùng Web App config của nail--dev theo [.env.example](../.env.example). Giữ VITE_DATA_SOURCE trống trong build Staging. Guard kiểm tra origin trước Auth và yêu cầu đúng project DEV. Alias firebaseapp.com không phải origin mở ứng dụng Staging.
- [Cấu hình Hosting DEV](../firebase.hosting-dev.json) chỉ chứa Hosting của site **nail--dev** và Hosting Emulator loopback. Route SPA không có phần mở rộng rơi về index.html. HTML, manifest, service worker và icon DEV được revalidate. Asset có hash dùng immutable. Kiểm tra header thật sau khi phát hành. [Cấu hình Hosting](https://firebase.google.com/docs/hosting/full-config)
- [GitHub Actions](../.github/workflows/firebase-hosting-dev.yml) chỉ chạy khi push develop và repo variable **NAIL_DEV_HOSTING_ENABLED** bằng **true**. Sau khi nghiệm thu quyền tester, tạo environment **nail-dev-staging**, giới hạn deployment branch ở develop và cấu hình các variables NAIL_DEV_FIREBASE_* từ Web App config. Đặt credential của service account riêng trong environment secret **NAIL_DEV_HOSTING_SERVICE_ACCOUNT**. Cấp Firebase Hosting Admin trên đúng nail--dev và API Keys Viewer nếu Firebase CLI yêu cầu theo IAM. Credential được ghi tạm chỉ trong bước deploy, ngoài repository. [IAM Firebase Hosting](https://firebase.google.com/docs/projects/iam/roles-predefined-product)
- Tác vụ chỉ gọi **firebase deploy --only hosting --project nail--dev --config firebase.hosting-dev.json**. Chỉ bật biến GitHub sau khi vượt cổng tester. Xác minh log deploy và domain sau lượt push. Giữ billing tắt, theo dõi quota Hosting/Firestore trên Spark.

## Vercel cũ

Chỉ cập nhật Ignored Build Step cho project nail-orange-ui để bỏ qua develop. Trước khi đổi, giá trị trống, Production Branch là main và deployment hiện tại là dpl_CLLvh5tMzKERfhT6emGfe7EkzS6y. Nếu cần rollback đã được duyệt, đặt Ignored Build Step về Automatic. Kiểm tra Preview develop bị bỏ qua sau lượt push thực tế. Xử lý điều kiện Vercel Hobby của Production hiện tại trong giai đoạn riêng.

## Nghiệm thu sau khi phát hành

1. Đăng nhập bằng tài khoản tester DEV trên hai trình duyệt hoặc hai thiết bị và đối chiếu UID. Tạo một bản ghi giả rồi xác nhận thiết bị kia nhận dữ liệu. Kiểm tra tài khoản B bị chặn chéo UID, tài khoản chưa được duyệt bị từ chối, và reconnect sau khi ngắt mạng.
2. Mở **https://nail--dev.web.app/** bằng Safari iPhone. Kiểm tra nhãn DEV và build ID trong Cài đặt. Dùng **Chia sẻ → Thêm vào màn hình chính**, mở icon **Nail Spa DEV**, rồi đăng nhập Firebase trong PWA nếu cần. Giữ icon của môi trường đang dùng trên máy.
3. Mở online lần đầu để worker precache. Sau đó thử mở offline, quay lại foreground và nối mạng. Thử hai build cùng origin, xác nhận worker mới chờ khi đang có nháp rồi cập nhật một lần khi an toàn. Kiểm tra tên/icon riêng, build ID và trạng thái lưu.
4. Trong lúc chờ mở Hosting, dùng [HTTPS nội bộ và Emulator](IPHONE_PWA_TEST.md) cho các ca Safari/PWA. Origin nội bộ và domain Hosting có phiên và cache riêng.
