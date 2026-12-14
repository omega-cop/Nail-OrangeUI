# Quy chuẩn component

Chọn pattern gần nhất trong [bản đồ dự án](project-context.md). Các bảng kết hợp với quy tắc trạng thái chung bên dưới. Chúng hướng dẫn thiết kế khi component nằm trong phạm vi được duyệt. Sidebar, bottom sheet và skeleton là mẫu dùng khi được yêu cầu. Repo chưa có primitive công khai dùng chung cho các mẫu này.

## Nút, điều hướng và lựa chọn

| Component | Anatomy và cách dùng | Size, spacing, chữ, màu, radius, bóng | Tương tác, responsive, accessibility |
| --- | --- | --- | --- |
| Button | Nhãn hành động, icon khi cần và trạng thái đang xử lý nếu thao tác hỗ trợ. Dùng link khi điều hướng URL. | Dùng `ui-button` với variant Primary, Secondary, Destructive hoặc Ghost. Mẫu Tạo hóa đơn ở 390 px có chiều cao tối thiểu 44 px, padding ngang 16 px, radius full, chữ Bai Jamjuree 14 px/700, icon 20 px và gap 8 px. | Dùng token hover, pressed và focus theo cấp. Disabled có opacity 60%. Giữ nhãn loading và cơ chế ngăn submit lặp hiện có. |
| Icon Button | Một icon SVG, tên truy cập và tooltip khi nội dung khó đoán. Tốt cho chỉnh sửa, xóa, cài đặt hoặc đóng. Với hành động mới hoặc mơ hồ dùng nhãn nhìn thấy. | Icon 20–24 trong vùng 44×44, radius 12 hoặc full. Nền thường trong hoặc surface, màu icon/primary/error. Bóng khi nổi độc lập. | Tên qua `aria-label`, tooltip hỗ trợ focus và hover. Giữ focus và vùng chạm dù đổi tint. |
| Floating Action Button | Icon hoặc icon và nhãn cho hành động chính theo ngữ cảnh. Chỉ dùng nếu cần luôn tiếp cận trong luồng dài. | Vùng 48–56, icon 24, gap 8 nếu có chữ 14/600. Radius 16–24 hoặc full. Nền primary, chữ on-primary, shadow-floating. | Giữ khoảng cách home indicator, nav, bàn phím và bản ghi cuối. Tên truy cập bắt buộc. Tránh tạo thêm FAB song song nút chính tương đương. |
| Tabs | Nhãn ngắn, dấu active, panel tương ứng. Dùng chuyển giữa các nhóm cùng cấp như hóa đơn/lịch hẹn. | Vùng chạm từ 44, gap 4–8, label 14/500–600. Nền surface/secondary, active selected + primary, radius 12–16, bỏ bóng nặng. | Khi triển khai tab ARIA, liên kết tab/panel và hỗ trợ phím mũi tên. Giữ focus nhìn thấy được. Cuộn ngang nếu cần và làm rõ mục đang chọn. |
| Segmented Control | 2–4 lựa chọn loại trừ nhau trong cùng một nhóm, ví dụ chế độ hiển thị ngắn. Dùng dropdown cho danh sách dài. | Nhóm nền secondary, padding 4, label 14/500, góc 12–16, mục chọn surface/selected. Shadow-sm chỉ khi cần tách mục chọn. | Vùng chạm 44 px và tên nhóm. Dùng radio hoặc tab theo chức năng thực. Giữ dấu selected khi ngắt hover hoặc kính bị tắt. |
| Header | Tiêu đề hoặc tên tiệm, điều hướng lùi và thao tác thiết yếu nếu màn hình có. | Padding ngang 16–24, gap 8–12, title 18–24/600–700. Radius 24 cho header nổi. Surface hoặc Glass Standard, shadow-card nhẹ. | Tiêu đề có thứ bậc đúng. Để tên dài co hoặc xuống dòng hợp lý, giữ vùng chạm và safe area. Tránh lấp nội dung khi scroll hoặc mở bàn phím. |
| Bottom Navigation | Các đích cấp cao, icon và nhãn có dấu active. Dùng điều hướng, đặt hành động tạo/lưu ở vùng chức năng. | Icon 20–24, vùng chạm 44, nhãn 12, padding 8–12, radius 24–32 hoặc full. Surface/Glass Elevated, selected và shadow-floating. | Có nhãn điều hướng và chỉ báo active cả ngoài màu. Dành khoảng safe area/scroll. Duy trì trạng thái, thứ tự và tên điều hướng khi đổi breakpoint. |
| Sidebar | Các đích nhóm rõ và dấu active. Dùng cho điều hướng desktop khi đã duyệt. | Padding 16–24, hàng từ 44, gap 8–12, label 14–16/500. Surface, divider hoặc selected, góc 12–24 tùy lớp, bóng nhẹ khi nổi. | Landmark nav, đánh dấu current và hỗ trợ bàn phím. Mobile dùng điều hướng hiện có hoặc mẫu đã duyệt. Tránh sidebar cố định che nội dung ở màn hẹp. |

