# Checklist nghiệm thu trực quan

1. Xác định phần được yêu cầu, component có thể dùng lại và nhánh dữ liệu cần giữ. Với thay đổi một màn hình, chụp trước khi sửa nếu có baseline chạy được.
2. Mở app thật trên localhost bằng Playwright hoặc browser tool sẵn có. Dùng dữ liệu giả có tiếng Việt, tên dài, số tiền ngắn/dài, danh sách rỗng và dữ liệu đủ dày. Kiểm tra các luồng liên quan và điểm vào màn hình.
3. Kiểm tra chiều rộng viewport CSS **375, 390, 430, 768, 1024 và 1440 px**. Chụp ảnh viewport đại diện trước/sau cho thay đổi trực quan. Với task hẹp, giữ tập ảnh bám màn hình đang sửa, đồng thời rà vùng dùng chung bị ảnh hưởng ở sáu chiều rộng.
4. Đối chiếu hierarchy, spacing, độ rõ hành động chính, overflow, chữ/dấu tiếng Việt, cột số, safe area, bàn phím và nội dung dưới lớp nổi. Đo tương phản thực tế, kiểm tra Tab, focus-visible, nhãn truy cập, giảm chuyển động và thao tác chạm. Rà default, hover, pressed, selected, disabled, loading, error và offline theo phạm vi.
5. Tự xem screenshot, sửa các vấn đề trong phạm vi và kiểm tra lại. Giữ ảnh minh họa tránh email, giao dịch thật, dữ liệu khách hàng và bí mật. Ghi viewport, browser, trạng thái và khi hữu ích thì ghi build ID.
6. Chạy `npm run typecheck`, `npm run build`, regression phù hợp từ [package.json](../../../../package.json) và `git diff --check` cho task sửa app. Với thay đổi thuần tài liệu, kiểm tra liên kết, cấu trúc và nội dung của tài liệu.
7. Bàn giao các màn hình/luồng, ảnh, kiểm tra tự động, vấn đề còn tồn tại và phê duyệt cần có. Phân biệt Chrome, WebKit mô phỏng, Safari và Standalone iPhone thật. Với thiết bị thật chưa tiếp cận, ghi rõ các ca thiết bị đang chờ, theo [checklist iPhone](../../../../docs/IPHONE_PWA_TEST.md#4-checklist-nghiệm-thu-trên-thiết-bị-thật).
