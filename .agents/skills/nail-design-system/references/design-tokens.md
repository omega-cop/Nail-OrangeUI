# Design tokens

[styles/theme.css](../../../../styles/theme.css) là nguồn token CSS. [tailwind.config.js](../../../../tailwind.config.js) ánh xạ sang utility của Tailwind 3. Dùng utility có sẵn trong JSX và `rgb(var(--color-…))` cho SVG, CSS hoặc thuộc tính style của biểu đồ cần nhận màu trực tiếp.

| Vai trò | CSS | Tailwind | Giá trị |
| --- | --- | --- | --- |
| Primary | `--color-primary` | `primary` | #850C0E |
| Primary Dark | `--color-primary-dark` | `primary-dark` | #610709 |
| Primary Accent | `--color-primary-accent` | `primary-accent` | #A52228 |
| Primary Light | `--color-primary-light` | `primary-light` | #F5DCDC |
| App Shell | `--color-shell` | Dùng trong CSS shell | #850C0E |
| Nền sâu của shell | `--color-shell-depth` | Dùng trong CSS shell | #610709 |
| Chữ và icon trên shell | `--color-on-shell` | Dùng trong CSS shell | #FFF9F2 |
| Nền trường và các màn ngoài shell | `--color-background` | `background` | #FFF9F2 |
| Surface | `--color-surface` | `surface` | #FFF9F2 |
| Surface Secondary | `--color-surface-secondary` | `secondary` | #F5EAE2 |
| Text Primary | `--color-text-primary` | `text-main` | #30201F |
| Text Secondary | `--color-text-secondary` | `text-light` | #796B66 |
| Border | `--color-border` | `border` | #E8D9D2 |
| On Primary | `--color-on-primary` | `on-primary` | #FFF9F2 |

- Dùng `--color-shell` cho lớp nền App Shell, `bg-surface` cho các khối nội dung và `bg-secondary` cho vùng hỗ trợ. Dùng `bg-background` cho trường nhập và các màn ngoài shell. Trên Dashboard, dùng số doanh thu đỏ trong khối kem. Dành gradient cho phản chiếu kính và các trường hợp đã có yêu cầu riêng.
- Nút chính dùng `bg-primary text-on-primary`, `hover:bg-primary-hover` và `active:bg-primary-pressed`. Nút phụ dùng `bg-secondary text-text-main` cùng `secondary-hover` và `secondary-pressed`. Dùng `selected` với chữ hoặc dấu nhận biết lựa chọn. Dùng `disabled` và `on-disabled` cho trạng thái vô hiệu, kèm thuộc tính phù hợp.
- `border` và `divider` dùng để phân nhóm. Dùng `control` khi viền là dấu hiệu nhận biết điều khiển. Dùng `focus` cho outline bàn phím, `icon` cho icon phụ và `muted-strong` cho chữ phụ trên nền nhuộm màu.
- Ghép `success`, `warning`, `error`, `info` với nền `*-surface` tương ứng và thông điệp hoặc icon có tên truy cập. Giữ các màu cảnh báo, huy chương và biến thể mẫu hóa đơn đúng vai trò. Loại màu cam thương hiệu cũ khỏi UI mới. Giữ ID mẫu hóa đơn khi thay cách trình bày.
- Dùng `overlay` hoặc `overlay-soft` cho lớp phủ, `--gradient-canvas` cho nền và `--color-chart-series/grid/axis/highlight` cho biểu đồ. Với nhiều dãy số, giữ cách nhận diện bằng nhãn hoặc hình dạng bên cạnh màu.
- Dùng radius hiện có 8, 12, 16, 20, 24, 32 px và full. Dùng `shadow-sm` cho điều khiển nhỏ, `shadow-card` cho vùng nội dung cần tách, `shadow-soft` cho điểm nhấn và `shadow-floating` cho lớp nổi. Dùng lớp Tailwind hoàn chỉnh trong ánh xạ biến thể để build nhận diện được.

## Tương phản

Mục tiêu WCAG AA là 4,5:1 cho chữ thường, 3:1 cho chữ lớn đủ chuẩn và 3:1 cho phần đồ họa hoặc biên điều khiển cần thiết. Đo cả nền đã pha alpha, gradient và nội dung cuộn dưới kính khi chúng có thể ảnh hưởng tương phản.

Trong UI-01, `text-light` trên nền kem đạt 4,89:1. `text-light` trên `secondary` và `selected` tụt dưới 4,5:1. Dùng `muted-strong` ở hai nền này. `on-primary` trên `primary` đạt 9,77:1, `control` trên `surface` đạt 4,30:1. Các số này áp dụng cho cặp màu đặc đã đo.
