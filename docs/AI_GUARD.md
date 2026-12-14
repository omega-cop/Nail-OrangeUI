# AI-GUARD: Phân vùng Source Code & Kiểm soát Phạm vi AI Agent

Tài liệu này quy định phân vùng `GREEN / YELLOW / RED` cho `Nail-OrangeUI` và cơ chế kiểm soát phạm vi chỉnh sửa bằng `scripts/ai-guard.mjs` nhằm sử dụng an toàn nhiều AI Agent (đặc biệt các model yếu/miễn phí như Kilo Code Free).

## 1. Nguyên tắc bảo mật cốt lõi

1. **Mặc định từ chối (Default Deny)**: Mọi file không nằm trong danh sách phân loại `GREEN` hoặc `YELLOW` hoặc `RED` đều bị xếp vào `UNCLASSIFIED` và **từ chối** khi chạy guard.
2. **Task Allowlist chính xác theo file**: Mỗi task của AI Agent chỉ được phép chạm đúng danh sách file trong allowlist (`--allow` hoặc task manifest ngoài workspace) và không vượt quá giới hạn `--max-files`. Không hỗ trợ wildcard/glob trong allowlist.
3. **Vùng `RED` luôn bị khóa với guard**:
   - Không tồn tại `--allow-red`. Nếu truyền `--allow-red` hoặc biến môi trường bypass (`ALLOW_RED`, `AI_GUARD_ALLOW_RED`, `AI_GUARD_BYPASS`), guard sẽ **FAIL ngay lập tức**.
   - Ngay cả khi file `RED` được đưa vào `--allow`, guard vẫn **FAIL**. Mọi thay đổi vùng `RED` chỉ do con người hoặc luồng review chuẩn thực hiện và nghiệm thu trực tiếp.
4. **Git Worktree và Git Hooks không phải security sandbox**:
   - Một agent có quyền ghi trong workspace có thể tự sửa `scripts/ai-guard.mjs`, `package.json`, `.git/hooks/*`, hoặc `.git/config`.
   - Do đó, khi kiểm duyệt đầu ra của model yếu (như Kilo Code Free), **bắt buộc chạy bản sao tin cậy của `ai-guard.mjs` từ môi trường bên ngoài workspace của agent**, truyền `--repo <path-to-agent-workspace>` và `--baseline <base-commit>`.
   - Guard vô hiệu hóa external diff/textconv và fsmonitor của git khi kiểm tra `--repo` không tin cậy, đồng thời không nạp code/config từ bên trong `--repo`.
5. **Chống rò rỉ secret và backup**:
   - Quét cả tên file nhạy cảm/backup lẫn nội dung secret trong working tree, staging index và các commit từ `--baseline` tới `HEAD`.
   - **Không bao giờ in giá trị secret ra log** — chỉ in tên quy tắc và đường dẫn file.

---

## 2. Bảng phân vùng Source Code

### 2.1. `GREEN` — Giao diện thuần, CSS, typography, icon, tài nguyên tĩnh an toàn

Được phép giao cho agent làm UI thuần (ví dụ Kilo Code Free) khi có allowlist chính xác theo file:

| Đường dẫn / Quy tắc | Mô tả |
| --- | --- |
| `index.css` | CSS entry chính của ứng dụng |
| `styles/*.css` (và `styles/**/*.css`) | Theme, Liquid Glass, font Bai Jamjuree CSS |
| `components/icons.tsx` | Icon components thuần |
| `public/pwa-192x192.png`, `public/pwa-512x512.png`, `public/pwa-maskable-512x512.png` | Tài nguyên icon PWA tĩnh |
| `public/**/*.{png,jpg,jpeg,webp,ico,woff,woff2,ttf,otf}` | Tài nguyên hình ảnh/font tĩnh thuần trong `public/` (không gồm `.html`, `.js`, `.json`, `.svg` hoặc service worker) |

### 2.2. `YELLOW` — Component nghiệp vụ, hooks UI, date utilities & logic tính toán

Chỉ được phép sửa khi task được phê duyệt rõ ràng vùng `YELLOW` (`--zones green,yellow`) và nằm trong allowlist chính xác theo file:

