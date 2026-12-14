<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Hóa Đơn Nail Spa

Ứng dụng React và Vite để quản lý hóa đơn, lịch hẹn, dịch vụ và khách hàng.

## Chạy ở môi trường DEV

1. Dùng Node.js 24, từ `24.12.0` trở lên. Repo dùng `24.23.0` để kiểm thử local và npm 11 để kiểm tra chính sách install scripts.
2. Giữ cấu hình Firebase DEV trong `.env.local`. Nếu chưa có file, dùng `.env.example` làm mẫu và điền sáu biến từ Firebase Web App của dự án `nail--dev`.
3. Chạy `npm ci` rồi `npm run dev`. Mở [http://localhost:3000](http://localhost:3000).
4. Chạy `npm run typecheck` để kiểm tra TypeScript và `npm run build` để tạo bản build PWA. Dùng `npm run preview` để kiểm tra bản build tại địa chỉ Vite in ra.

Vite kiểm tra cấu hình Firebase trước khi khởi động hoặc build. Khi cấu hình thiếu hoặc trỏ sai dự án, thông báo trong terminal chỉ tên biến cần kiểm tra. `.env.local` được Git ignore. Biến `VITE_` được đưa vào bundle web, vì vậy chỉ dùng Firebase Web App config, không đặt service account, mật khẩu hoặc token quản trị trong các biến này.

## Cấu hình Vercel Preview

Dùng Node.js `24.x`, với mức tối thiểu `24.12.0` theo `package.json`. Khi Preview đã được phê duyệt, khai báo sáu biến Firebase cho riêng Preview của branch `develop` và trỏ về `nail--dev`.
