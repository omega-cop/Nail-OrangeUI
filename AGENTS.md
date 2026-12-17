# Hướng dẫn làm việc với Nail-OrangeUI

## Phạm vi và phê duyệt

- Mặc định làm trên `develop` và Firebase DEV `nail--dev`. Dùng nhánh công việc riêng khi được duyệt. Giữ thay đổi chưa commit của người dùng. Chỉ merge `main` hoặc deploy PROD khi người dùng phê duyệt riêng. Dữ liệu thật nằm ngoài phạm vi mặc định.
- Chỉ triển khai giai đoạn đã được duyệt. Báo cáo vấn đề cần sửa khi yêu cầu chỉ là review. Cần phê duyệt trước khi commit, push, merge, deploy Vercel, áp dụng Firestore Rules lên cloud hoặc thay đổi cấu hình dịch vụ. Push có thể tự kích hoạt Vercel Preview.
- Giữ giao diện và hành vi nghiệp vụ hiện có. Không tự xóa Local Storage, ghi đè dữ liệu người dùng, tự nhập dữ liệu legacy hoặc chạy `npm audit fix --force`.
- Với STAGING-01, dùng [workflow Firebase Hosting DEV](docs/STAGING.md) cho `develop` và site `nail--dev`. Giữ Spark. Chỉ bật deploy sau khi quyền tester đã được duyệt và nghiệm thu. Vercel cũ bỏ qua `develop`, Production được xử lý ở giai đoạn riêng.

## Đồng bộ source giữa hai máy

- GitHub là nguồn source chuẩn. Đầu phiên kiểm tra `git status --short --branch`, nhánh, local HEAD và HEAD trên GitHub qua `git ls-remote origin`. Đối chiếu checkpoint trước khi sửa. Giữ thay đổi cục bộ khi hai máy lệch nhau và xử lý khác biệt trước khi tiếp tục.
- Trước khi push, đọc workflow và bộ lọc auto-deploy áp dụng cho nhánh, rà staged diff và chỉ đồng bộ source, tài liệu hợp lệ. Giữ credential, dữ liệu khách hàng và backup nhạy cảm ngoài commit.
- Cuối phiên, cập nhật checkpoint và đồng bộ cả WIP lên nhánh an toàn đã được duyệt. Xác minh local HEAD khớp remote và báo cáo nhánh, SHA, build ID nếu có, checkpoint và trạng thái working tree.
- Firebase Hosting chỉ phát hành từ working tree sạch ở commit đã đồng bộ đúng nhánh phát hành trên GitHub. Dùng guard trong workflow DEV hoặc quy trình PROD đã duyệt. Đối chiếu SHA và build ID trong `build-metadata.json` trước khi phát hành.

## Cách làm việc

- Không phân tích lại toàn bộ repository khi không cần. Chỉ đọc và cập nhật các phần tài liệu liên quan, và chỉ gọi MCP phục vụ trực tiếp cho task.
- Chỉ nâng cấp dependency hoặc mở rộng phạm vi khi đã được phê duyệt. Ưu tiên giải pháp đơn giản, vừa đủ với yêu cầu. Vẫn thực hiện các kiểm thử cần thiết.
- Đọc [PROGRESS](docs/PROGRESS.md) để biết trạng thái và bước đã được duyệt. Dùng [ARCHITECTURE](docs/ARCHITECTURE.md) để tra source và [ROADMAP](docs/ROADMAP.md) để tra tiêu chí nghiệm thu. Chỉ mở file và phần diff liên quan. Ưu tiên `rg` và log tóm tắt.
- Với task thiết kế, triển khai hoặc review UI/UX, dùng [`nail-design-system`](.agents/skills/nail-design-system/SKILL.md) và chỉ đọc các reference liên quan đến phạm vi hiện tại.
- Với Layout Redesign đã được duyệt, có thể thiết kế lại bố cục và cấu trúc trình bày. Dùng các skill bổ trợ theo vai trò trong `nail-design-system`, lấy chuẩn Nail App làm nguồn ưu tiên cho nhận diện và giữ nguyên các ranh giới nghiệp vụ.
- Dùng TypeScript có kiểu rõ ràng, tái sử dụng hook và logic hiện có. Giữ lệnh Firebase ngoài component hiển thị. Xử lý lỗi, retry, nhiều thiết bị và đổi UID ở ranh giới dữ liệu. Thêm test khi cần để bắt hồi quy hoặc hoàn thành tiêu chí nghiệm thu.
- Chạy kiểm tra liên quan, gồm type-check, build và kiểm thử bảo mật khi phạm vi yêu cầu. Với thay đổi dependency, kiểm tra lockfile, audit đầy đủ/runtime và install scripts. Dùng Emulator cho Rules và kiểm tra DEV trong phạm vi đã được duyệt.
- Cập nhật `docs/PROGRESS.md` sau mỗi giai đoạn với kết quả thực tế, kiểm thử, quyết định, việc còn thiếu và trạng thái phê duyệt. Báo cáo ngắn bằng tiếng Việt và tránh in source, log dài hoặc lặp tài liệu.

## Bảo mật và dữ liệu

- Giữ giá trị cấu hình local trong `.env.local` bị Git ignore. `.env.example` chỉ chứa tên biến và giá trị rỗng. `VITE_` được đóng vào bundle, vì vậy chỉ dùng Firebase Web App config. Giữ credential quản trị, token, file backup thật và dữ liệu khách hàng ngoài Git, `public/`, bundle và log.
- Dùng dữ liệu giả hoặc bản sao đã ẩn thông tin cá nhân khi kiểm thử DEV. Phân quyền Firestore theo UID ở Rules với mặc định từ chối. Mọi lần nhập backup phải có xác nhận tài khoản đích và có khả năng đối chiếu, tiếp tục và thử lại an toàn.

<!-- reqwise:begin -->
Reqwise Figma (MCP server reqwise-figma): before you interview the user for, or draw, any Figma diagram, design system, demo or copy work, call figma_docs({ section: "<kind>", level: "guide" }) and follow it.
<!-- reqwise:end -->
