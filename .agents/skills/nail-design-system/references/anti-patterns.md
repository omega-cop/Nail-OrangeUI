# Anti-patterns

| Tránh | Cách phù hợp với Nail App |
| --- | --- |
| Dashboard template chung, badge trang trí hoặc nhiều card lồng | Một hierarchy có trọng tâm, nhóm thẻ rõ ràng, dùng divider cho nhóm dữ liệu |
| Mọi thành phần có dạng pill, padding tùy tiện, nút chính khó thấy | Dùng spacing/radius có sẵn và phân biệt nút chính với thao tác hỗ trợ |
| Gradient xanh hoặc tím dùng làm thương hiệu, cam thương hiệu cũ, shadow nặng | Nền kem, đỏ đậm làm điểm nhấn, bóng mềm, màu semantic đúng vai trò |
| Kính chỉ giảm opacity, nhiều lớp blur, glow gây khó đọc | Một lớp kính có mục đích, nền đặc cho nghiệp vụ và fallback đủ tương phản |
| Icon mỗi màn một kiểu, emoji cho nút chức năng, font thay thế tùy tiện | Icon SVG của repo, tên truy cập tiếng Việt, Bai Jamjuree tự host |
| Animation dài hoặc lặp liên tục, layout nhảy khi tải | Motion theo token, hỗ trợ giảm chuyển động, giữ kích thước vùng tải |
| Hard-code màu/radius, ghép utility động khó quét, nhân bản component | Tái sử dụng token và mẫu có sẵn, khai báo lớp đầy đủ, gom phần chung khi thật sự có nhu cầu dùng lại |
| Thêm thư viện hiệu ứng hoặc đổi nội dung/luồng cho dễ trang trí | React, Tailwind và CSS đã có, giữ nhiệm vụ và trình tự thao tác được duyệt |
