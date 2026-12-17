# PROD-03A · Đăng nhập Google để tạo UID

Mở https://nail--prod.web.app/ bằng Safari trên iPhone. Chọn **Đăng nhập bằng Google**, chọn tài khoản của người dùng Nail Spa và quay về trang khi Google hoàn tất. Trang hiển thị email đã xác minh và trạng thái chờ kích hoạt. Đối chiếu UID trong **Firebase Console → Authentication → Users** của `nail--prod` trước bước dry-run migration.

Bản Hosting này dùng entry riêng, chỉ thực hiện Firebase Authentication. Firestore tiếp tục dùng Rules deny-all. Phiên của trang đăng nhập chỉ tồn tại trong bộ nhớ. Phạm vi giới hạn là luồng Google và nội dung Hosting. Danh tính Google có thể được tạo ở Firebase Auth, còn quyền thao tác dữ liệu vẫn cần phê duyệt riêng.

Build với `.env.nail-prod.local` đã kiểm tra và lệnh `node scripts/hosting-release.mjs build prod-login nail--prod`. Áp dụng cùng cổng phê duyệt SHA và đồng bộ main trong [PROD-RELEASE-01](PROD-RELEASE-01.md). Sau khi PR Verification đạt, cấu hình Hosting dành riêng cho bản này là `firebase.hosting-prod-google-login.json`. Duyệt riêng bước thay bản đăng nhập bằng giao diện nghiệp vụ.