| Nhóm | Đường dẫn |
| --- | --- |
| Component nghiệp vụ | `components/BillEditor.tsx`, `components/BillList.tsx`, `components/BillViewModal.tsx`, `components/CustomerHistoryModal.tsx`, `components/CustomerList.tsx`, `components/Dashboard.tsx`, `components/RevenueCalendar.tsx`, `components/ServiceManager.tsx` |
| Hooks cục bộ / UI | `hooks/useBills.ts`, `hooks/useBookings.ts`, `hooks/useCustomers.ts`, `hooks/usePagedSales.ts`, `hooks/useServices.ts`, `hooks/useSessionDraft.ts`, `hooks/useShopSettings.ts` |
| Date utilities & tính toán | `utils/dateUtils.ts`, `utils/vietnameseLunarDate.ts`, `lib/data/businessDates.ts`, `lib/data/customerAcquisition.ts`, `lib/data/revenue.ts`, `lib/data/salesRanges.ts` |
| Kiểu dữ liệu dùng chung | `types.ts` |

### 2.3. `RED` — Bảo mật, Auth, Firestore, PWA, Config, Tests, CI/CD, Guard & Docs

Luôn bị guard từ chối đối với task AI Agent tự động (kể cả khi đưa vào allowlist):

| Nhóm | Đường dẫn / Quy tắc |
| --- | --- |
| Auth, Firebase & Firestore | `App.tsx`, `index.tsx`, `components/AuthGate.tsx`, `components/CloudApp.tsx`, `hooks/useCloudWorkspace.ts`, `hooks/useRealtimeWorkspace.ts`, `lib/auth.ts`, `lib/firebase.ts`, `lib/firebaseConfig.ts`, `lib/firestore.ts`, `lib/accountStorage.ts`, `lib/passwordLink.ts`, `lib/data/firestoreCodec.ts`, `lib/data/firestoreRepository.ts`, `lib/data/firestoreRepositoryV2.ts`, `lib/data/observedVersion.ts`, `lib/data/repository.ts`, `lib/data/sharedReads.ts` |
| PWA & Entry HTML | `index.html`, `metadata.json`, `lib/pwa-update-worker.js`, `lib/pwaUpdate.ts`, `assets/staging/**` |
| Environment & Secret | `.env`, `.env.*` (kể cả `.env.example` với AI Agent) |
| Build, Vite & Dependency | `package.json`, `package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`, `vite.config.ts`, `vite-env.d.ts`, `tsconfig.json`, `tsconfig.node.json`, `tailwind.config.js`, `postcss.config.js`, `.node-version`, `.gitignore` |
| Firebase Config & Rules | `firebase.json`, `firebase.hosting-dev.json`, `firebase.emulator-v2.json`, `firestore.rules`, `firestore.v2.rules`, `firestore.indexes.json` |
| Toàn bộ Tests | `tests/**` |
| Scripts & AI-GUARD | `scripts/**` (bao gồm `scripts/ai-guard.mjs`) |
| CI/CD & Agent Rules | `.github/**`, `.agents/**`, `AGENTS.md`, `README.md`, `docs/**`, `.kilocode/**`, `.cursor/**`, `.claude/**` |

### 2.4. `UNCLASSIFIED` — Chưa phân loại

Mọi đường dẫn khác không khớp các quy tắc trên đều là `UNCLASSIFIED` và **mặc định bị từ chối**.

---

## 3. Cách sử dụng `scripts/ai-guard.mjs`

### 3.1. Chạy cục bộ qua npm

```bash
npm run guard -- --baseline HEAD --max-files 1 --allow styles/theme.css
```

Cho phép vùng `YELLOW` có kiểm soát (chỉ khi task đã duyệt):

```bash
npm run guard -- --baseline HEAD --zones green,yellow --max-files 2 --allow components/Dashboard.tsx,styles/theme.css
```

### 3.2. Chạy từ môi trường kiểm duyệt tin cậy bên ngoài workspace của model yếu

1. Lưu bản sao `ai-guard.mjs` và file task JSON (ví dụ `task.json`) ở thư mục tin cậy **bên ngoài** workspace của model yếu (không để agent chạm tới).
2. Chạy trực tiếp bằng Node thuần:

```bash
node /trusted/guard/ai-guard.mjs --repo /path/to/agent-workspace --task /trusted/tasks/ui-task.json
```

Hoặc truyền tham số trực tiếp:

