# Kế hoạch Firebase đã thống nhất

Thực hiện trên `develop` với Firebase DEV `nail--dev`. Mỗi giai đoạn có cổng nghiệm thu và phê duyệt. Quyết định ngày 04/12/2026 cho phép bắt đầu DB-01 khi Authentication còn các ca chờ nghiệm thu. Xem trạng thái thực tế trong [PROGRESS](PROGRESS.md).

## 1. Nền tảng kỹ thuật và Firebase App

Cài đặt sạch, type-check và build PWA trên Node 24. Kiểm tra audit, install scripts, bộ biến môi trường và cấu hình sai dự án. Firebase App chỉ có một instance khi khởi tạo lại cùng cấu hình. Kiểm tra giao diện và dữ liệu giả trong Local Storage trên dev và preview local.

## 2. Authentication

- Email/Password đăng ký, đăng nhập, xác minh và gửi lại email, quên mật khẩu, đăng xuất và duy trì phiên. Đề xuất phiên theo tab mặc định và cho phép ghi nhớ trên thiết bị tin cậy. Khóa màn hình nghiệp vụ khi đang khôi phục phiên hoặc email chưa xác minh. Làm mới token sau xác minh.
- Google OAuth và liên kết Google với Email/Password. Xác thực lại tài khoản đang sở hữu dữ liệu, xác nhận liên kết, giữ cùng UID và xử lý trùng credential. Giữ bảo vệ chống dò email. Nếu hai phương thức đã thuộc hai UID, dừng để xử lý xung đột tài khoản. Kiểm chứng API liên kết phù hợp với cấu hình DEV.
- Nghiệm thu cả hai phương thức, khôi phục phiên, đổi tài khoản, thông báo lỗi và UI trên Chrome, Safari/iOS PWA. Xác minh từng provider và OAuth redirect ở môi trường được phép.

### Checklist Authentication trước Production

AUTH-10B đạt 7/7 trên Firebase DEV theo kết quả người dùng xác nhận. AUTH-10A chưa kiểm thử DEV. Khả năng thay provider khi popup liên kết chạy đồng thời đã được quan sát trên Emulator. Trước khi phát hành Production, hoàn tất kiểm tra AUTH-10A, bổ sung UID trước/sau cho AUTH-03 và bằng chứng các ca ngoài luồng chính của AUTH-07, đối chiếu checklist gốc và nghiệm thu AUTH-11/AUTH-12. Giai đoạn 2 vẫn mở trong khi thực hiện Firestore.

## 3. Firestore và đồng bộ

Kiến trúc DB-01 đã được duyệt ngày 04/12/2026. DB-02 đến DB-05 đã được nghiệm thu, gồm Rules v1/v2 và smoke test Firebase DEV. DB-06 đã đạt trên Emulator và Firebase DEV từ localhost, gồm listener theo UID, phân trang và kiểm tra mở lại PWA lúc offline bằng Chrome. Local Storage vẫn là nguồn mặc định. DB-07 chờ phê duyệt. Xem kết quả trong [PROGRESS](PROGRESS.md). Các ca Authentication đang mở giữ trong checklist trước Production.

