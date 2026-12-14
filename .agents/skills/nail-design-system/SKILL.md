---
name: nail-design-system
description: "Thiết kế, triển khai hoặc rà soát UI/UX của Nail-OrangeUI theo Deep Red – Cream Liquid Glass và Bai Jamjuree. Dùng cho giao diện, theme, component, responsive, accessibility, animation và nghiệm thu trực quan trên web/iPhone PWA."
---

# Nail Design System

Thiết kế cho công việc hằng ngày tại Thảo Lê Nail Beauty. Ưu tiên theo thứ tự dễ hiểu, dễ thao tác, nhanh, nhất quán và đẹp. Từ UI-02B-R1, dùng lớp nền App Shell đỏ đậm, mặt nội dung kem và chữ Bai Jamjuree. Dùng chữ kem trên nền đỏ và chữ nâu đậm trên nội dung kem. Thiết kế mobile-first, giữ nội dung nghiệp vụ rõ ràng trên iPhone và tận dụng không gian ở desktop.

## Hướng màu UI-02B-R1

- Dùng token `shell` #850C0E, `shell-depth` #610709 và `on-shell` #FFF9F2 cho App Shell. Dùng `surface` #FFF9F2, `surface-secondary` #F5EAE2 và `text-main` #30201F cho khối làm việc.
- Để lộ nền đỏ giữa các khối kem, ưu tiên radius 24 px cho khối lớn. Tiêu đề trang ở trên nền đỏ, nội dung và điều khiển nghiệp vụ đặt trên mặt kem. Giữ form, hộp thoại và số liệu trên nền đặc.
- Từ UI-02B-R3, điều hướng mobile dùng Clear Liquid Glass trung tính. Để màu phía sau xuyên qua, dùng viền phản chiếu và chữ than đậm. Chỉ báo active trượt là capsule kính sáng trung tính. Giữ nền trắng đặc khi thiếu backdrop-filter, vùng chạm tối thiểu 44 px và tắt chuyển động theo `prefers-reduced-motion`. Dùng bốn icon Phosphor qua import từng icon, weight regular khi mặc định và fill khi active.
- Áp dụng bố cục mới cho App Shell, Tổng quan, danh sách hóa đơn và form tạo/sửa. Các màn hình nghiệp vụ khác dùng nền nội dung tương thích trong shell chung và giữ cấu trúc hiện tại.

## Phạm vi

- Dùng danh sách Hóa đơn trong `BillList` làm chuẩn cho Lịch hẹn và các danh sách giao dịch được duyệt. Tái sử dụng segmented control, nhóm ngày, hàng phẳng có divider, cột tiền đỏ đậm, nút ba chấm và nút tạo theo ngữ cảnh. Giữ vùng cuộn cuối và focus đủ chỗ cho FAB và điều hướng mobile.
- Đặt thông tin riêng của giao dịch trong hàng dùng chung. Với Lịch hẹn, để tên khách xuống dòng, hiển thị ngày giờ, dịch vụ, ghi chú và phần trăm tiến độ có nhãn truy cập. Giữ nguyên phép tính và thao tác nghiệp vụ của mỗi loại giao dịch.
- Dùng `ui-button` và variant cùng cấp cho nút nghiệp vụ. Mẫu Primary lấy từ nút Tạo hóa đơn ở 390 px. Chiều cao tối thiểu 44 px, padding ngang 16 px, radius full, Bai Jamjuree 14 px/700, icon 20 px và gap 8 px. Dùng token primary/on-primary, các token hover/pressed và viền focus hiện có. Secondary dùng mặt phụ, Destructive dùng token lỗi, Ghost có nền trong, Icon rộng 44 px và có tên truy cập. Giữ cơ chế disabled/loading của thao tác hiện có.

