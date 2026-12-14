# Nghiệm thu PWA DB-07 trên Windows và iPhone

Dùng Windows với Node 24, JDK 21 trên PATH và PowerShell tại thư mục repo. Kết nối Windows và iPhone vào cùng mạng Wi-Fi nội bộ tin cậy. Dùng tài khoản và dữ liệu giả. HTTPS chỉ công bố trên địa chỉ Wi-Fi của Windows, còn cổng Auth 9099 và Firestore 8080 vẫn ở loopback. Không thiết lập chuyển tiếp cổng trên router.

## Chế độ phát triển chung cho desktop và iPhone

Để dùng Hot Reload, chạy một Vite dev server tại `https://<IP-Windows>:3002/` và mở đúng địa chỉ này trên cả hai thiết bị. Chuẩn bị IP và chứng chỉ theo mục 1. Mỗi máy dùng IP và chứng chỉ riêng. Giữ các tệp khóa ngoài repo và dùng lại CA đã cài trên thiết bị khi cấp lại chứng chỉ cho IP mới.

1. Khởi chạy Auth và Firestore Emulator bằng `npm.cmd run emulators:v2` nếu chưa chạy. Dùng tài khoản giả đã xác minh của Emulator trên máy đang phục vụ.
2. Trong cửa sổ đã đặt `NAIL_IPHONE_HOST`, `NAIL_IPHONE_TLS_CERT` và `NAIL_IPHONE_TLS_KEY`, chạy `npm.cmd run dev -- --mode iphone-emulator`. Cổng dev của chế độ này là 3002. Vite chuyển tiếp Auth và Firestore qua cùng origin và dùng WebSocket bảo mật cho Hot Reload.
3. Nếu Windows Firewall chặn thiết bị, tạo quy tắc TCP 3002 cho đúng IP LAN và giao diện Wi-Fi. Giới hạn địa chỉ từ xa vào IP của iPhone hoặc subnet Wi-Fi tin cậy và chọn profile đang hoạt động. Có thể dùng mẫu quy tắc ở mục 2 với tên và cổng dành riêng cho chế độ dev.
4. Trên desktop và iPhone, tin cậy CA thử nghiệm nếu chưa cài, rồi mở cùng URL LAN HTTPS. Dừng Vite cũ nếu đang chiếm cổng hoặc đang phục vụ một origin khác cho cùng buổi thử.

Chế độ dev có Hot Reload và giữ cơ chế hiện tại của Vite là không đăng ký service worker. Khi cần kiểm tra cài đặt Standalone, offline hoặc cập nhật PWA, dừng dev rồi dùng bản build/preview ở mục 2. Hai chế độ dùng chung Auth và Firestore Emulator đang chạy trên máy.

## 1. Xác định IP và tạo chứng chỉ

Chạy hai lệnh dưới đây để tìm giao diện Wi-Fi, IPv4 và profile mạng trên Windows. Ở iPhone, mở **Cài đặt → Wi-Fi**, chạm nút thông tin cạnh mạng đang dùng và ghi lại địa chỉ IP của iPhone. Dùng mạng Windows có profile **Private** cho quy tắc tường lửa ở bước sau.

```powershell
Get-NetConnectionProfile
Get-NetIPAddress -AddressFamily IPv4 | Format-Table InterfaceAlias, IPAddress
```

