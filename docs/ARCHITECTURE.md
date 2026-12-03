# Kiến trúc và dữ liệu hiện tại

Nail-OrangeUI là React 18 SPA viết bằng TypeScript, build với Vite và Workbox PWA. `index.tsx` khởi tạo Firebase App trước khi render `App.tsx` trong React Strict Mode. `App.tsx` điều hướng bằng state, điều phối các hook và truyền dữ liệu cho component. Tầng nghiệp vụ hiện lưu trên trình duyệt.

| File hoặc nhóm | Vai trò |
| --- | --- |
| `lib/firebase.ts`, `lib/firebaseConfig.ts`, `vite-env.d.ts` | Firebase App singleton, kiểm tra sáu biến env và project DEV ở runtime và trong cấu hình Vite. |
| `App.tsx`, `hooks/` | Các màn hình, lưu Local Storage, CRUD, thao tác nhiều bản ghi, nhắc hẹn, xuất và nhập JSON. |
| `components/BillEditor.tsx`, `BillList.tsx`, `BillViewModal.tsx` | Tạo và chỉnh sửa hóa đơn/lịch, lọc danh sách, in và xuất ảnh. |
| `components/CustomerList.tsx`, `ServiceManager.tsx` | Hồ sơ và lịch sử khách hàng, dịch vụ, danh mục và thứ tự hiển thị. |
| `components/Dashboard.tsx`, `RevenueCalendar.tsx`, `utils/dateUtils.ts` | Báo cáo doanh thu, bộ lọc theo ngày giờ trình duyệt và định dạng VND. |
| `types.ts`, `vite.config.ts`, `index.html` | Model nghiệp vụ, build và manifest PWA, app shell và tài nguyên giao diện. |

## Local Storage

| Khóa | Model và trường quan trọng |
| --- | --- |
| `nailSpaBills` | `Bill[]` gồm ID, tên khách, ngày ISO, dòng dịch vụ, tổng tiền, giảm giá và ghi chú tùy chọn. Mỗi dòng có ID, `serviceId`, tên, biến thể tùy chọn, giá dòng và số lượng. |
| `nailSpaBookings` | `Booking[]` mở rộng `Bill` với `createdAt` ISO tùy chọn. |
| `nailSpaCustomers` | `Customer[]` gồm ID, tên, số điện thoại và ngày sinh `YYYY-MM-DD` tùy chọn. |
| `nailSpaServices` | ID, tên, giá, loại giá, biến thể, cho phép nhập số lượng và `categoryId`. Có 18 dịch vụ mẫu. |
| `nailSpaCategories` | ID và tên. Thứ tự mảng là thứ tự hiển thị. Có 4 danh mục mẫu. |
| `nailSpaShopSettings` | `shopName`, `billTheme`. |
| `nailSpaNotifiedBookings` | Danh sách ID đã nhắc hẹn. Đây là trạng thái thiết bị, nằm ngoài sáu nhóm backup nghiệp vụ. |

## Những hành vi cần giữ

- Hóa đơn lưu snapshot giá dòng và tổng tiền. Báo cáo dùng `Bill.total`. Danh sách hiện lọc theo ngày hoặc tên trên mảng đã tải. Màn hình khách hàng ghép lịch sử theo tên chuẩn hóa và hiển thị khách hàng ảo từ hóa đơn.
- Cả danh sách lịch hẹn và popup nhắc hẹn đều có thao tác chuyển lịch thành hóa đơn. Hiện mỗi luồng gọi tạo hóa đơn rồi xóa lịch. Thao tác đổi tên hoặc xóa khách hàng hiện đi dây chuyền sang hóa đơn và lịch liên quan.
- Danh mục giữ được thứ tự kéo thả. Xóa danh mục giữ dịch vụ và tham chiếu cũ. `App` và `BillList` hiện khởi tạo `useShopSettings` riêng.
- Backup cũ xuất đủ sáu nhóm nghiệp vụ. Luồng khôi phục hiện bỏ qua `bookings` và `customers`, đồng thời reload ngay sau cập nhật state. Hợp đồng khôi phục mới nằm trong [ROADMAP](ROADMAP.md).
- Service worker hiện precache app shell và asset tĩnh. Local Storage và cache PWA gắn với origin. Localhost và Vercel Preview không thể mở Local Storage của Production. Dùng file xuất để chuyển giữa origin khi đã được phê duyệt.