- Đọc `AGENTS.md` của repo và xác định phạm vi được duyệt. Với yêu cầu review, ghi nhận vấn đề và bằng chứng. Với yêu cầu triển khai, ưu tiên token, component, icon và breakpoint đang có.
- Bảo vệ Authentication, Firebase, Firestore, Security Rules, schema, repository, Local Storage, migration, JSON import/export, cách ly UID, logic hóa đơn, lịch hẹn, tính tiền và doanh thu, vòng đời service worker, Auto Update và cấu hình DEV/PROD. Báo cáo và chờ phê duyệt nếu thiết kế cần thay đổi các ranh giới này.
- Phân biệt quy chuẩn đang có trong source và hướng dẫn cho UI tương lai. Riêng mở rộng Liquid Glass sang UI-02 cần phạm vi được duyệt. Quy chuẩn của skill áp dụng cho quyết định thiết kế trong phạm vi hiện tại.

## Đọc theo nhiệm vụ

| Khi cần | Mở |
| --- | --- |
| Xác định màn hình, chỗ tái sử dụng, giới hạn hoặc debt hiện tại | [Bản đồ dự án](references/project-context.md) |
| Chọn màu, trạng thái, radius hoặc shadow | [Design tokens](references/design-tokens.md) |
| Chọn cỡ chữ, tiếng Việt hoặc trình bày số tiền | [Typography](references/typography.md) |
| Thiết kế kính, thanh nổi hoặc overlay | [Liquid Glass](references/liquid-glass.md) |
| Xây dựng hoặc điều chỉnh một component | [Component](references/component-guidelines.md) |
| Điều chỉnh spacing, safe area hoặc breakpoint | [Layout responsive](references/layout-responsive.md) |
| Thêm transition hoặc phản hồi chuyển động | [Motion](references/motion.md) |
| Điều chỉnh hierarchy, wording hoặc phản hồi nghiệp vụ | [UX](references/ux-principles.md) và [Anti-patterns](references/anti-patterns.md) |
| Xử lý Safari, offline hoặc hiệu năng | [PWA và hiệu năng](references/pwa-performance.md) |
| Kiểm tra và bàn giao giao diện | [Checklist trực quan](references/visual-quality-checklist.md) |

Chỉ mở các tài liệu liên quan. Kết hợp các skill theo nhu cầu của task.

| Skill | Trách nhiệm |
| --- | --- |
| `$nail-design-system` | Quy chuẩn ưu tiên về nhận diện, token, Bai Jamjuree và tiêu chí UI của Nail App. |
| `$frontend-skill` | Xây dựng bố cục, art direction và visual hierarchy phù hợp với màn hình nghiệp vụ. |
| `$ui-ux-pro-max` | Tổ chức thông tin, điều hướng, tương tác và accessibility. Dùng kết quả tra cứu làm đầu vào và áp dụng bộ token Nail App. |
| `$vercel-react-best-practices` | Kiến trúc component và hiệu năng. Chọn hướng dẫn tương thích với React 18 và Vite của repo. |
| `$playwright` | Kiểm tra luồng, chụp ảnh và lặp lại cải thiện trực quan trên app thực tế. Trên Windows, gọi `npx.cmd --yes --package @playwright/cli@0.1.25 playwright-cli` từ thư mục thử nếu wrapper Bash không phù hợp. |

## Quy trình

1. Đọc yêu cầu và đối chiếu điểm vào với bản đồ dự án. Xác định nhiệm vụ chính, hierarchy, các trạng thái cần giữ và phần có thể tái sử dụng.
2. Triển khai trong phạm vi đã duyệt. Với task sửa hẹp, ưu tiên thay đổi nhỏ. Khi Layout Redesign được duyệt, có thể bố trí lại vùng nội dung, nhóm thao tác và cấu trúc component theo hierarchy mới. Giữ luồng nghiệp vụ, số tiền, dữ liệu và nhánh trạng thái.
3. Mở app thực tế bằng browser tool khi có sẵn. Kiểm tra các luồng liên quan, chụp ảnh, tự rà thẩm mỹ và UX, rồi sửa và kiểm tra lại ở các viewport trong checklist.
4. Chạy type-check, build và regression phù hợp. Bàn giao file, ảnh, kịch bản đạt hoặc còn thiếu và giới hạn kiểm thử thực tế. Kết quả build chỉ xác nhận phần kỹ thuật của nghiệm thu UI.