## Form và truy vấn

| Component | Anatomy và cách dùng | Size, spacing, chữ, màu, radius, bóng | Tương tác, responsive, accessibility |
| --- | --- | --- | --- |
| Input | Label, ô nhập, hint/error và đơn vị khi cần. Dùng giá trị một dòng. | Cao từ 44, padding 12–16, gap label 4–8, chữ nhập 16 trên iPhone. Surface/background, viền control, radius 12–16, bóng tối thiểu. | Label liên kết trường, input mode phù hợp, focus rõ. Dùng `aria-invalid` và mô tả lỗi. Placeholder chỉ làm ví dụ. |
| Textarea | Label, vùng nhiều dòng, hint/lỗi. Dùng ghi chú nhiều câu. | Min-height khoảng 80, padding 12–16, chữ nhập 16 trên mobile, cùng viền/radius Input. Tránh bóng nặng. | Cho phép resize dọc thích hợp, giữ văn bản khi lỗi và đặt nhãn riêng. Kiểm tra cuộn và bàn phím Safari. |
| Select | Label, giá trị và chỉ báo chọn. Ưu tiên select native cho lựa chọn một giá trị, như tháng/năm hoặc danh mục. | Theo Input, chừa 12–16 bên chỉ báo, surface, radius 12–16, bóng nhẹ hoặc không bóng. | Kiểm tra VoiceOver, phím điều hướng và tên option tiếng Việt. Giữ chiều rộng cho lựa chọn dài. Dùng Dropdown cho danh sách thao tác. |
| Dropdown | Nút mở, danh sách thao tác có nhãn, icon hoặc dấu chọn khi cần. Dùng menu cài đặt hoặc quick action. | Padding lớp 8, mục từ 44 trên mobile, label 14/500, radius lớp 16–24, mục 12. Surface/Glass Elevated, shadow-floating. | Khớp semantics với chức năng, công bố trạng thái mở, đóng bằng Escape và trả focus. Tránh cắt mép hoặc bị bàn phím che. |
| Checkbox | Ô tích và nhãn. Dùng tùy chọn độc lập hoặc nhiều lựa chọn cùng nhóm. | Ô 16–20, vùng nhãn chạm 44, gap 8, label 14, viền control, radius nhỏ, accent primary và không bóng. | Dùng checkbox native khi phù hợp. Kiểm tra focus, checked và mixed nếu có danh sách tổng hợp. |
| Radio | Nút tròn và nhãn trong nhóm chỉ chọn một. | Dấu 16–20, hàng từ 44, gap 8, label 14, accent primary, viền control, full và không bóng. | Dùng cùng name, label và legend cho nhóm khi có form. Hỗ trợ điều hướng bằng mũi tên. Checkbox cho lựa chọn độc lập. |
| Switch | Nhãn, track và thumb. Dùng tùy chọn bật/tắt như âm lịch, khi trạng thái thay đổi tức thời theo luồng hiện có. | Track compact, vùng bấm qua nhãn, mục tiêu 44 khi có chỗ, gap 8, label 12–14. Track off control, on primary, full, thumb surface, bóng nhẹ. | Có trạng thái checked tên truy cập. Giữ focus nhìn thấy ở track. Dùng checkbox hoặc nút lưu nếu lựa chọn chỉ áp dụng sau submit. |
| Search Bar | Icon tìm, input có label, nút xóa khi cần và phản hồi lọc. Dùng trên danh sách có chức năng tìm hiện hữu. | Cao từ 44, padding 12–16, gap 8, chữ nhập 16 trên iPhone. Surface, viền control, radius 12–16, shadow-card nhẹ. | Dùng nhãn truy cập rõ đối tượng tìm. Hỗ trợ xóa và Enter đúng hành vi đang có. Nêu “Không tìm thấy…” khi lọc rỗng. |

## Nội dung nghiệp vụ và trực quan hóa