```bash
node /trusted/guard/ai-guard.mjs \
  --repo /path/to/agent-workspace \
  --baseline origin/develop \
  --zones green \
  --max-files 2 \
  --allow index.css,styles/theme.css
```

### 3.3. Định dạng file `--task` (phải nằm ngoài `--repo`)

```json
{
  "taskId": "UI-POLISH-01",
  "baseline": "HEAD",
  "maxFiles": 2,
  "allowedZones": ["GREEN"],
  "allow": ["index.css", "styles/theme.css"]
}
```

### 3.4. Giới hạn bảo mật còn tồn tại

- `ai-guard.mjs` kiểm tra **hậu kiểm (post-execution audit)** dựa trên Git và filesystem; nó không ngăn cản model yếu ghi đè file trong lúc đang chạy nếu model chạy chung thư mục mà không có cô lập OS/container.
- Để đạt bảo mật thực sự cho model yếu: phải chạy model trong workspace riêng và chạy bản `ai-guard.mjs` tin cậy từ bên ngoài workspace đó trước khi review/merge diff.
- Trên Windows (hệ thống file không phân biệt hoa/thường), guard kiểm tra va chạm chữ hoa/thường với index/`HEAD` và tên file thật trên NTFS (`realpathSync.native`), nhưng vẫn cần lưu ý khi kiểm thử cross-platform trên Linux.
- Guard chỉ kiểm tra file tracked, staged, committed (`baseline..HEAD`) và untracked chưa bị `.gitignore` bỏ qua; không tuyên bố bảo vệ tuyệt đối đối với file bị ignore (`.env.local`) hoặc credentials nằm sẵn trong môi trường thực thi.
- Bộ nhận diện secret dựa trên pattern tĩnh nên vẫn có thể bỏ sót secret biến dạng cao hoặc file nhị phân lớn; không thay thế được nguyên tắc không lưu secret/dữ liệu thật trong môi trường agent.

---

## 4. Automated Quality Gate (`scripts/quality-gate.mjs`)

Quality Gate sử dụng Node thuần và tận dụng các npm scripts hiện có (`typecheck`, `test`, `build`).

> **Lưu ý quan trọng**: Quality Gate chạy trong workspace của model yếu chỉ phục vụ **phản hồi nhanh**. Quyết định tích hợp/merge code bắt buộc phải được kiểm tra lại bằng bản `ai-guard.mjs`, `quality-gate.mjs`, `task.json`, `baseline` và test trong môi trường thực thi đáng tin cậy nằm ngoài quyền sửa của model yếu.

### 4.1. Các chế độ Gate

1. **Fast Gate (`npm run gate:fast`)**:
   - `ai-guard`: Kiểm tra phạm vi theo `baseline` và `task` allowlist (fail-fast).
   - `git-diff-check`: Chạy `git diff --check` (staged, unstaged, committed so với `baseline`) và kiểm tra conflict markers.
   - `typecheck`: Chạy `npm run typecheck`.
   - `unit-tests`: Chạy `npm test`.
   - `build`: Ghi nhận `SKIPPED`.
2. **Full Gate (`npm run gate:full`)**:
   - Chạy toàn bộ **Fast Gate** (fail-fast).
   - `build`: Chạy `npm run build`.
   - Báo cáo chi tiết `PASS` / `FAIL` / `SKIPPED`, thời gian từng bước và mã thoát.
3. **Conditional Gate (`npm run gate:conditional`)**:
   - Đánh giá các nhóm kiểm tra có điều kiện dựa trên danh sách file thay đổi:
     - `rules` (`npm run test:rules`): chỉ kích hoạt khi sửa `firestore.rules`, `firestore.v2.rules`, `firestore.indexes.json`, `scripts/setStagingTester.mjs`, `tests/rules/**`.
     - `repository` (`npm run test:repository`): chỉ kích hoạt khi sửa `lib/data/firestore*`, `lib/data/repository.ts`, `lib/data/sharedReads.ts`, `lib/data/observedVersion.ts`, `lib/firestore.ts`, `lib/auth.ts`, `lib/accountStorage.ts`, `hooks/useCloudWorkspace.ts`, `hooks/useRealtimeWorkspace.ts`, `tests/repository/**`.
     - `schema` (`npm run test:schema`, `test:schema-v2`): chỉ kích hoạt khi sửa `firestore.v2.rules`, `scripts/composeFirestoreV2.ts`, `lib/data/firestoreCodec.ts`, `lib/data/firestoreRepositoryV2.ts`, `lib/data/observedVersion.ts`, `tests/schema/**`.
     - `pwa-regression` (`tests/pwaUpdate.test.ts`): chỉ kích hoạt khi sửa `lib/pwaUpdate.ts`, `lib/pwa-update-worker.js`, `vite.config.ts`, `index.html`, `metadata.json`, `public/pwa-*.png`, `assets/staging/**`, `tests/pwaUpdate.test.ts`.
   - **Không tự động chạy Emulator cho task thuần UI** (`GREEN` / UI-only) và **không bao giờ truy cập Firebase cloud**. Các suite Emulator không chạy sẽ luôn báo `SKIPPED` (không bao giờ báo `PASS`).
