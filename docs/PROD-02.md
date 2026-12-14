# PROD-02 · Firebase Production và migration một lần

**Production** dùng Firebase `nail--prod`, Firestore Native Standard `(default)` tại `asia-southeast1` và Firebase Hosting dự kiến `https://nail--prod.web.app`. Chủ sở hữu là tài khoản Gmail cá nhân đã xác minh qua Firebase CLI. Cloud Resource Manager xác nhận project không thuộc organization. Hosting hiện ở trạng thái chuẩn bị. Dữ liệu client tiếp tục bị chặn bởi Rules deny-all.

## Cấu hình theo môi trường

| Môi trường | Firebase | Build và truy cập |
| --- | --- | --- |
| Emulator | `demo-nail-orangeui` | Auth và Firestore loopback. Chế độ `iphone-emulator` dùng proxy HTTPS nội bộ hiện có. |
| DEV | `nail--dev` | `--mode staging` dùng URL DEV cố định và claim `stagingTester`. Workflow DEV vẫn chỉ deploy Hosting qua `develop`. |
| PROD | `nail--prod` | `--mode nail-prod` dùng `dist-prod`, Web App và origin đã gắn cố định. Rules ứng viên yêu cầu UID sở hữu, email đã xác minh và `productionUser: true`. |

Điền các biến `NAIL_PROD_*` từ Firebase Console → **Project settings → Your apps → Nail Spa Production Web** vào `.env.nail-prod.local` bị Git ignore. Giữ `NAIL_PROD_STORAGE_BUCKET` và `VITE_DATA_SOURCE` trống. `npm run build -- --mode nail-prod` kiểm tra cả dấu vân tay API key của Web App PROD. Build PROD sẽ từ chối chạy tại origin khác.

Tệp `firebase.firestore-prod-bootstrap.json` chỉ trỏ đến Rules deny-all. Tạo Rules v2 ứng viên bằng `node scripts/composeFirestoreV2.ts <tệp-chưa-tồn-tại-ngoài-repo> --prod-users`, rồi dùng `firestore.prod.indexes.json` cho đúng hai indexes đã thử trên DEV. Cấu hình Hosting nằm riêng ở `firebase.hosting-prod.json`. Phê duyệt áp Rules/indexes, cấp claim và deploy Hosting theo từng thao tác. Deny-all có thể dùng lại để khóa client khi rollback mà vẫn giữ dữ liệu.

## Tạo UID đích và chuyển dữ liệu

1. Xác nhận ở Firebase Console rằng project vẫn là Spark. Trong **Authentication → Sign-in method**, kiểm tra Email/Password và Google. Trong **Settings → Authorized domains**, đối chiếu `nail--prod.web.app` và callback mặc định trên `nail--prod.firebaseapp.com`.
2. Khi được duyệt mở trang đăng nhập trên origin PROD, tài khoản của vợ người dùng đăng nhập Google một lần. Trong **Authentication → Users**, đối chiếu email, provider Google và UID. Tài khoản vẫn chưa có claim truy cập workspace.
3. Người dùng xuất JSON từ app cũ, giữ file ngoài repo và xác nhận email cùng UID đích. Operator dùng Firebase Admin SDK qua Application Default Credentials đã được duyệt cho project PROD. Chạy dry-run trước và giữ Rules deny-all trong toàn bộ lượt nhập.

```powershell
node scripts/migrateLegacy.ts --project nail--prod --email '<email>' --uid '<uid>' --file '<đường-dẫn-ngoài-repo>'
```

4. Đối chiếu sáu số lượng, tổng doanh thu, khoảng ngày hóa đơn và `approvalDigest` do dry-run trả về. Chỉ chạy lệnh ghi sau khi người dùng xác nhận cùng file, project và UID.

```powershell
node scripts/migrateLegacy.ts --project nail--prod --email '<email>' --uid '<uid>' --file '<đường-dẫn-ngoài-repo>' --apply --approved-sha256 '<approvalDigest>'
```

Mỗi lô ghi bản ghi mới và checkpoint trong cùng transaction. Chạy lại dry-run với cùng file sau lỗi để biết số document đã ghi. Script dừng nếu phát hiện dữ liệu ngoài kế hoạch, checkpoint không khớp, khoản tiền không hợp lệ hoặc ngày không thể xác định. Lịch hẹn cũ thiếu `createdAt` chỉ được khôi phục từ timestamp có trong ID legacy khi xác định được. Timestamp được chuẩn hóa UTC theo cùng thời điểm. Trường `createdAt` của hóa đơn legacy sinh từ lịch, nếu có, được giữ ở lịch sử chỉ quản trị vì header hóa đơn v2 chỉ có ngày giao dịch. Chức năng xuất JSON giữ định dạng hiện tại. Đối chiếu liên kết UID và `customerId` trực tiếp từ Firestore.

5. Sau đối chiếu migration và phê duyệt riêng, áp Rules/indexes đã nghiệm thu, chờ indexes `READY`, cấp `productionUser: true` cho đúng UID và phát hành Hosting. Nghiệm thu Email/Password, Google, xác minh email, đổi UID, hai thiết bị và phiên iPhone PWA trên origin mới. Giữ JSON và app cũ để đối chiếu khi rollback.