| Bước | Phạm vi và thứ tự | Tiêu chí nghiệm thu |
| --- | --- | --- |
| DB-01 · Phân tích Data Model | Đọc baseline và đối chiếu sáu nhóm dữ liệu, quan hệ, backup, trạng thái phiên, nguồn mặc định và các thao tác nhiều bản ghi. | Có bảng dữ liệu hiện tại, schema/IDs, repository, rủi ro và ước tính chi phí, kế hoạch thử và các lựa chọn cần duyệt. Hoàn tất và đã được phê duyệt. |
| DB-02 · Thiết lập Firestore DEV | Chuẩn bị cấu hình local Emulator và chặn nhầm môi trường. Dùng database DEV hiện hữu theo thông số đã được người dùng xác nhận. | Firebase Auth dùng lại cấu hình hiện tại. SDK Firestore thử dùng app và project demo riêng với loopback cố định. Test dừng khi endpoint khác cấu hình. Xác nhận phiên bản SDK, công cụ và kết nối. Trước triển khai, xác nhận database đúng project, region và quyền CLI. |
| DB-03 · Security Rules | Kiểm thử Rules trên Emulator, triển khai Rules cùng hai composite indexes vào DEV sau xác minh CLI, rồi chạy smoke test. | UID hợp lệ đã xác minh đọc/ghi được đúng path, gồm cả get/list. Từ chối khách chưa đăng nhập, email chưa xác minh, chéo UID, query sai phạm vi, path lạ, trường sai và revision lỗi. Thử create/update/delete, batch/transaction, các giới hạn kiểm tra và trường lồng. |
| DB-04 · Data Repository | Tạo hợp đồng, converter, adapter Firestore và cơ chế gắn UID/thế hệ phiên. | Kiểm tra round-trip domain/DTO, ID, timestamp, giá, trường tùy chọn, và lỗi dữ liệu. Callback phiên cũ bị loại. Hồi quy Auth và local qua kiểm tra tự động. |
| DB-05 · CRUD sáu nhóm dữ liệu | Hoàn thành. Gắn repository v2 vào hook/UI, thứ tự danh mục, doanh thu và export đủ sáu nhóm. Local Storage là mặc định. | Người dùng đã chấp nhận triển khai DEV và smoke test 12/12. Chuẩn hóa ngày nghiệp vụ, giữ snapshot và phân biệt khách theo UID/ID. Chế độ cloud được chọn rõ ràng trên localhost. |
| DB-06 · Realtime Synchronization | Listener theo UID và phạm vi, pagination, dùng chung listener cho truy vấn giống nhau. | Thiết bị thứ hai thấy tạo/sửa/xóa của thiết bị thứ nhất. Reconnect, Strict Mode và đổi màn hình không nhân listener. UID mới chỉ thấy dữ liệu của mình. Dashboard, lịch tháng, lọc, gợi ý và lịch sử giữ ngữ nghĩa khi tải theo trang. Đo reads và số listener. |
| DB-07 · Offline Support | Đợt đầu cache RAM, đọc dữ liệu phiên đã tải và trạng thái lỗi/đang chờ. Thử trên desktop và iOS PWA. | Kiểm thử offline sau khi đã tải, cold start offline, reconnect, đóng/mở lại, iOS vào nền, mất mạng lúc ghi và đăng xuất. Không báo thành công sớm, không lộ cache phiên cũ và không ghi dữ liệu nghiệp vụ sang Local Storage. IndexedDB/ghi offline bền vững cần quyết định riêng. |
| DB-07 · PWA Auto Update | Chủ động kiểm tra worker lúc mở app, foreground, reconnect và mỗi 5 phút. Cập nhật tự động khi các cửa sổ đồng ý và bản mới đã precache xong. | Giữ nháp, giao dịch và phiên qua ca A → B nhiều cửa sổ, lỗi tải và reconnect. Kiểm tra build ID, cache app shell và giới hạn reload trên Chrome/WebKit, sau đó nghiệm thu riêng trên iPhone thật. |
| DB-08 · Conflict Handling | Hoàn thiện transaction, revision, retry ổn định, chuyển lịch, đổi thứ tự và thao tác dây chuyền. Thiết kế hợp đồng revision từ DB-03/04 và áp dụng sớm cho CRUD ở DB-05. | Hai thiết bị sửa/xóa cùng bản ghi không ghi đè im lặng. Hai lần chuyển một lịch chỉ có một hóa đơn. Hai thiết bị đổi danh mục và khách đồng thời không tạo trạng thái dở dang. Hồ sơ trùng tên được tách theo ID. Thao tác vượt giới hạn dừng nguyên vẹn. Kiểm tra snapshot lịch sử và export phát hiện thay đổi khi đang quét. |
| DB-09 · UID Isolation Testing | Kiểm thử đối kháng trên Emulator với hai UID mới và một UID chưa xác minh. Chạy ca Rules cơ bản sớm ở DB-03. | Ma trận truy cập đủ sáu nhóm và đường dẫn nội bộ cho đúng UID, chéo UID, chưa đăng nhập và chưa xác minh. Thử đổi UID liên tab khi đọc/ghi/xuất đang chạy, cache/offline và callback về muộn. Không thấy state A trong B, không ghi nhầm UID, bảy khóa local/legacy còn nguyên trong cloud mode. |
| DB-10 · Multi-device Testing | Chạy Chrome desktop và Safari/iOS PWA thật với dữ liệu giả sau các bước trên. Xác nhận DEV bằng tài khoản thử riêng chỉ khi đã duyệt Rules/index, chế độ cloud và phạm vi DEV. | Đo từ xác nhận ghi đến thiết bị thứ hai thấy thay đổi, đề xuất p95 tối đa 3 giây ở mạng thử ổn định. Đối chiếu số lượng, UID, revision, tổng doanh thu, export, restart và reconnect. Chạy lại tình huống tranh chấp và diễn tập rollback mà giữ cả kho local lẫn cloud. Ghi số reads/writes thực tế và giới hạn còn lại. |

