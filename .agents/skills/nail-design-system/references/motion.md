# Motion và phản hồi tương tác

[styles/theme.css](../../../../styles/theme.css) đặt `--motion-fast` 150 ms, `--motion-normal` 200 ms, `--motion-slow` 300 ms và `--motion-ease`. Giữ mapping này. Khi UI được duyệt cần mới, các khoảng thiết kế là 120–150 ms cho press/hover, 200–250 ms cho đổi trạng thái nhỏ và 300–400 ms cho bề mặt xuất hiện. Ưu tiên giá trị hiện có trước khi thêm token.

| Tương tác | Chuyển động đề xuất |
| --- | --- |
| Button, FAB | Đổi tint hoặc độ nổi nhẹ ở hover thiết bị có con trỏ. Press có thể thu 0.97–0.99 nếu kích thước và hit area ổn định. |
| Nav, tab, segmented control | Chuyển selected rõ, ưu tiên đổi tint hoặc dịch rất nhẹ vạch chỉ thị. |
| Dropdown, dialog, toast | Fade cộng dịch nhỏ hoặc scale rất nhẹ. Giữ focus và cho phép đọc nội dung ngay khi giảm chuyển động. |
| Bottom sheet | Dịch dọc bằng transform. Khi giảm chuyển động, hiện ngay hoặc chuyển opacity ngắn. |
| Loading, success | Skeleton giữ chỗ theo layout khi tải. Phản hồi thành công bằng trạng thái tĩnh hoặc fade ngắn, giữ nguyên vị trí thao tác. |

- Ưu tiên transform và opacity. Tránh animate backdrop blur, bóng lớn hoặc thuộc tính gây layout lại theo từng frame. Tránh pulse, shimmer và bounce chạy liên tục cho chức năng ít ưu tiên. Với trạng thái chờ thật, giữ nhãn có nghĩa và dừng hiệu ứng sau khi hoàn tất.
- Với `prefers-reduced-motion`, giữ đầy đủ thông tin và trạng thái bằng màu, đường viền, chữ hoặc icon. CSS hiện đặt thời lượng về 0 và tắt bounce/pulse. [Dashboard](../../../../components/Dashboard.tsx) đọc cùng preference để điều khiển animation Recharts. Giữ cách này nếu đổi biểu đồ.
- Kiểm tra chuyển động bằng bàn phím, khi chạm liên tục, khi mở/đóng lớp nổi và khi giảm chuyển động. Giữ layout ổn định và tránh animation làm trì hoãn hành động.
