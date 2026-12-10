---
name: nail-design-system
description: "Thiết kế, triển khai hoặc rà soát UI/UX của Nail-OrangeUI theo Deep Red – Cream Liquid Glass và Bai Jamjuree. Dùng cho giao diện, theme, component, responsive, accessibility, animation và nghiệm thu trực quan trên web/iPhone PWA."
---

# Nail Design System

Thiết kế cho công việc hằng ngày tại Thảo Lê Nail Beauty. Ưu tiên theo thứ tự dễ hiểu, dễ thao tác, nhanh, nhất quán và đẹp. Dùng nền kem, điểm nhấn đỏ đậm, chữ Bai Jamjuree và lớp kính có chủ đích. Thiết kế mobile-first, giữ nội dung nghiệp vụ rõ ràng trên iPhone và tận dụng không gian ở desktop.

## Phạm vi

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
