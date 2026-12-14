# Typography

Bai Jamjuree là font duy nhất cho thiết kế Nail App. [styles/baiJamjuree.css](../../../../styles/baiJamjuree.css) self-host WOFF2 với weight 400, 500, 600 và 700, có subset tiếng Việt. [index.css](../../../../index.css) import font và [tailwind.config.js](../../../../tailwind.config.js) dùng nó cho `font-sans`. Giữ cơ chế đóng gói địa phương để font dùng được khi PWA offline.

| Vai trò đề xuất | Cỡ / weight | Dùng cho |
| --- | --- | --- |
| Display | 32 px / 700 | Một số doanh thu nổi bật hoặc điểm nhấn chính |
| Heading 1 | 28 px / 700 | Tiêu đề màn hình |
| Heading 2 | 24 px / 600 | Nhóm nội dung cấp cao, tiêu đề dialog lớn |
| Heading 3 | 20 px / 600 | Tiêu đề một vùng hoặc thẻ |
| Title | 18 px / 600 | Tiêu đề nhỏ, tên mục quan trọng |
| Body Large | 16 px / 400 | Nội dung chính hoặc ô nhập trên iPhone |
| Body | 14 px / 400 | Dữ liệu danh sách, mô tả và nội dung hỗ trợ |
| Label | 14 px / 500 | Nhãn trường, nút và điều khiển |
| Caption | 12 px / 400 | Chú thích ngắn hoặc trục biểu đồ |

Đây là thang chọn kiểu cho phần UI được duyệt. Giữ chữ hiện có nếu task chỉ đổi màu hoặc sửa lỗi hẹp. Một số ô lịch và badge cũ dùng chữ 10 px do mật độ, cần xem cùng kích thước ô trước khi áp dụng lại. Dành 600 và 700 cho các mục thực sự cần nổi bật và dùng line-height đủ chỗ cho dấu tiếng Việt.

- Giữ căn phải số tiền trong cột và chữ số ổn định. Chỉ dùng `tabular-nums` sau khi xác minh font có hỗ trợ chữ số cùng độ rộng. Dùng hàm định dạng tiền/ngày hiện có. Cho số và đơn vị có đủ chỗ ở viewport nhỏ, đồng thời giữ giá trị đầy đủ trên chi tiết và luồng in.
- Xác minh dấu kết hợp trong tên khách và dịch vụ dài, số tiền nhiều chữ số, input, popup, biểu đồ và nội dung hóa đơn. Kiểm tra ít nhất một mẫu đang dùng dấu tiếng Việt khi offline nếu task tác động font hoặc app shell.