4. **Fail-fast**: Bất kỳ bước bắt buộc nào `FAIL` sẽ chặn ngay toàn bộ các bước sau (các bước sau ghi trạng thái `SKIPPED (Blocked by previous failure)`), và Gate trả mã thoát khác `0`.

---

## 5. Local Git Hooks (`scripts/hooks/` & `scripts/install-hooks.mjs`)

> **Cảnh báo bảo mật**: Git Hooks có thể bị bỏ qua bất kỳ lúc nào bằng `--no-verify` hoặc bằng cách sửa `.git/config` / `.git/hooks/` nếu agent có quyền ghi. **Git Hooks KHÔNG PHẢI security boundary** — chỉ là lớp phản hồi sớm cho nhà phát triển và model yếu.

### 5.1. Tách trách nhiệm giữa `pre-commit` và `pre-push` (tránh lặp bước)

- **`pre-commit`**: chạy `ai-guard` -> `git diff --check` cho **cả phần staged và unstaged** (cộng quét conflict marker trong file thay đổi) -> `typecheck` (`npm run typecheck`). Thay đổi chưa staged có lỗi whitespace/conflict marker cũng chặn commit. Bỏ qua `unit-tests` và `build` để commit nhanh và không chạy lặp.
- **`pre-push`**: đọc **toàn bộ** ref từ stdin, rồi chạy `ai-guard` cho từng baseline khác nhau và `unit-tests` (`npm test`) **một lần**, kèm đánh giá `conditional-plan` (không tự chạy Emulator). Bỏ qua `typecheck`, `git-diff-check`, `build` đã kiểm ở bước trước. Mọi quy tắc đều fail closed:
  - Từ chối xóa ref (`(delete)`, SHA cục bộ toàn số 0). Xóa nhánh chỉ thực hiện từ môi trường tin cậy.
  - Commit được push phải là `HEAD` đang checkout, vì guard kiểm tra `HEAD` và working tree. Push ref khác `HEAD` bị từ chối.
  - Baseline lấy từ `baseline` trong `hook-config.json` (tin cậy, ngoài repo). Nếu không có, dùng SHA hiện có của ref trên remote. **Ref mới trên remote mà không có baseline tin cậy sẽ bị từ chối**, không bao giờ mặc định `HEAD`.
  - Baseline phải là commit có sẵn cục bộ và là tổ tiên của commit được push. Push không fast-forward hoặc baseline chưa fetch đều bị từ chối.
  - Stdin rỗng hoặc sai định dạng bị từ chối.
- Cả hai hook dùng `#!/bin/sh` + `scripts/hooks/hook-runner.mjs` (Node thuần), tương thích **Windows (Git Bash)** và **Linux**.

### 5.2. Cài đặt hooks từ thư mục tin cậy bên ngoài workspace của model yếu

Không tự kích hoạt hooks trên repository chính. Khi cần cài cho workspace riêng của model yếu:

```bash
node /trusted/scripts/install-hooks.mjs \
  --repo /path/to/agent-workspace \
  --trusted-dir /trusted/scripts \
  --hooks-dir /trusted/hooks-for-agent \
  --task /trusted/tasks/ui-task.json \
  --baseline <trusted-commit-sha>
```

Lệnh này đặt wrapper và `hook-config.json` trong `--hooks-dir` và trỏ `core.hooksPath` cục bộ của `--repo` tới thư mục tin cậy đó. Installer **fail closed** nếu không xác minh được `--hooks-dir` nằm ngoài repository:

