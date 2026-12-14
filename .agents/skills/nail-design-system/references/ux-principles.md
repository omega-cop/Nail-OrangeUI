# UX cho vận hành tiệm nail

- Xác định hành động chính theo màn hình. Dashboard ưu tiên tổng và kỳ doanh thu. Hóa đơn/lịch hẹn ưu tiên trạng thái, khách, thời gian và số tiền. Form ưu tiên nhập và lưu. Dịch vụ ưu tiên tìm đúng nhóm và giá. Cài đặt và tài khoản ưu tiên thao tác rõ mục đích.
- Giữ thứ tự thao tác, tên trường và dữ liệu có ý nghĩa. Đặt thao tác quan trọng ở vị trí nhìn thấy được. Đưa tùy chọn hỗ trợ vào nhóm phù hợp. Tránh yêu cầu người dùng xác nhận các bước điều hướng thông thường.
- Dùng tiếng Việt ngắn, tự nhiên và đúng việc người dùng cần làm, ví dụ “Tạo hóa đơn”, “Thêm dịch vụ”, “Lưu”, “Hủy” và “Thử lại”. Với xóa, ghi đối tượng và hậu quả thực tế, phân biệt rõ nút hủy và nút xóa.
- Trạng thái trống nói rõ thiếu dữ liệu hay bộ lọc không có kết quả. Thêm hành động tiếp theo khi luồng hiện tại thực sự hỗ trợ. Trạng thái chờ giữ tiêu đề hoặc bối cảnh; lỗi form hiển thị gần trường và giữ phần người dùng vừa nhập. Thông tin quan trọng cần có chữ, kể cả khi đã có màu và icon.

## Phản hồi theo trạng thái nghiệp vụ

| Điều ứng dụng biết | Cách thể hiện |
| --- | --- |
| Đang gửi hoặc đang xử lý | “Đang lưu…” hoặc “Đang tải…” dựa trên trạng thái hiện hành |
| Hệ thống đã xác nhận thành công | “Đã lưu” đúng lúc hoàn tất theo ranh giới dữ liệu của chế độ hiện tại |
| Lỗi đã xác định | Thông báo lý do dễ hiểu, giữ dữ liệu nhập và cung cấp hành động khi luồng có hỗ trợ |
| Kết quả ghi chưa rõ | Thông báo chưa rõ kết quả và giữ hành động đối chiếu hiện có |
| Kết nối gián đoạn | “Mất kết nối” và nêu rõ đang xem dữ liệu đã tải hoặc cần nối mạng để tiếp tục |
| Xung đột hoặc phiên cần xác minh | Giữ wording và đường xử lý phù hợp từ nghiệp vụ hiện tại |

Tránh coi sự kiện trình duyệt online là xác nhận kết nối Firebase. Để trạng thái thành công, lỗi, retry, đổi phiên và cập nhật PWA do logic hiện hành cung cấp. Ưu tiên thông báo nội tuyến cho ngữ cảnh lâu dài và toast ngắn cho phản hồi đã hoàn tất.
