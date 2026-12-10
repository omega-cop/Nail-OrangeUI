# Liquid Glass cho Thảo Lê Nail Beauty

Dùng kính để phân lớp các điều khiển nổi khỏi nội dung. Hướng đến cảm giác nhẹ, ấm và tinh tế qua độ trong, blur, viền sáng mảnh, điểm sáng trong rất nhẹ và bóng môi trường mềm. Chọn tương tác nhanh và bề mặt đủ đặc để chữ đọc được trên mọi nền.

## Nền tảng hiện có

[index.css](../../../../index.css) dùng Clear Liquid Glass cho capsule nổi trên mobile. Dùng nền kính trắng trung tính với độ phủ 58%, blur 18 px và saturation 110%. Màu nhìn thấy đến từ nội dung phía sau. Giữ chữ và icon than đậm #232323 trên cả nền đỏ và kem. Phản chiếu góc, viền trong và bóng trung tính tạo chiều sâu. Chỉ báo active là capsule kính trung tính trượt theo mục chọn. Khi thiếu backdrop-filter, dùng nền trắng đặc với cùng màu chữ và dấu hiệu active.

[index.css](../../../../index.css) dùng `.glass` cho header với `--glass-opacity: 0.82`, `--glass-blur: 10px` và `.glass-card` cho thanh điều hướng với `--glass-card-opacity: 0.9`, `--glass-card-blur: 12px`. Các lớp dùng chung `--glass-highlight`, `--glass-shadow` và có khai báo `-webkit-backdrop-filter`. Đây là nền tảng UI-01. Xem biên bản tiến độ để biết bề mặt nào được duyệt nâng cấp.

## Các cấp đề xuất cho phần được duyệt

Mỗi cấp dùng nhóm token cùng tiền tố, thêm hậu tố `-tint`, `-opacity`, `-blur`, `-highlight`, `-shadow` và `-fallback` khi triển khai. Giá trị là điểm bắt đầu để kiểm tra trên nội dung thật, không phải các biến đã tồn tại. Tái sử dụng giá trị nền tảng nếu phù hợp.

| Cấp và tiền tố | Tint / opacity / blur | Viền sáng / bóng | Nền đặc fallback / vị trí |
| --- | --- | --- | --- |
| Glass Subtle · `--glass-subtle` | `surface` / .94 / 4 px | `--glass-highlight` / shadow-sm | `surface` / điều khiển phân đoạn, quick action, selected có nhãn |
| Glass Standard · `--glass-standard` | `surface` / .82 / 10 px | `--glass-highlight` / shadow-card | `surface` / header, toolbar |
| Glass Elevated · `--glass-elevated` | `surface` / .90 / 12 px | `--glass-highlight` / shadow-floating | `surface` / nav nổi, menu, popup, bottom sheet hoặc toast nếu dễ đọc |
| Glass Primary · `--glass-primary` | `primary` / .96 / 4 px | `on-primary` với alpha nhẹ / shadow-soft | `primary` / một nút chính hoặc FAB có chữ/icon `on-primary` |
| Solid Surface | `surface` hoặc `secondary` / 1 / 0 px | `border` hoặc `divider` / shadow-card theo nhu cầu | Cùng màu nền / form, khách hàng, hóa đơn, dịch vụ, bảng và báo cáo |

Giữ một lớp blur trên một vùng. Với Glass Elevated chỉ dùng một viền highlight và chọn bóng theo độ nổi. Một đường sáng trong cạnh trên hoặc gradient thương hiệu ngắn có thể tạo chiều sâu khi thật sự hữu ích. Ưu tiên nền đặc cho chữ dài, form, số tiền và bản in. Tránh blur toàn trang, glow, chạy liên tục trên cuộn và viền sáng dày. Các dấu selected, focus và pressed phải nhận biết được cả khi fallback nền đặc.

Đặt nền đặc làm mặc định rồi bật tint và blur trong `@supports` cho cú pháp chuẩn hoặc WebKit. Đo tương phản trên nền sáng, tối và khi nội dung cuộn bên dưới, rồi kiểm tra nhịp cuộn và mở popup trên iPhone thật khi có thiết bị. [PWA và hiệu năng](pwa-performance.md)
