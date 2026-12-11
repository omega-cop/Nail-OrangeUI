# STAGING-01 · Nail Spa DEV

Domain dự kiến là `https://nail-orange-ui-dev.vercel.app`. Địa chỉ này chỉ trở thành URL nghiệm thu khi thuộc project DEV và vượt qua kiểm tra quyền truy cập. Các bước dưới đây áp dụng trên máy công ty hoặc máy nhà.

## Project Vercel DEV

1. Xác minh quyền quản trị, gói hiện tại và khả năng dùng tên domain. Dùng project DEV riêng cho cùng repository. Trong project DEV, đặt **Production → Branch Tracking → develop** trước lần phát hành đầu. Nếu trình nhập repo chọn `main` và yêu cầu Deploy ngay, dừng để cấu hình project DEV riêng trước khi mở deploy Git. [Cấu hình nhánh Vercel](https://vercel.com/docs/git#production-branch)
2. Bật **Deployment Protection → Vercel Authentication → All Deployments** và chỉ cấp quyền tester. Dùng domain cố định trên trang Domains của project DEV. Vercel công bố bảo vệ cả domain chính với Vercel Authentication trên mọi gói. Đối chiếu điều kiện Hobby và quyền tester trong team hiện tại trước khi phát sinh phí. [Bảo vệ tất cả deployment](https://vercel.com/changelog/protect-production-deployments-for-free-on-every-plan) · [Điều kiện Hobby](https://vercel.com/docs/plans/hobby)
3. Chọn framework Vite, Node 24, output `dist`, build command `npm run build -- --mode staging`. Cấu hình biến cho **Production của project DEV**. Đặt `NAIL_STAGING_ORIGIN` đúng HTTPS origin đã được gắn domain. Nhập sáu biến `VITE_FIREBASE_*` từ Web App config của `nail--dev` theo [mẫu tên biến](../.env.example). Giữ `VITE_DATA_SOURCE` trống trong build Staging. Giữ token quản trị và service account ngoài các biến `VITE_*`.
4. Xác minh bằng quyền quản trị hoặc bằng chứng cấu hình rằng push `develop` chỉ tự động cập nhật DEV. Commit `2bca859` đã có deployment Vercel thành công trên kết nối đang tồn tại. Nếu việc cô lập cần thay đổi project cũ, xin duyệt riêng trước khi push. Giữ cấu hình project cũ và `main` trong phạm vi được bảo vệ.

## Firebase DEV và kiểm tra

- Trong đúng project `nail--dev`, đối chiếu Web App config, gói Firebase, provider Auth, Rules hiện hành và máy chủ nhận yêu cầu từ domain mới. Khi domain DEV đã được xác nhận sở hữu, thêm đúng hostname của domain tại **Authentication → Settings → Authorized domains** nếu thiếu. Giữ các domain, Rules và index hiện có.
- Dùng hai tài khoản thử đã xác minh email. Đăng nhập cùng tài khoản A trên hai trình duyệt độc lập và đối chiếu UID, dữ liệu có sẵn và cập nhật realtime bằng một bản ghi giả. Chuyển sang tài khoản B và xác nhận dữ liệu A không xuất hiện. Thử reconnect và ca chưa rõ kết quả lưu với dữ liệu giả. Cách ly Firebase theo UID và quyền vào Vercel là hai kiểm tra riêng.
- Trên Safari iPhone, đăng nhập Vercel và Firebase ở domain cố định. Thêm Nail Spa DEV vào màn hình chính, mở từ icon, rồi thử đóng/mở, foreground và mất mạng. Ghi xem Vercel yêu cầu đăng nhập lại sau lúc cài, khởi động lại hay cập nhật. Nếu cổng Vercel gây trở ngại, đề xuất giới hạn tester bằng quyền Firebase phía server và Rules DEV chặt hơn để xin phê duyệt riêng.
- Kiểm tra nhãn DEV, tên/icon PWA, scope, build ID trong Cài đặt và precache ở đúng origin. Kiểm tra `index.html`, `sw.js`, manifest và asset có hash qua header thực tế của Vercel. Dùng hai build liên tiếp để xác nhận worker mới chờ khi đang có nháp rồi cập nhật sau khi an toàn. Workbox và storage của mỗi môi trường nằm trên origin riêng. Vite Preview chỉ dùng để kiểm tra cục bộ.
- Xác nhận localhost và Emulator theo luồng cũ. Chỉ dùng dữ liệu giả trên DEV. Đối chiếu quota trong Firebase Console trước nghiệm thu nhiều thiết bị. [Giá Firestore](https://firebase.google.com/docs/firestore/pricing)

## Phân biệt các bản chạy

| Bản chạy | Nguồn và điểm vào |
| --- | --- |
| Staging đã build | HTTPS origin cố định, Firebase Auth và Firestore `nail--dev`, badge DEV, tên Nail Spa DEV và icon có dấu DEV. Sai origin hoặc sai cấu hình chặn bootstrap hoặc build. |
| Localhost | Các chế độ hiện có giữ nguyên. `VITE_DATA_SOURCE=firestore-emulator` chỉ dùng trong phiên dev thử trên loopback. |
| HTTPS Emulator nội bộ | Dùng mode `iphone-emulator` theo [hướng dẫn iPhone](IPHONE_PWA_TEST.md). |
| Build mặc định | Giữ lựa chọn dữ liệu, manifest và tài nguyên nhận diện hiện có. |

Nếu máy chưa có phiên quản trị, đăng nhập Vercel qua `npm exec --yes --ignore-scripts --package vercel@69.0.0 -- vercel login` và Firebase qua `npm exec --yes --ignore-scripts --package firebase-tools@15.38.1 -- firebase login --reauth`. Thực hiện đăng nhập trong trình duyệt của nhà cung cấp, rồi xác minh scope Vercel và quyền với riêng `nail--dev`.