Cài `mkcert` từ [trang phát hành của dự án](https://github.com/FiloSottile/mkcert/releases) và đặt vào PATH. Trong PowerShell ở thư mục repo, thay `192.168.1.25` bằng IPv4 của **Windows**. Các lệnh tạo CA và chứng chỉ riêng trong thư mục tạm. Chúng không cài CA vào kho tin cậy của Windows. [Tài liệu mkcert](https://github.com/FiloSottile/mkcert)

```powershell
$env:NAIL_IPHONE_HOST = '192.168.1.25'
$nailIPhoneLab = Join-Path $env:TEMP ("nail-iphone-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $nailIPhoneLab | Out-Null
$env:CAROOT = $nailIPhoneLab
$env:NAIL_IPHONE_TLS_CERT = Join-Path $nailIPhoneLab 'site.pem'
$env:NAIL_IPHONE_TLS_KEY = Join-Path $nailIPhoneLab 'site-key.pem'

mkcert -cert-file $env:NAIL_IPHONE_TLS_CERT -key-file $env:NAIL_IPHONE_TLS_KEY $env:NAIL_IPHONE_HOST
certutil.exe -decode (Join-Path $nailIPhoneLab 'rootCA.pem') (Join-Path $nailIPhoneLab 'Nail-DB07-Root.cer')
```

Chuyển riêng tệp **Nail-DB07-Root.cer** sang iPhone qua kênh cá nhân tin cậy. Giữ khóa riêng `rootCA-key.pem` và `site-key.pem` trên Windows, ngoài repo. Trên iPhone, mở tệp và cài hồ sơ trong **Cài đặt → Cấu hình đã tải về**. Sau đó vào **Cài đặt → Cài đặt chung → Giới thiệu → Cài đặt tin cậy chứng nhận** và bật tin cậy cho đúng CA thử nghiệm vừa cài. [Hướng dẫn tin cậy chứng chỉ của Apple](https://support.apple.com/en-us/102390)

## 2. Chạy Emulator và HTTPS

Trong **PowerShell quản trị**, thay hai địa chỉ bằng IP của Windows và iPhone đã ghi rồi mở đúng cổng HTTPS cho iPhone trên mạng Private.

```powershell
New-NetFirewallRule -Name 'NailDB07-iPhone-3443' -DisplayName 'Nail DB-07 iPhone test' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 3443 -LocalAddress '192.168.1.25' -RemoteAddress '192.168.1.26' -Profile Private
```

Trong cửa sổ PowerShell thường ở bước 1, cài dependency từ lockfile và kiểm tra môi trường.

```powershell
node --version
java -version
npm.cmd ci --strict-allow-scripts
```

Mở cửa sổ PowerShell thứ hai ở cùng thư mục repo và giữ Emulator chạy.

```powershell
npm.cmd run emulators:v2
```

Quay lại cửa sổ có biến chứng chỉ, build và chạy HTTPS. Bản này nằm trong `dist-iphone/` và chỉ chạy tại origin IP đã đặt. Vite proxy HTTPS đến hai Emulator trên loopback. Build mặc định `npm.cmd run build` vẫn xuất `dist/` với Local Storage.

```powershell
npm.cmd run build -- --mode iphone-emulator
if ($LASTEXITCODE -eq 0) { npm.cmd run preview -- --mode iphone-emulator }
```

## 3. Mở và cài PWA trên iPhone

1. Mở Safari tới **`https://192.168.1.25:3443/`**, thay IP bằng IP Windows thực tế. Nếu Safari báo lỗi chứng chỉ, kiểm tra IP trong chứng chỉ, hồ sơ CA và quyền tin cậy theo bước 1.
2. Tạo tài khoản Email/Mật khẩu giả trong app. Mở URL xác minh do Auth Emulator in ra trên **Windows**, rồi trên iPhone bấm **Tôi đã xác minh**. Nếu mới cấp quyền tin cậy cho CA hoặc vừa đổi IP, mở lại Safari bằng đúng URL.
3. Trên Safari, chọn **Chia sẻ → Thêm vào MH chính**, bật **Mở dưới dạng ứng dụng web** nếu có tùy chọn, rồi chọn **Thêm**. Mở app từ biểu tượng và để tải online một lần để service worker lưu app shell. [Hướng dẫn cài ứng dụng web của Apple](https://support.apple.com/en-gb/guide/iphone/iphea86e5236/27/ios/27)

## 4. Checklist nghiệm thu trên thiết bị thật

- [ ] Ghi phiên bản iOS và kiểm tra riêng Safari tab, PWA đã cài. Xem icon, tiếng Việt, theme, màn hình hẹp, danh mục, hóa đơn, in và ảnh PNG với dữ liệu giả.
- [ ] Tải dữ liệu rồi bật chế độ máy bay và kiểm tra Wi-Fi đã tắt. Trong phiên còn sống, chỉ xem dữ liệu đã tải. Nhập một bản nháp, thử lưu và xác nhận còn giữ nội dung cùng trạng thái chưa lưu.
- [ ] Chuyển app vào nền, quay lại, nối mạng và lưu lại đúng một lần. Thử chuyển lịch thành hóa đơn, phiên hết hạn, đăng xuất và đổi UID. Đối chiếu số hóa đơn và tổng doanh thu trên tab hoặc thiết bị cùng UID, rồi kiểm tra dữ liệu của hai tài khoản vẫn tách biệt. Kiểm tra cảnh báo khi chủ động rời phiên còn nháp.
- [ ] Sau khi app shell đã được cache, buộc đóng PWA và mở lại khi vẫn offline. Kiểm tra màn hình đăng nhập hoặc trạng thái cần kết nối vẫn có font và bố cục đúng. Bản nháp và dữ liệu cloud chỉ trong RAM của tiến trình trước nên có thể mất.
- [ ] Mở **Cài đặt** và ghi mã **Phiên bản**. Khi có bản build mới ở cùng HTTPS origin, thử mở app, quay lại từ nền và ngắt rồi nối mạng. Khi mọi cửa sổ đã lưu xong, ứng dụng tự tải lại một lần, báo **Đã cập nhật phiên bản mới**, và hiện mã build mới. Mở lại offline để kiểm tra app shell mới.
- [ ] Mở thêm một tab hoặc cửa sổ với bản nháp hóa đơn/lịch hẹn, hoặc để một lượt ghi đang xử lý. Trong lúc có bản mới, kiểm tra các cửa sổ vẫn giữ phiên bản đang chạy và giữ nội dung. Sau khi hoàn tất nghiệp vụ, kiểm tra chúng tự chuyển sang cùng build.

**Chuyển từ bản cũ sang cơ chế tự động lần đầu.** Các trang mở trước đợt này chưa có khả năng báo worker biết bản nháp và lượt ghi đang chạy. Sau khi đã lưu hoặc đối chiếu xong, đóng các tab Safari dùng origin thử và PWA một lần, rồi mở lại online. Khi **Cài đặt** hiện mã **Phiên bản**, các bản phát hành sau tự cập nhật khi an toàn. Giữ nguyên PWA và dữ liệu trình duyệt.
- [ ] Ghi lại kết quả đạt/lỗi, thời điểm, trạng thái mạng, cách đóng/mở app và số liệu đối chiếu với Emulator. Giữ kết quả Safari/iPhone riêng khỏi WebKit mô phỏng.

### Chẩn đoán khi Safari và icon Home Screen cho kết quả khác nhau

Safari và Home Screen web app có vùng dữ liệu riêng sau khi cài. Hãy ghi phiên bản iOS, mã **Cài đặt → Phiên bản** nếu có, và kết quả ở **Biểu đồ doanh thu → Chi tiết → Âm lịch**, riêng cho Safari và cho icon. [WebKit về vùng dữ liệu ứng dụng Home Screen](https://webkit.org/blog/14787/webkit-features-in-safari-17-2/)

Nếu icon vẫn mở bản cũ, bật **Cài đặt → Ứng dụng → Safari → Nâng cao → Web Inspector** trên iPhone. Kết nối với Mac, mở Nail App ở foreground, rồi trong Safari trên Mac chọn **Develop → [iPhone] → Home Screen Web Apps → Nail App**. Đoạn Console sau chỉ đọc URL, bundle, trạng thái worker và tên cache. [Apple về kiểm tra Home Screen web app](https://developer.apple.com/documentation/safari-developer-tools/inspecting-ios)

```js
(async () => {
  const sw = navigator.serviceWorker;
  const r = await sw?.getRegistration();
  const describe = async worker => {
    if (!worker) return null;
    const build = await new Promise(resolve => {
      const channel = new MessageChannel();
      const finish = value => {
        clearTimeout(timer);
        channel.port1.close();
        resolve(value);
      };
      const timer = setTimeout(() => finish('không phản hồi'), 2000);
      channel.port1.onmessage = event => finish(event.data);
      try { worker.postMessage({ type: 'NAIL_PWA_VERSION' }, [channel.port2]); }
      catch { finish('không gửi được'); }
    });
    return { url: worker.scriptURL, state: worker.state, build };
  };
  const [controller, active, waiting, installing] = await Promise.all(
    [sw?.controller, r?.active, r?.waiting, r?.installing].map(describe)
  );
  console.log(JSON.stringify({
    url: location.origin + location.pathname,
    standalone: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
    bundle: document.querySelector('script[type="module"]')?.getAttribute('src'),
    scope: r?.scope, controller, active, waiting, installing,
    cacheNames: await caches.keys(),
  }, null, 2));
})();
```

Đối chiếu URL và scope trước. Nếu worker mới đang `waiting`, ghi lại mã của nó cùng bundle đang chạy. Nếu chưa có worker mới, chạy `await (await navigator.serviceWorker.getRegistration())?.update()` trong chính Console của Standalone để yêu cầu kiểm tra, rồi đọc trạng thái lại. Ghi thêm lỗi tải worker hoặc precache nếu có. Tránh bỏ đăng ký, xóa cache hoặc ép kích hoạt khi chẩn đoán.

Sau khi icon hiện mã build mới, nghiệm thu Auto Update với hai build trên cùng icon. Giữ một bản nháp khi server phát hành B và xác nhận app vẫn chạy A. Lưu hoặc hủy nháp, đưa app vào foreground và kiểm tra mã B, công tắc âm lịch và phiên đăng nhập.

### Nghiệm thu trên Windows và iPhone khi không có Mac

1. Giữ cùng Wi-Fi và dùng Safari mở URL HTTPS để kiểm tra máy chủ đang tới được. Sau đó đóng tab Safari này để lượt thử từ icon dễ phân biệt trong log.
2. Lưu nháp và chờ mọi lượt ghi hoặc đối chiếu hoàn tất. Mở Nail App từ icon, để ở foreground online khoảng 30 giây, rồi ghi giờ thử và ảnh màn hình **Cài đặt**. Nếu bản cũ vẫn xuất hiện, có thể khởi động lại iPhone một lần sau khi đã lưu xong để kết thúc cả các cửa sổ legacy bị treo nền. Sau khi kết nối Wi-Fi trở lại, mở thẳng icon Nail App. Các thao tác này giữ storage của ứng dụng. Nếu trước đó dùng phiên chỉ theo tab, iOS có thể yêu cầu đăng nhập lại sau khi khởi động lại thiết bị.
3. Trên Windows kiểm tra log từ `GET /__nail_pwa_lab.json` của HTTPS Preview. Gửi giờ mở icon cho người phụ trách môi trường để đối chiếu. Log nằm trong RAM của Preview, tối đa 200 dòng. Nó chỉ lưu thời gian, nhóm thiết bị, đường dẫn asset và trạng thái HTTP, hoặc sự kiện worker kèm mã build. Phiên bản mới tự báo khi controller đã nhận quyền. Các request worker và asset vẫn được ghi khi trang đang chạy bundle legacy.

| Tín hiệu log | Cách đọc |
| --- | --- |
| Chưa thấy request iOS tới `/sw.js` trong khung giờ thử | Máy chủ chưa thấy Standalone yêu cầu kiểm tra worker. Kiểm tra Wi-Fi, origin của icon và thời gian thử. |
| Có `install-start`, có thể có `installed`, chưa có `activate-start` | Worker mới đã bắt đầu cài. Đối chiếu mã HTTP của asset precache. Nếu đã `installed`, có thể còn client giữ bản cũ. Sự kiện trạng thái cài do trình duyệt gửi theo khả năng. |
| Có `blocked-unresponsive` hoặc `blocked-busy` | Phép phối hợp chưa nhận được phản hồi từ một cửa sổ hoặc một cửa sổ còn nghiệp vụ. Worker giữ điều kiện chờ. |
| Có `activate-start`, sau đó `controller-seen` cùng build | Worker đã bắt đầu kích hoạt và bundle mới đã nhận diện controller. Xác nhận lại mã trong **Cài đặt** rồi thử cập nhật sang build tiếp theo khi mở lại hoặc trở về foreground. |

Không dùng log Safari thay cho log của lần mở icon. Không ép `skipWaiting` với cửa sổ legacy còn mở vì nó chưa có cơ chế xác nhận an toàn nghiệp vụ.

## 5. Dừng và gỡ chứng chỉ

1. Nhấn `Ctrl+C` trong hai cửa sổ chạy HTTPS và Emulator. Trên iPhone, gỡ PWA khỏi màn hình chính. Trong **Cài đặt → Cài đặt chung → VPN & Quản lý thiết bị**, gỡ hồ sơ CA của đợt thử.
2. Trong PowerShell quản trị, xóa quy tắc tường lửa vừa tạo.

   ```powershell
   Remove-NetFirewallRule -Name 'NailDB07-iPhone-3443'
   ```

3. Trong cửa sổ đã tạo chứng chỉ, xóa đúng thư mục tạm của đợt thử và bỏ các biến môi trường của cửa sổ đó. Windows không cần gỡ CA nếu chỉ thực hiện đúng quy trình trên.

   ```powershell
   $resolvedLab = (Resolve-Path -LiteralPath $nailIPhoneLab).Path
   $resolvedTemp = (Resolve-Path -LiteralPath $env:TEMP).Path
   if ((Split-Path $resolvedLab -Parent) -eq $resolvedTemp -and (Split-Path $resolvedLab -Leaf) -like 'nail-iphone-*') {
       Remove-Item -LiteralPath $resolvedLab -Recurse -Force
   }
   Remove-Item Env:CAROOT, Env:NAIL_IPHONE_HOST, Env:NAIL_IPHONE_TLS_CERT, Env:NAIL_IPHONE_TLS_KEY
   ```