### Chuẩn bị tích hợp DB-05

| Nhóm | Đối chiếu giữa domain và Firestore Rules |
| --- | --- |
| Hóa đơn, lịch hẹn | `date` ISO chuyển thành `Timestamp`, `bookingCreatedAt` dùng giờ server khi tạo. Mỗi bản ghi có 1–6 dòng dịch vụ. `price` của dòng đã gồm số lượng. Cặp giảm giá đi cùng nhau. Hóa đơn mới kiểm tra tổng với cách làm tròn hiện tại. Chuyển lịch giữ snapshot và tổng đã lưu. |
| Khách hàng | Tên có thể trùng. `dob` giữ ngày thuần và được kiểm tra theo lịch. `customerId` xuất hiện ở hóa đơn/lịch khi có liên kết rõ ràng. |
| Dịch vụ | Tầng cloud chuẩn hóa `priceType` và `allowQuantity` từ trường tùy chọn của domain. Giá biến thể yêu cầu giá cơ sở bằng 0 và 1–6 biến thể. ID biến thể và ID dòng phải riêng trong từng bản ghi. |
| Danh mục và cài đặt | Thứ tự lưu ở `settings/shop.categoryOrder`, tối đa 20 ID duy nhất. Các thao tác thêm/xóa danh mục đi cùng lần sửa thứ tự. `billTheme` dùng một trong năm giá trị hiện có. |

