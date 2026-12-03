# Kế hoạch Firebase đã thống nhất

Thực hiện trên `develop` với Firebase DEV `nail--dev`. Mỗi giai đoạn cần nghiệm thu và chờ phê duyệt bước tiếp theo. Xem trạng thái thực tế trong [PROGRESS](PROGRESS.md).

## 1. Nền tảng kỹ thuật và Firebase App

Cài đặt sạch, type-check và build PWA trên Node 24. Kiểm tra audit, install scripts, bộ biến môi trường và cấu hình sai dự án. Firebase App chỉ có một instance khi khởi tạo lại cùng cấu hình. Kiểm tra giao diện và dữ liệu giả trong Local Storage trên dev và preview local.

## 2. Authentication

- Email/Password đăng ký, đăng nhập, xác minh và gửi lại email, quên mật khẩu, đăng xuất và duy trì phiên. Đề xuất phiên theo tab mặc định và cho phép ghi nhớ trên thiết bị tin cậy. Khóa màn hình nghiệp vụ khi đang khôi phục phiên hoặc email chưa xác minh. Làm mới token sau xác minh.
- Google OAuth và liên kết Google với Email/Password. Xác thực lại tài khoản đang sở hữu dữ liệu, xác nhận liên kết, giữ cùng UID và xử lý trùng credential. Giữ bảo vệ chống dò email. Nếu hai phương thức đã thuộc hai UID, dừng để xử lý xung đột tài khoản. Kiểm chứng API liên kết phù hợp với cấu hình DEV.
- Nghiệm thu cả hai phương thức, khôi phục phiên, đổi tài khoản, thông báo lỗi và UI trên Chrome, Safari/iOS PWA. Xác minh từng provider và OAuth redirect ở môi trường được phép.

## 3. Firestore và đồng bộ

- Dùng `users/{uid}` với các collection `bills`, `bookings`, `customers`, `services`, `categories`, document `settings/shop` và collection `migrations` khi đến giai đoạn nhập. Giữ giá lịch sử, thứ tự danh mục và bổ sung metadata phục vụ truy vấn và phát hiện cập nhật đồng thời.
- Rules mặc định từ chối. Ưu tiên `request.auth.uid == uid` và email đã xác minh trên từng đường dẫn nghiệp vụ. Kiểm tra schema ghi. Kiểm thử Emulator cho khách chưa đăng nhập, tài khoản chưa xác minh, chéo UID, truy vấn và ghi trái schema.
- Chỉ đọc phạm vi cần thiết, dùng cursor, chia sẻ listener theo phiên và đo lượt đọc, ghi, xóa theo luồng. Giữ kết quả tìm kiếm, lịch sử khách hàng, và báo cáo theo ngày, tuần, tháng. Dùng transaction và ID ổn định khi chuyển lịch thành hóa đơn. Kiểm thử thao tác dây chuyền khi đổi tên hoặc xóa khách hàng.
- Hủy listener, bỏ state và callback của UID cũ khi đăng xuất hoặc đổi tài khoản. Dùng Firestore cache trong bộ nhớ giai đoạn đầu. PWA chỉ cache app shell, tránh cache dữ liệu nghiệp vụ và Auth callback. Xác nhận hành vi khi offline, service worker cập nhật và nhiều tab hoặc hai thiết bị.

## 4. Migration, khôi phục và sao lưu JSON

Chỉ triển khai sau khi Authentication và Firestore đã được nghiệm thu.

- Trong Cài đặt sau đăng nhập, nhập trực tiếp JSON cũ chưa có `schemaVersion` và JSON mới của app. Hỗ trợ `bills`, `bookings`, `customers`, `services`, `categories`, `settings` mà người dùng không cần chỉnh file. Preview schema, số lượng, lỗi, xung đột và tài khoản đích trước khi xác nhận. Chỉ ghi theo UID đã xác nhận. Chờ quyết định khôi phục hoặc bỏ qua trước khi seed dữ liệu mẫu.
- Giữ ID nghiệp vụ, ngày giờ, tên, ghi chú, dòng dịch vụ và giá, số lượng, giảm giá, tổng tiền, tham chiếu danh mục và nghiệp vụ khách hàng ảo từ lịch sử. Dùng `Bill.total` cho doanh thu. Giữ Local Storage và file nguồn. Chỉ đọc và nhập snapshot legacy sau lựa chọn và xác nhận của người dùng.
- Merge theo UID và ID. Thêm bản ghi mới, bỏ qua bản ghi trùng, yêu cầu xử lý ID xung đột, giữ bản cloud khi chưa có xác nhận. Ghi dữ liệu và tiến độ theo lô để thử lại an toàn. Chỉ báo hoàn tất sau khi server xác nhận và tổng kết kết quả. Dừng nếu đổi UID trong lúc nhập.
- Export đầy đủ sáu nhóm từ Firestore, vượt phạm vi phân trang hoặc lọc trên giao diện. JSON mới có `schemaVersion` và `exportedAt` ISO. Kiểm thử export rồi import vào tài khoản DEV trống khác để so khớp dữ liệu.

### Bộ dữ liệu nghiệm thu

Dùng dữ liệu giả hoặc bản sao đã ẩn thông tin cá nhân tương đương backup ngày 21/08/2026. File backup thực tế ở ngoài GitHub, `public/` và bundle.

| Chỉ tiêu | Nhập lần đầu và khi nhập lại |
| --- | ---: |
| Hóa đơn | 223 |
| Lịch hẹn | 2 |
| Hồ sơ khách hàng | 5 |
| Dịch vụ | 53 |
| Danh mục | 5 |
| Bộ cài đặt | 1 |
| Tổng tiền hóa đơn | 79.222.000 VND |

Kiểm thử mất kết nối giữa chừng và tiếp tục, nhập lặp hoặc đồng thời, xung đột ID, JSON hỏng, và xác nhận hai thiết bị cùng UID thấy dữ liệu khớp. Kiểm tra tài khoản B trên cùng trình duyệt không thấy state hoặc cache của A.

## Sau giai đoạn Migration

5. **Kiểm thử tổng thể trên DEV.** Nghiệm thu từ đăng nhập đến CRUD, đồng bộ hai thiết bị, khôi phục và xuất JSON. Kiểm tra Rules chéo UID, báo cáo doanh thu, PWA trên Chrome và Safari/iOS, cùng hành vi mất mạng và cập nhật service worker.
6. **Redesign UI/UX sau khi được duyệt riêng.** Chốt phạm vi thiết kế và kiểm thử lại các luồng chính, khả năng tiếp cận và giao diện trên thiết bị di động sau thay đổi.
7. **Chuẩn bị Firebase PROD sau khi được duyệt riêng.** Dùng dự án và biến môi trường riêng, xác minh Auth, Authorized Domains, Rules, indexes và phương án sao lưu, khôi phục. Kiểm tra cấu hình tương ứng trên Vercel trước khi phát hành.
8. **Phát hành Production sau nghiệm thu và phê duyệt riêng.** Chốt kế hoạch rollout và rollback, hướng dẫn người dùng sao lưu trước khi chuyển đổi, rồi kiểm tra đăng nhập, đồng bộ và nhập JSON sau phát hành. Mỗi người dùng xác nhận riêng trước khi nhập dữ liệu legacy.
