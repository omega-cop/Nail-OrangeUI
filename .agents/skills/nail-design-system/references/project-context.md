# Bản đồ dự án Nail-OrangeUI

React 18, TypeScript, Vite, Tailwind CSS 3 qua PostCSS, Recharts, SVG nội bộ và Vite PWA/Workbox. CSS đang tập trung ở [index.css](../../../../index.css), [styles/theme.css](../../../../styles/theme.css) và [tailwind.config.js](../../../../tailwind.config.js). [package.json](../../../../package.json) định nghĩa lệnh chạy và phụ thuộc. Đọc đoạn UI-01 trong [PROGRESS](../../../../docs/PROGRESS.md) để kiểm tra phạm vi đã duyệt, [ROADMAP](../../../../docs/ROADMAP.md) cho tiêu chí nghiệm thu và [ARCHITECTURE](../../../../docs/ARCHITECTURE.md) khi thiết kế chạm trạng thái nghiệp vụ.

| Màn hình / luồng | Điểm vào và mẫu có thể tái sử dụng |
| --- | --- |
| App shell, cài đặt, thông báo workspace | [App.tsx](../../../../App.tsx) có `AppView`, `NavItem`, header, thanh nav dưới, menu cài đặt, tên tiệm, mẫu in và banner trạng thái cloud. [CloudApp](../../../../components/CloudApp.tsx) điều phối dữ liệu cho cùng `AppView`. |
| Đăng nhập, đăng ký, phiên và tài khoản | [AuthGate](../../../../components/AuthGate.tsx) có AuthCard, AuthNotice, hằng số style input/button và dialog tài khoản native. Tách việc đổi lớp hiển thị khỏi Auth logic. |
| Dashboard và lịch doanh thu | [Dashboard](../../../../components/Dashboard.tsx) có SummaryCard, Recharts và CTA Chi tiết. [RevenueCalendar](../../../../components/RevenueCalendar.tsx) có ô lịch bảy cột, chọn tháng/năm, công tắc âm lịch và tổng tháng. |
| Danh sách hóa đơn và lịch hẹn | [BillList](../../../../components/BillList.tsx) có nút chuyển tab, tìm kiếm, lọc ngày, danh sách, nút nổi theo ngữ cảnh và xác nhận xóa. |
| Tạo/sửa hóa đơn và lịch hẹn | [BillEditor](../../../../components/BillEditor.tsx) có `inputBaseClasses`, gợi ý khách, ngày/giờ, dòng dịch vụ, giảm giá, tổng và nhóm hành động. Dùng chung mẫu editor hiện tại khi phù hợp. |
| Chi tiết hóa đơn và đầu ra in | [BillViewModal](../../../../components/BillViewModal.tsx) có dialog, khu nội dung in, style theo mẫu và nút in/tải ảnh. Màu in và ID mẫu có ràng buộc riêng. |
| Khách hàng | [CustomerList](../../../../components/CustomerList.tsx) dùng thẻ khách, hồ sơ, form, xác nhận xóa. [CustomerHistoryModal](../../../../components/CustomerHistoryModal.tsx) là mẫu xem lịch sử. |
| Dịch vụ và danh mục | [ServiceManager](../../../../components/ServiceManager.tsx) có tab, danh sách mobile, bảng desktop, form sửa dịch vụ/danh mục, radio và switch. |
| Icon và trạng thái cập nhật PWA | [icons.tsx](../../../../components/icons.tsx) chứa SVG dùng lại. [index.tsx](../../../../index.tsx) hiển thị toast cập nhật và khởi động PWA. |

## Cơ hội chuẩn hóa đã thấy

- Auth và BillEditor chia sẻ style qua hằng số cục bộ. App, danh sách, editor, khách và dịch vụ có nhiều cụm lớp nút/input tương tự. Chọn mẫu gần nhất và chỉ tách component dùng chung khi thay đổi thực tế cần chia sẻ hành vi hoặc style.
- Dialog tài khoản dùng phần tử native. Các popup hóa đơn, khách hàng, dịch vụ và cài đặt dùng overlay riêng. Khi task chạm một popup, rà cơ chế focus, Escape, cuộn và trả focus của popup đó. Tránh mở rộng sang sửa đồng loạt các popup.
- Các switch/segmented controls được triển khai theo tính năng. Dùng RevenueCalendar cho mẫu switch có ngữ nghĩa và BillList hoặc ServiceManager cho mẫu giao diện chuyển nhóm. So sánh hành vi bàn phím trước khi hợp nhất.
- Header/nav đã dùng lớp kính UI-01. `App.tsx` tham chiếu `pb-safe` nhưng hiện chưa tìm thấy định nghĩa utility trong CSS/Tailwind. Viewport hiện giới hạn zoom và chưa khai báo `viewport-fit=cover`. Xem đây là điểm cần xác minh trong task safe area/accessibility được duyệt, chưa coi là đã hỗ trợ đầy đủ.
- Nhóm token Glass Subtle/Standard/Elevated/Primary là chuẩn thiết kế tương lai. UI-01 cung cấp nền tảng hiện tại và UI-02 chờ phê duyệt theo tiến độ.

Local Storage là nguồn mặc định. Thử cloud giao diện bằng cấu hình Emulator được duyệt và dữ liệu giả. Tham khảo [hướng dẫn iPhone](../../../../docs/IPHONE_PWA_TEST.md) cho origin thử và [ARCHITECTURE](../../../../docs/ARCHITECTURE.md) cho nháp, UID, revision, retry và service worker.