| Component | Anatomy và cách dùng | Size, spacing, chữ, màu, radius, bóng | Tương tác, responsive, accessibility |
| --- | --- | --- | --- |
| Card | Nhóm nội dung có cùng nhiệm vụ; có thể gồm tiêu đề, nội dung và thao tác. Dùng để phân nhóm, tránh bọc từng mẩu dữ liệu. | Padding 16–24, gap 8–16, title 18–20, body 14. Surface, radius 16–24, shadow-card nếu cần tách nền. | Card có thao tác cần mục tiêu truy cập rõ. Tránh lồng nút trong nút. Cho nội dung dài xuống dòng. |
| Statistic Card | Tên chỉ số, giá trị, kỳ/đơn vị và sparkline tùy chức năng. Dùng trong Dashboard. | Padding 16–24, gap 4–8, giá trị 24–32/700, nhãn 12–14. Surface hoặc gradient brand cho thẻ trọng tâm, radius 24, shadow-card. | Hiển thị giá trị bằng text. Giữ số đủ chỗ ở mobile và labels nhất quán ở desktop. Tránh chart trang trí làm lu mờ số. |
| List Item | Tên, metadata, giá/trạng thái và thao tác liên quan. Dùng cho hóa đơn, khách hoặc dịch vụ. | Padding 12–16, gap 8–12, title 14–16/600, metadata 12–14. Surface, divider hoặc radius 16–24, bỏ bóng ở từng dòng phẳng. | Mục tiêu chạm chính và icon thao tác phụ tách rõ. Cho chữ wrap, ưu tiên tên và số. Trạng thái selected, focus có dấu rõ. |
| Badge | Chữ ngắn và icon tùy chọn, dùng cho trạng thái hay loại giá. Dành tương tác cho chip hoặc nút. | Padding 4–8, chữ 12/500, radius 8 hoặc full, màu semantic và nền tương ứng, không bóng. | Diễn đạt nghĩa bằng chữ. Cho wrap khi cụm dài. Tránh badge trang trí hoặc block quan trọng chỉ có chữ 10 px. |
| Chip | Nhãn lọc hoặc giá trị chọn, có thể kèm nút bỏ chọn. | Padding 8–12, gap 4–8, label 12–14/500, full hoặc 12, secondary/selected, không bóng. | Chip tương tác có tên và trạng thái pressed/selected. Vùng chạm phù hợp, wrap khi có nhiều mục. Dùng select khi danh sách quá dài. |
| Calendar | Điều hướng tháng/năm, hàng ngày trong tuần, ô ngày và số doanh thu. Giữ ngày âm theo setting hiện có. | Gap nhỏ theo lưới 4, ô theo chiều rộng 7 cột, chữ ngày 12–14 và ngày âm phụ. Surface, divider, selected/primary, viền góc 8–16, shadow-sm cho khối. | Ô ngày là mục tiêu đầy đủ có nhãn ngày. Dấu hôm nay và ngày có tiền dễ hiểu. Giữ lịch 7 cột, tránh tràn số ở viewport nhỏ. |
| Date Picker | Trường ngày có label, giá trị, chỉ báo mở và phản hồi lỗi. Dùng khi cần chọn một ngày/form hoặc bộ lọc. | Theo Input, icon 20, padding 12–16, chữ nhập 16 trên iPhone, surface, radius 12–16. | Ưu tiên input date native khi đủ. Giữ ngữ nghĩa ngày/giờ theo logic hiện có. Kiểm tra nhập bằng tay, bàn phím và đóng picker trên iOS. |
| Table | Caption hoặc tên vùng, header và hàng/cột có ý nghĩa. Hợp với so sánh dịch vụ ở viewport rộng. | Ô padding 8–16, header 12–14/600, dữ liệu 14, số căn phải. Surface, divider, radius nhóm 12–16 nếu có bao, không bóng từng hàng. | Dùng `th` và scope, giữ cột/giá trị khi cuộn. Mobile dùng pattern danh sách hiện có khi phù hợp. Tránh bảng chỉ để dàn layout. |
| Chart | Tên, trục, đơn vị, dãy dữ liệu, tooltip và tóm tắt. Dùng Recharts cho số thật. | Axis/caption 12, tooltip padding 8–12, chữ 13–14, radius 16, nền solid, shadow-floating. Dùng chart-series/grid/axis/highlight. | Cung cấp tóm tắt đọc được ngoài tooltip hover. Kiểm tra chạm, thứ tự ngày, số dài, text contrast và reduced motion. Giữ hàm tổng hợp dữ liệu hiện có. |

## Lớp nổi và trạng thái