Dữ liệu mặc định trong code có 4 danh mục và tối đa 2 biến thể trên một dịch vụ. Chưa có backup mẫu được cấp quyền sử dụng. Ngưỡng 6 dòng hóa đơn, 6 dòng lịch, 6 biến thể và 20 ID danh mục là giới hạn của schema v1. Có thể dùng thống kê tổng hợp để định cỡ ca kiểm thử khi có dữ liệu mẫu. Schema v2 đã triển khai trên DEV, chọn nguồn Firestore riêng theo phiên localhost. [Kiến trúc schema v2](ARCHITECTURE.md#db-05--schema-v2-trên-emulator-và-firebase-dev)

1. **Dịch vụ** tích hợp CRUD và biến thể trong ServiceManager.
2. **Danh mục** tích hợp thứ tự, giữ tham chiếu lịch sử khi đổi/xóa và kiểm tra thêm/xóa đồng thời.
3. **Cài đặt** tích hợp tên tiệm, mẫu hóa đơn và thao tác khởi tạo mẫu có thể thử lại.
4. **Khách hàng** dùng `customerId` trong trình chọn. Tách hồ sơ trùng tên sau khi chuẩn hóa. Nhập tên tự do, khách ảo và lịch sử mơ hồ giữ tên snapshot. Thao tác dây chuyền dùng ID. Đối chiếu legacy thuộc giai đoạn migration đã duyệt riêng.
5. **Hóa đơn** giữ ảnh chụp tên, giá, số lượng và công thức chiết khấu tại lúc lập.
6. **Lịch hẹn** tích hợp CRUD, hoãn, nhắc hẹn và chuyển nguyên tử bằng ID cố định. Chốt phạm vi lịch đang hoạt động cho thao tác liên quan đến khách hàng.
7. **Doanh thu** đối chiếu tổng từ hóa đơn đã công bố, theo khoảng ngày Việt Nam và qua nhiều trang.
8. **JSON export** quét đủ sáu nhóm, giữ định dạng hiện tại và so mốc trước/sau khi đọc.

**Triển khai DEV.** Tạo bản ghép Rules v1/v2 bằng `node scripts/composeFirestoreV2.ts <file-mới-ngoài-repo>`. Bộ kiểm thử `test:schema-v2` nạp bản ghép đó trên Emulator. Phạm vi DEV là Rules của `(default)`. Hai composite indexes v1 đã `READY`, còn v2 dùng các index có sẵn. Bản backup rollback là Rules v1 hoạt động trước triển khai. Bộ Rules chỉ v2 đi kèm cấu hình Emulator.

#### Nghiệm thu DB-05 với Firebase DEV từ localhost

Dùng PowerShell tại checkout `develop`, với `.env.local` của `nail--dev`. Mở hồ sơ trình duyệt riêng và đăng nhập bằng tài khoản thử DEV đã xác minh email.

```powershell
$env:VITE_DATA_SOURCE = 'firestore-dev'
npm.cmd run dev -- --port 3001 --strictPort --bypass-lock
```

Mở `http://localhost:3001/` và dùng dữ liệu giả trong năm luồng:

1. Tạo/sửa dịch vụ nhiều biến thể, thao tác thứ tự danh mục và đổi mẫu hóa đơn.
2. Tạo hai khách cùng tên. Chọn từng hồ sơ trong gợi ý và kiểm tra lịch sử thuộc đúng khách.
3. Lập hóa đơn và lịch từ 7 dòng. Chuyển lịch đến hạn, kiểm tra hóa đơn đích duy nhất và lịch nguồn biến mất.
4. So tổng sau giảm giá với báo cáo doanh thu theo ngày và kiểm tra JSON xuất đủ sáu nhóm.
5. Ngắt mạng khi sửa một bản ghi, kiểm tra bản nhập còn giữ, nối lại và bấm lưu. Xác nhận tên hoặc giá trị mới sau khi tải lại trang.

Local Storage là mặc định khi chạy `npm.cmd run dev` trong terminal mới với biến chọn nguồn để trống.

#### Rollback DB-05 trên Firebase DEV

Khi rollback được phê duyệt, đóng các phiên đang ghi qua chế độ Firestore DEV. Dùng backup v1 ngoài repo được ghi trong [PROGRESS](PROGRESS.md). Nếu backup đã hết hạn lưu, tạo thư mục tạm ngoài repo, sao chép `firestore.rules` vào đó và tạo `firebase.json` chỉ có `{"firestore":{"rules":"firestore.rules"}}`. Đối chiếu SHA-256 sau khi chuẩn hóa xuống dòng bằng `1383441cd0624c298a93c0b0bfb5a1613ee647f5668fb5aa0f6bb604bfdaa3ed` trước khi áp dụng.

Chạy Firebase CLI `deploy --config <firebase.json-của-bản-rollback> --project nail--dev --only firestore:rules --non-interactive`. Đọc lại release trên `(default)` để xác nhận hash Rules v1, rồi kiểm tra quyền đọc v1 và việc từ chối truy cập v2 bằng tài khoản thử. Rollback Rules giữ document và indexes đang có.

#### Nghiệm thu DB-05 trên localhost

1. Dùng Node 24 và đặt JDK 21 trên PATH. Chạy `npm.cmd run test:schema` và `npm.cmd run test:schema-v2` tuần tự để tái hiện các ca schema và Rules.
2. Mở terminal thứ nhất và chạy `npm.cmd run emulators:v2`. Ở terminal thứ hai, đặt `$env:VITE_DATA_SOURCE='firestore-emulator'`, rồi chạy `npm.cmd run dev -- --port 3001 --strictPort --bypass-lock`. Dùng hồ sơ Chrome riêng tại `http://localhost:3001/`.
3. Đăng ký email giả trên Auth Emulator. Mở đường dẫn xác minh trong terminal Emulator rồi chọn **Tôi đã xác minh**. Dữ liệu thử ban đầu trống. Thêm danh mục, dịch vụ, cài đặt, hai hồ sơ trùng tên, hóa đơn và lịch nhiều dòng. Chọn từng khách qua gợi ý có thông tin phân biệt. Sau khi đến hạn, thực hiện chuyển lịch từ thông báo. Kiểm tra tổng doanh thu và **Sao lưu dữ liệu** có đủ sáu nhóm. Thử ngắt mạng khi sửa và thử lại cùng bản nhập, rồi đăng xuất và đăng nhập UID giả khác.
4. Chạy `npm.cmd run dev` ở terminal mới, với cấu hình mặc định, để kiểm tra luồng Local Storage tại `http://localhost:3000/`. Chế độ Emulator được tải riêng và bản build mặc định loại repository v2 khỏi bundle.

### Cổng kiểm thử

- Trên Emulator, chạy Auth và Firestore với dữ liệu tổng hợp. Nghiệm thu schema/Rules, transaction và retry, quét đủ lịch sử, hồi quy UI/Auth, dữ liệu mặc định, CRUD, chuyển lịch đồng thời, đổi tên/xóa có bản ghi phát sinh, UID đổi và kiểm tra local theo byte. Ghi trường hợp chỉ Emulator đo được và trường hợp phải xác nhận trên DEV.
- Emulator giúp kiểm tra Rules và hành vi chức năng. Xác minh indexes thực tế, giới hạn, chênh lệch cạnh tranh khi ghi, giá và độ trễ trên DEV đã được duyệt. Dùng tài khoản thử riêng, không dùng hai tài khoản DEV hiện có. [Khác biệt của Firestore Emulator](https://firebase.google.com/docs/emulator-suite/connect_firestore#how_the_cloud_firestore_emulator_differs_from_production)
- Giai đoạn 3 duy trì hai kho tách biệt, local hiện hữu và cloud thử. Import vẫn tạm dừng. Export ở mỗi chế độ dùng nguồn được chọn và giữ cấu trúc tệp hiện tại. Không ghi song song hai kho. Giai đoạn 4 chịu trách nhiệm di chuyển dữ liệu, đối chiếu biên nhận và quyết định trước khi seed dữ liệu thật.

### Quyết định đã duyệt

- Cho phép tên khách trùng nhau và liên kết bằng `customerId`. Giữ snapshot hóa đơn lịch sử. Ngày nghiệp vụ theo `Asia/Ho_Chi_Minh`, timestamp hệ thống dùng UTC.
- Dùng cache RAM, chỉ đọc tập dữ liệu đã tải khi offline và ghi online. Chặn nguyên tử thao tác dây chuyền vượt giới hạn an toàn.
- Cloud export chỉ đọc dữ liệu xác nhận từ server. So mốc theo UID trước và sau khi quét, hủy lần xuất và yêu cầu retry khi nguồn thay đổi hoặc không xác nhận được.

### Chạy Emulator trên máy phát triển

Cần Node 24 trong dải `engines` và JDK 21 trên PATH. Tại checkout `develop`, chạy `npm.cmd run test:rules` trên PowerShell. Lệnh dùng Firebase CLI `15.38.1`, project `demo-nail-orangeui` và Firestore Emulator `127.0.0.1:8080`. Tải CLI và JAR khi cache trống. Rules tests mô phỏng claim Auth, dữ liệu thử được tạo và dọn trong project demo. Chạy riêng `npm.cmd test` cho regression và `npm.cmd run build` để type-check/build. [Kết nối Firestore Emulator](https://firebase.google.com/docs/emulator-suite/connect_firestore)

### Cổng cloud DEV

Người dùng xác nhận trong Console rằng `nail-thaole-dev` có project ID `nail--dev`, database `(default)` tại `asia-southeast1` (Singapore), Standard, Firestore Native, gói Spark. Tại mốc trước triển khai, realtime bật, scheduled backups tắt, chưa có collection và Rules từ chối toàn bộ. Đã duyệt dùng database này và đưa lên Rules cùng hai composite indexes. Kết quả xác minh độc lập được ghi trong [PROGRESS](PROGRESS.md).

1. Đối chiếu quyền CLI, project ID, metadata database, Rules active và indexes đang có. Lưu bản Rules active; nếu khác deny-all được báo cáo thì kiểm tra lại trước khi áp dụng. Dừng nếu nhầm project, cần nâng billing hoặc Rules tests thất bại.
2. Dùng cấu hình triển khai tạm chứa bản sao Rules và chỉ hai composite indexes. Lệnh triển khai dùng `--project nail--dev --only firestore:rules,firestore:indexes --non-interactive`. Giữ cấu hình chín miễn index trường đơn trong repo và bỏ chúng khỏi lần triển khai này. Giữ các index hiện hữu, không dùng `--force`. [Triển khai Firestore indexes](https://firebase.google.com/docs/firestore/query-data/indexing)
3. Đối chiếu Rules active với bản đã kiểm thử và chờ cả hai composite indexes đạt `READY` trước khi nghiệm thu các truy vấn lọc `customerId`, sắp `date`. Smoke test bằng Firebase Client SDK với tài khoản thử mới và dữ liệu giả. Giữ kết quả từng ca và đối chiếu document trên Console.
4. Nếu cần rollback và đã được duyệt thực hiện, dùng cấu hình tạm chỉ chứa Rules deny-all, với `--project nail--dev --only firestore:rules --non-interactive`. Xác nhận bản Rules active đã trở về deny-all và client bị từ chối. Rollback Rules giữ dữ liệu và index đã tạo. [Rules khởi điểm deny-all](https://firebase.google.com/docs/firestore/quickstart#secure_your_data)

## 4. Migration, khôi phục và sao lưu JSON

Chỉ triển khai sau khi Authentication và Firestore đã được nghiệm thu.

- Trong Cài đặt sau đăng nhập, nhập trực tiếp JSON cũ chưa có `schemaVersion` và JSON mới của app. Hỗ trợ `bills`, `bookings`, `customers`, `services`, `categories`, `settings` mà người dùng không cần chỉnh file. Preview schema, số lượng, lỗi, xung đột và tài khoản đích trước khi xác nhận. Chỉ ghi theo UID đã xác nhận. Chờ quyết định khôi phục hoặc bỏ qua trước khi seed dữ liệu mẫu.
- Giữ ID nghiệp vụ, ngày giờ, tên, ghi chú, dòng dịch vụ và giá, số lượng, giảm giá, tổng tiền, tham chiếu danh mục và nghiệp vụ khách hàng ảo từ lịch sử. Dùng `Bill.total` cho doanh thu. Giữ Local Storage và file nguồn. Chỉ đọc và nhập snapshot legacy sau lựa chọn và xác nhận của người dùng.
- Merge theo UID và ID. Thêm bản ghi mới, bỏ qua bản ghi trùng, yêu cầu xử lý ID xung đột, giữ bản cloud khi chưa có xác nhận. Ghi dữ liệu và tiến độ theo lô để thử lại an toàn. Chỉ báo hoàn tất sau khi server xác nhận và tổng kết kết quả. Dừng nếu đổi UID trong lúc nhập.
- Export đầy đủ sáu nhóm từ Firestore, vượt phạm vi phân trang hoặc lọc trên giao diện. JSON mới có `schemaVersion` và `exportedAt` ISO. Kiểm thử export rồi import vào tài khoản DEV trống khác để so khớp dữ liệu.

### Bộ dữ liệu nghiệm thu

Dùng dữ liệu giả hoặc bản sao đã ẩn thông tin cá nhân tương đương backup ngày 21/08/2026. File backup thực tế ở ngoài GitHub, `public/` và bundle.

| Chỉ tiêu | Nhập lần đầu và khi nhập lại |
| --- | ---: |
| Hóa đơn | 223 |
| Lịch hẹn | 2 |
| Hồ sơ khách hàng | 5 |
| Dịch vụ | 53 |
| Danh mục | 5 |
| Bộ cài đặt | 1 |
| Tổng tiền hóa đơn | 79.222.000 VND |

Kiểm thử mất kết nối giữa chừng và tiếp tục, nhập lặp hoặc đồng thời, xung đột ID, JSON hỏng, và xác nhận hai thiết bị cùng UID thấy dữ liệu khớp. Kiểm tra tài khoản B trên cùng trình duyệt không thấy state hoặc cache của A.

## Sau giai đoạn Migration

5. **Kiểm thử tổng thể trên DEV.** Nghiệm thu từ đăng nhập đến CRUD, đồng bộ hai thiết bị, khôi phục và xuất JSON. Kiểm tra Rules chéo UID, báo cáo doanh thu, PWA trên Chrome và Safari/iOS, cùng hành vi mất mạng và cập nhật service worker.
6. **Redesign UI/UX theo từng đợt được duyệt.** Tiếp tục sau cổng nghiệm thu UI-02 đợt 1 bên dưới.
7. **Chuẩn bị Firebase PROD sau khi được duyệt riêng.** Hoàn tất các mục Authentication đang mở trong checklist trước Production. Dùng dự án và biến môi trường riêng, xác minh Auth, Authorized Domains, Rules, indexes và phương án sao lưu, khôi phục. Kiểm tra cấu hình tương ứng trên Vercel trước khi phát hành.
8. **Phát hành Production sau nghiệm thu và phê duyệt riêng.** Chốt kế hoạch rollout và rollback, hướng dẫn người dùng sao lưu trước khi chuyển đổi, rồi kiểm tra đăng nhập, đồng bộ và nhập JSON sau phát hành. Mỗi người dùng xác nhận riêng trước khi nhập dữ liệu legacy.

## Cổng nghiệm thu UI-02 và bàn giao

- **Nền tảng sẵn sàng.** Bai Jamjuree nội bộ, palette Deep Red–Cream, token UI-01 và năm Agent Skills đã có trong repo. Xem [ảnh mẫu](review/README.md) và [nguồn skill cùng checklist máy nhà](PROGRESS.md#bàn-giao-sang-máy-nhà--10122026).
- **UI-02A và UI-02B qua kiểm tra kỹ thuật.** Banner Emulator đã chuyển thành nhãn trong header. UI-02B tinh chỉnh App Shell, Tổng quan, danh sách và form Hóa đơn. R1 đưa nền đỏ và surface kem vào shell, R2 đồng bộ Hóa đơn và Lịch hẹn, R3 dùng Clear Liquid Glass trung tính cho navbar mobile. Kết quả Playwright, regression, type-check và build nằm trong [PROGRESS](PROGRESS.md).
- **Môi trường dùng chung.** Desktop và iPhone dùng một Vite HTTPS dev server cổng 3002 với Hot Reload và proxy đến Auth/Firestore Emulator. Dựng lại IP, chứng chỉ và dữ liệu mẫu riêng tại máy công ty theo [hướng dẫn iPhone](IPHONE_PWA_TEST.md).
- **Bước tiếp theo.** Nghiệm thu thẩm mỹ R3 trong Safari và PWA Standalone trên iPhone thật, gồm safe area, bàn phím và thao tác một tay. Với DB-07, dùng bản HTTPS preview để thử offline và cập nhật PWA trên origin máy công ty. Theo dõi lỗi Firestore Listen từng thấy trên WebKit và cảnh báo bundle 500 kB. Chốt kết quả trước khi đề xuất phạm vi đợt 2 theo [kế hoạch bố cục](UI-02_LAYOUT_REDESIGN_PLAN.md).

## STAGING-01 · DEV qua HTTPS

- Chế độ build Staging dùng site Firebase Hosting `nail--dev.web.app` trên Spark và workflow GitHub chỉ cho `develop`. Quyền tester do Firebase Auth cấp theo UID đã duyệt và được thực thi ở workspace cùng Rules DEV v1/v2. Vercel cũ đã cấu hình bỏ qua `develop`. Điều kiện gói Vercel của Production được xử lý ở giai đoạn riêng.
- Nghiệm thu gồm đồng bộ cùng UID, cách ly UID, reconnect/offline, tên và icon DEV riêng, build ID, đăng nhập Firebase trong Safari/PWA Standalone và giữ các chế độ localhost hiện có. [Workflow triển khai và nghiệm thu](STAGING.md)
