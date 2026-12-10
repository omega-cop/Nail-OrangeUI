# Spacing và responsive

- Dùng lưới 4 px và ưu tiên các bước 4, 8, 12, 16, 20, 24, 32, 40, 48 px. Giữ khoảng giữa nhãn và input nhỏ hơn khoảng giữa các nhóm. Ví dụ nhãn và input 4–8 px, dòng hoặc nút 8–12 px, nhóm 16–24 px, khu vực chính 24–40 px. Tránh khoảng trắng quá lớn trong luồng nhập liệu.
- Radius gợi ý gồm 8 px cho chi tiết nhỏ, 12–16 px cho input và nút, 16–24 px cho card, 24–32 px cho popup. Bottom sheet dùng 32 px trong scale hiện có, sát phạm vi 28–32 px. Thanh nổi dùng 24–32 px hoặc full tùy chiều cao. Chỉ dùng pill cho điều khiển có lý do thị giác.
- Ưu tiên vùng chạm tối thiểu 44×44 px ở nút thao tác mobile. Có thể dùng icon 20–24 px bên trong vùng chạm lớn. Với lưới lịch dày, dùng cả ô ngày làm vùng chạm và giữ khả năng chọn ngày bằng bàn phím.
- Bắt đầu từ một cột ở mobile. Giữ breakpoint Tailwind hiện có, như `sm` 640 px, `md` 768 px, `lg` 1024 px và `xl` 1280 px. Dashboard có một cột rồi ba cột ở `md`. Dịch vụ có danh sách thẻ mobile và bảng ở layout rộng. Đối chiếu breakpoint ngay trong component trước khi đổi.
- Trên desktop, giữ khung nội dung có chiều rộng hợp lý và đặt các vùng liên quan cạnh nhau theo nguồn hiện hành. Trên mobile, xếp dọc trường dài, giữ hành động cuối form gần ngón tay khi phù hợp và giữ thứ tự Tab cùng thứ tự đọc.

## Safe area và bàn phím

- Kiểm tra thanh điều hướng, FAB, toast và bottom sheet với home indicator, thanh địa chỉ, bàn phím Safari và khi trở lại foreground. Trừ khoảng che của các lớp cố định để cuối danh sách và nút lưu vẫn tới được.
- Khi cần edge-to-edge trong phạm vi được duyệt, khai báo `viewport-fit=cover` và dùng `env(safe-area-inset-top, 0px)` hoặc `env(safe-area-inset-bottom, 0px)` cho lớp ngoài. Cộng safe area vào padding cần thiết, tránh cộng ở cả lớp cha và con. Dùng `dvh` cho vùng cuộn theo viewport động và giữ fallback phù hợp.
- Kiểm tra chữ Việt dài, màn hình 375 px, zoom, cỡ chữ lớn và bàn phím mở. Kéo chiều rộng bảng trong vùng cuộn riêng khi thật cần. Giữ cột quan trọng, nút chính và số tiền dễ thấy. Xem [Bản đồ dự án](project-context.md) cho các giới hạn baseline về viewport và utility safe area.