| Component | Anatomy và cách dùng | Size, spacing, chữ, màu, radius, bóng | Tương tác, responsive, accessibility |
| --- | --- | --- | --- |
| Dialog | Tiêu đề, nội dung, đóng/hủy và hành động xác nhận. Dùng tác vụ cần tập trung hoặc xác nhận xóa. | Padding 16–24, gap 12–16, heading 20–24, body 14–16. Radius 24–32, surface/Glass Elevated đủ đặc, overlay và shadow-floating. | Cân nhắc `dialog` native như tài khoản. Có tên, quản lý focus/escape và trả focus. Cuộn phần nội dung, giữ nút ở màn hẹp. |
| Bottom Sheet | Tiêu đề, nút đóng, thân và hành động; tay nắm chỉ khi có tương tác kéo. Dùng tác vụ mobile ngắn. | Padding 16–24 cộng safe area, gap 12–16, heading 18–20; góc trên khoảng 32, solid hoặc Glass Elevated, overlay và shadow-floating. | Có cách đóng bằng nút và bàn phím, tránh chỉ dựa vào kéo. Giữ nút phía trên bàn phím, thân cuộn được. Desktop dùng biến thể thích hợp khi được duyệt. |
| Toast | Thông báo ngắn, icon tùy chọn, hành động chỉ khi hữu ích. Dùng phản hồi không gián đoạn như thông báo PWA hiện có. | Padding 8–16, gap 8, body 14/500, radius 12–16, surface/Glass Elevated hoặc nền semantic, shadow-card. | `role="status"` cho thông tin thường, alert khi cần thông báo khẩn. Giữ focus ở tác vụ, tránh đè nav và chứa lỗi cần lưu giữ lâu. |
| Skeleton | Khối thay thế hình dạng nội dung đang tải. Dùng tải dữ liệu đã biết trước bố cục. | Kích thước theo mục thật, gap theo layout, secondary/divider, bán kính tương ứng, không bóng. Dùng nhãn tải ngoài khối trang trí. | Đánh dấu vùng busy, ẩn khối hình khỏi trợ năng. Ưu tiên tĩnh trong reduced motion, dừng khi tải xong. Dùng empty/error nếu tải đã kết thúc. |
| Empty State | Tiêu đề hoặc câu giải thích và hành động sẵn có nếu phù hợp. Dùng khi chưa có dữ liệu hoặc lọc không có kết quả. | Padding 16–32, gap 8–12, title 16–18/600, body 14, surface/background, radius nhóm 16–24, tránh bóng nặng. | Phân biệt theo bối cảnh, tên nút cụ thể. Giữ tiêu đề màn và bộ lọc. Dùng trạng thái chờ khi dữ liệu còn đang tải. |
| Error State | Nội dung lỗi ngắn, vị trí lỗi và đường phục hồi hiện có. Dùng lỗi đã xác định. | Inline gap 4–8, chữ 12–14, banner padding 12–16, radius 12, error/error-surface, không cần bóng lớn. | Kết nối lỗi với trường; dùng alert cho lỗi cần chú ý. Giữ dữ liệu nhập và hành động retry có sẵn. Tránh lẫn lỗi với kết quả chưa rõ. |
| Offline State | Banner ngắn, dữ liệu nào đang xem và hành động thử lại/đăng nhập khi luồng hỗ trợ. | Padding 8–16, body 14, radius 12, warning/warning-surface, shadow-card nếu banner nổi. | Lấy trạng thái DB-07, giữ nhãn truy cập và phần nhập. Kiểm tra xuống dòng ở 375 px. Giữ banner hoạt động khi app offline và tránh che thao tác chính. |

## Ma trận trạng thái dùng chung

| Trạng thái | Quy tắc |
| --- | --- |
| Default | Nhận biết vai trò bằng anatomy, token nền/chữ và tên truy cập phù hợp. |
| Hover | Chỉ có giá trị hỗ trợ ở thiết bị có con trỏ. Dùng tint hoặc độ nổi nhẹ và giữ tương phản. |
| Pressed | Dùng token active/pressed ngay khi nhấn. Giữ hình học và vùng tương tác ổn định. |
| Focus | Giữ vòng focus tương phản bằng `focus-visible`; với control ẩn dùng peer/focus-within cho dấu focus nhìn thấy được. |
| Selected | Dùng nền selected cùng check, vạch, nhãn hoặc dấu khác. Dùng semantic `checked`, `aria-selected`, `aria-current` hoặc `aria-pressed` theo đúng vai trò. |
| Disabled | Chỉ dùng khi hành động thực sự vô hiệu, thể hiện bằng thuộc tính và token disabled. Nêu lý do nếu người dùng cần để tiếp tục. |
| Loading | Giữ kích thước, thông báo busy bằng chữ hoặc live region. Chặn lần thực hiện trùng bằng cơ chế đã có. |
| Error | Dùng token error và giải thích ngắn. Với trường nhập giữ label, thông tin người dùng nhập và liên kết mô tả lỗi. |

Component tĩnh như badge, table và skeleton chỉ dùng state phù hợp. Giữ native semantics nếu có tương tác và tránh biến các khối mô tả thành điều khiển giả.