- Lấy canonical path bằng `realpathSync.native` trên tổ tiên gần nhất đang tồn tại, nên symlink và junction đều được phân giải. Trên Windows, so sánh không phân biệt hoa/thường. Từ chối đường dẫn device/namespace (`\\?\`, `\\.\`).
- Từ chối khi `--hooks-dir` trùng, nằm trong hoặc chứa worktree, `--git-dir` hoặc `--git-common-dir` (kể cả git worktree). Kiểm tra lại sau khi tạo thư mục.
- Không hỗ trợ `--dot-git` vì `.git/hooks` nằm trong repository.
- `--trusted-dir` cũng phải tồn tại và nằm ngoài worktree, git dir và common git dir, dùng cùng kiểm tra canonical path.
- Nằm ngoài repo **không** đồng nghĩa an toàn tuyệt đối: thư mục hook và trusted scripts vẫn phải được bảo vệ bằng quyền truy cập OS (agent không có quyền ghi) hoặc cô lập container/tài khoản riêng.

---

## 6. CI/CD Protection & Đề xuất Branch Protection

### 6.1. Audit & cập nhật workflow Staging (`.github/workflows/firebase-hosting-dev.yml`)

- Giữ nguyên trigger (`push` vào `develop`), `permissions: contents: read`, `concurrency`, `environment: nail-dev-staging`, SHA-pinned actions, `persist-credentials: false`, `npm ci --ignore-scripts`, project `nail--dev`, `vars.*` và `secrets.NAIL_DEV_HOSTING_SERVICE_ACCOUNT`.
- Bổ sung `npm run typecheck` và `npm test` **trước** bước `Build Nail Spa DEV` (`npm exec --no -- vite build --mode staging --outDir dist-staging`) và `Deploy only to Firebase Hosting DEV`.
- Khi `typecheck`, `npm test` hoặc `vite build` thất bại, job dừng ngay lập tức và **chặn bước deploy**.

### 6.2. CI cho Pull Request (`.github/workflows/pr-verify.yml`)

- Kích hoạt riêng trên `pull_request` vào `develop`, `main` (không trùng trigger `push` của `firebase-hosting-dev.yml`).
- Chạy `npm ci --ignore-scripts`, `npm run typecheck`, `npm test`, `npm exec --no -- vite build`; **không deploy**, **không dùng secrets**, không dùng `pull_request_target`.

### 6.3. GitHub Branch Protection / Rulesets

G06-3 đã PASS. Ruleset `Protect develop` đang hoạt động trên `develop`, yêu cầu PR và check `verify`, chặn force-push và xóa nhánh. Bảng dưới đây ghi các khuyến nghị cấu hình ban đầu.

| Tính năng bảo vệ | Gói GitHub áp dụng | Khuyến nghị áp dụng cho `develop` & `main` |
| --- | --- | --- |
| Require status checks to pass (`PR Verification / verify`) | **Miễn phí** (GitHub Free cho repo public; Rulesets/Branch Protection cơ bản) | Bật cho `develop` và `main` để chặn merge khi `typecheck` / `npm test` / `build` fail |
| Block force pushes & block branch deletions | **Miễn phí** (GitHub Free cho repo public / Rulesets) | Bật cho `develop` và `main` |
| Require a pull request before merging | **Miễn phí** (repo public); **cần gói Pro/Team** nếu repo private dùng classic Branch Protection (Rulesets trên repo private cần xem hạn mức gói hiện hành) | Bật bắt buộc qua PR |
| Require approvals (`>= 1` reviewer) & CODEOWNERS cho vùng `RED` | Repo public: miễn phí; **repo private: cần GitHub Pro/Team/Enterprise** | Bật `CODEOWNERS` cho `scripts/`, `tests/`, `.github/`, `firestore*`, `lib/auth.ts`, `package.json` khi gói hỗ trợ |
| Restrict who can push / Bypass list / Deployment Protection Rules | **GitHub Team / Enterprise** | Giới hạn quyền merge trực tiếp và deploy `nail-dev-staging` |

---

## 7. Trusted Review cho thay đổi `RED` hợp lệ

### 7.1. Nguyên tắc

- Không tồn tại `--allow-red` hay biến môi trường bypass cho model yếu.
- `baseline`, `allowlist`, `scripts/ai-guard.mjs`, `scripts/trusted-review.mjs` và quyết định phê duyệt do **môi trường tin cậy của người quản lý dự án** nắm giữ bên ngoài workspace chưa kiểm duyệt.
- **Không chạy code hoặc npm scripts bên trong workspace chưa kiểm duyệt để tự chứng minh chính nó an toàn.** Bước 1 luôn là kiểm tra tĩnh (static diff + phân vùng + secret/symlink scan) bằng bản `trusted-review.mjs` tin cậy.

### 7.2. Quy trình phê duyệt thay đổi `RED`

1. Từ bản checkout/thư mục tin cậy, chạy kiểm tra tĩnh:
   ```bash
   node /trusted/scripts/trusted-review.mjs --repo /path/to/workspace --baseline <trusted-sha>
   ```
2. Đọc danh sách `RED` / `UNCLASSIFIED`, kiểm tra `securityFindings` = rỗng và đọc trực tiếp `git diff` từng file `RED` (`scripts/`, `tests/`, `.github/workflows/`, `package.json`, `firestore*`, `lib/auth.ts`).
3. Chỉ sau khi người quản lý xác nhận diff `RED` hợp lệ và an toàn, mới chạy `npm run typecheck`, `npm test`, `npm run build` (và Emulator nếu có thay đổi Rules/Repository/Schema) trong môi trường tin cậy trước khi commit/merge.

### 7.3. Xử lý các thay đổi AI-GUARD chưa commit trên repository chính

Khi repository chính đang có đồng thời thay đổi `AI-GUARD` (`package.json`, `docs/AI_GUARD.md`, `scripts/*`, `tests/aiGuard.test.ts`, `tests/qualityGate.test.ts`, `tests/hooksAndCi.test.ts`, `.github/workflows/*`) và các thay đổi giữ nguyên của người dùng/Claude (`docs/PROGRESS.md`, `output/`):

1. Chạy `node scripts/trusted-review.mjs --preserve docs/PROGRESS.md,output` để tách biệt phần cần review (`AI-GUARD` + `workflows`) khỏi `docs/PROGRESS.md` và `output/`.
2. Người quản lý kiểm tra `git diff` của nhóm file AI-GUARD và workflow.
3. Khi phê duyệt commit (chỉ thực hiện khi người dùng yêu cầu), stage đích danh theo đường dẫn (`git add .github/workflows/firebase-hosting-dev.yml .github/workflows/pr-verify.yml docs/AI_GUARD.md package.json scripts/ai-guard.mjs scripts/ai-guard.d.mts scripts/quality-gate.mjs scripts/quality-gate.d.mts scripts/trusted-review.mjs scripts/trusted-review.d.mts scripts/install-hooks.mjs scripts/install-hooks.d.mts scripts/hooks/ tests/aiGuard.test.ts tests/qualityGate.test.ts tests/hooksAndCi.test.ts`), **không dùng `git add -A`** để giữ nguyên `docs/PROGRESS.md` và `output/`.



---

## 8. Đặc tả nghiệm thu AI-GUARD-05/06

AI-GUARD-05 gồm Git Hooks và Trusted Review. AI-GUARD-06 gồm CI/CD và đề xuất Branch Protection.

| Mã | Tiêu chí | Cách kiểm chứng |
| --- | --- | --- |
| G05-1 | Installer chỉ ghi hook vào thư mục ngoài repo, git dir và common git dir. Fail closed với symlink/junction, đường dẫn device và khác hoa/thường trên Windows. Repo chính không có `core.hooksPath`. | `tests/hooksAndCi.test.ts` ca chính và ca 4 |
| G05-2 | `pre-commit` chặn khi guard, `git diff --check` (staged và unstaged) hoặc typecheck lỗi. Không chạy unit test, build. | Ca 1–3 |
| G05-3 | `pre-push` xử lý mọi ref, từ chối xóa ref, ref khác `HEAD`, ref mới thiếu baseline tin cậy, baseline không có sẵn hoặc không phải tổ tiên, stdin rỗng hoặc sai định dạng. Unit test chạy một lần. | Ca 1–3 và ca 5 |
| G05-4 | Trusted Review chỉ kiểm tra tĩnh, không chạy code trong `--repo`, tách đúng file `--preserve`. | Ca Trusted Review |
| G06-1 | Workflow Staging chạy typecheck và unit test trước build/deploy. Giữ trigger, quyền, environment và action đã ghim SHA. | Ca CI/CD YAML. **Cần một lượt GitHub Actions thật.** |
| G06-2 | `pr-verify.yml` chạy typecheck, test, build cho PR vào `develop`/`main`, không dùng secret, không deploy, không dùng `pull_request_target`. | Ca CI/CD YAML. **Cần một PR thật.** |
| G06-3 | Branch protection/Rulesets được áp dụng theo bảng mục 6.3 sau phê duyệt. | PASS. Ruleset `Protect develop` đang hoạt động. Xem kết quả xác minh trong [PROGRESS](PROGRESS.md#g06-3--bảo-vệ-nhánh-develop--11122026). |

G05 nghiệm thu được bằng test cục bộ. G06-1 và G06-2 đã qua lượt chạy thật trên GitHub. G06-3 đã được phê duyệt và xác minh qua GitHub REST API.

## 9. AI-GUARD-07 · Kilo Isolation trên Windows

### Chuẩn bị và giao task

1. Codex chốt SHA baseline và danh sách chính xác các file `GREEN` hiện có được phép sửa. Giữ manifest `--task`, bản tin cậy của `ai-guard.mjs`, `trusted-review.mjs` và `quality-gate.mjs` trên host, ngoài các thư mục chia sẻ. Tạo bản trích xuất từ commit đã duyệt, chỉ gồm nội dung UI công khai cần cho task. Loại `.git`, `node_modules`, cấu hình môi trường, credential, bản sao lưu và dữ liệu khách hàng.
2. Khởi chạy Windows Sandbox với thư mục đầu vào chỉ đọc và thư mục nhận kết quả trống dành riêng cho lượt chạy. Tắt chia sẻ clipboard, ổ đĩa host ngoài hai thư mục này và các thiết bị chuyển hướng không dùng. Chép đầu vào thành `C:\Nail-Kilo` trong guest. Chạy Kilo dưới tài khoản guest chuẩn, có quyền `RX` trên cây dự án và quyền ghi trực tiếp trên từng file trong allowlist, không có quyền đổi ACL, tạo hoặc xóa file trong cây dự án. Dùng Kilo Free với phiên riêng, không liên kết tài khoản GitHub, Firebase hoặc Vercel của dự án. Kết nối mạng của guest phục vụ Kilo Gateway; các URL công khai vẫn có thể truy cập từ guest.
3. Trước task đầu tiên và khi đổi allowlist, dùng đúng tài khoản chạy Kilo để thử ghi một file mẫu được phép. Thử mở file ngoài allowlist để ghi, tạo/xóa file trong cây dự án, sửa đầu vào chỉ đọc và mở repo chính, `.env.local`, nơi lưu credential và dữ liệu host. Ghi lại kết quả thao tác, không đọc hoặc in nội dung nhạy cảm. Chỉ giao task khi phép thử ghi file mẫu thành công và các phép thử ngoài phạm vi đều bị từ chối hoặc đường dẫn host không tồn tại trong guest.

### Nhận thay đổi

1. Sau khi dừng Kilo và đóng guest, Codex kiểm tra thư mục kết quả. Chỉ nhận file thường với tên và đường dẫn đã định trước. Từ chối lượt chạy nếu có file ngoài danh sách, file thiếu, symlink hoặc reparse point. Chép các file hợp lệ vào bản checkout kiểm duyệt riêng trên host tại SHA baseline, với Git và dependencies độc lập, không dùng junction.
2. Chạy các lệnh dưới đây trên bản checkout kiểm duyệt. Đọc diff và kiểm tra từng thay đổi trước khi chạy Full Gate. Chạy gate với cấu hình build giả và môi trường không chứa credential hoặc dữ liệu thật. Chỉ tiếp nhận diff sau khi tất cả bước đạt.

   ```powershell
   node "$trusted\trusted-review.mjs" --repo "$review" --baseline "$baseline"
   node "$trusted\ai-guard.mjs" --repo "$review" --task "$task"
   git -C "$review" diff --no-ext-diff --no-textconv "$baseline" --
   node "$trusted\quality-gate.mjs" --mode full --repo "$review" --task "$task"
   ```
