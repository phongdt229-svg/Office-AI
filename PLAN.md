# Kế hoạch triển khai: AI Marketing Office

Nguồn: `ai_marketing_office.md` (PRD). Lập ngày 31/12/2026.

## 0. Tiến độ (01/01/2027)

Đã có code và test tự động; phần gọi dịch vụ ngoài chạy giả lập.

| Phần | Trạng thái |
|---|---|
| V1: đăng nhập, phân quyền, CRUD, Brand Kit, sản phẩm, chi phí, pipeline video, duyệt bài | Xong |
| V2: lịch tự động, lịch nội dung, văn phòng 2D/3D, vòng lặp tự học | Xong bản cơ bản |
| V3: phiên bản prompt, playground, audit log | Xong bản cơ bản |
| Tìm kiếm, lọc; làm đẹp giao diện và cảnh 3D (mục 0.1) | Xong |
| Gemini | Đã chạy thật (31/12/2026) |
| Đăng Facebook/TikTok thật | Đã viết, **chưa thử** (cần token) |

### 0.1. Làm thêm ngoài plan (01/01/2027)

Giao diện:
- [x] Gắn logo (đăng nhập, menu, icon), làm mới giao diện theo màu logo
- [x] Tìm kiếm không dấu và lọc theo ngày ở Duyệt bài, Bình luận, Nhật ký, Sản phẩm, Hiệu quả; Nhân sự, Tài khoản, Lịch nội dung chỉ tìm kiếm (migration `0007`, khi deploy chạy `alembic upgrade head`)
- [x] Chọn mức dùng AI ở tab Chi phí: Giả lập / Tiết kiệm (Gemini chỉ viết kịch bản) / Đầy đủ (migration `0008`)
- [x] Bỏ Telegram, thay bằng thông báo trên web (chuông, thông báo trình duyệt khi trang đang mở; migration `0009`)
- [x] Trang bảo trì, bật tắt bằng `MAINTENANCE_MODE` trong `.env`
- [x] Hướng dẫn cho người mới: khung từng bước theo vai trò, tự đánh dấu bước đã làm, tắt và mở lại được
- [x] Trang Hướng dẫn: giải thích chi tiết từng mục, xử lý sự cố, tìm kiếm không dấu (nội dung ở `apps/web/lib/guide.ts`, đổi giao diện thì sửa theo)
- [x] Điện thoại: thanh trên có nút ☰ mở menu đầy đủ (trước đó 8 trang không vào được)
- [x] Trang Duyệt bài: tab theo trạng thái, danh sách gọn (bài chờ duyệt lên đầu), chi tiết bên cạnh, chọn nhiều tài khoản để đăng một lần

Văn phòng 3D:
- [x] Đường phố, xe cộ, người đi bộ, cây, nhà
- [x] Sửa lỗi: bài chờ duyệt không có video báo “không ở trạng thái chờ duyệt”; giờ khoá nút Duyệt, có nút “Tạo lại video”, vẫn từ chối được
- [x] Khu phố Nhật ba phía: nhà mái ngói, hoa anh đào, đèn đá, cổng torii; đường nhánh vào từng khu và lối đá tới cửa; không nhà nào đè lên đường (`tests/japan.test.ts`)
- [x] Nút đổi nhanh ban ngày / ban đêm
- [x] Khu vui chơi trẻ em, sân pickleball, trung tâm thương mại, công viên, rừng thông, núi, chùa có tháp
- [x] Ngày/đêm theo giờ; trang trí theo 17 dịp lễ dương lịch và âm lịch; thời tiết thật từ Open-Meteo (mặc định tắt)
- [x] Logo, bảng thông tin, biển tên công ty; gom danh sách phòng ban vào một nút

Còn lại:
- [ ] Đo hiệu năng cảnh 3D trên điện thoại, thêm nút tắt cảnh ngoài trời nếu giật
- [ ] Tính âm lịch theo lịch Việt Nam (hiện dùng lịch Trung Quốc, một số năm lệch, ví dụ Tết 2030)
- [ ] Nếu bán sản phẩm: đổi nguồn hoặc mua gói Open-Meteo (gói miễn phí chỉ dùng phi thương mại)

### 0.2. Pentest (01/01/2027, chạy trên máy dev)

Không tìm thấy: truy cập chéo workspace, leo quyền, giả JWT, SQL injection, path traversal, upload file độc, lộ secret trong git; `npm audit`, `pip-audit`, `bandit` sạch.

Đã sửa, chạy lại bộ pentest trên API cô lập đều qua, không còn lỗi 500:
- [x] Người lạ khoá được tài khoản người khác: trình duyệt đã từng đăng nhập đúng có cookie thiết bị và bộ đếm riêng
- [x] Rải mật khẩu, đăng ký hàng loạt: giới hạn chung (200 lần sai / 15 phút, 30 đăng ký / giờ); đặt `TRUST_PROXY_IP=true` thì giới hạn theo IP
- [x] Thân request tối đa 1MB (file 51MB), mỗi người tối đa 10 luồng văn phòng
- [x] Ký tự NUL, cron không bao giờ chạy, múi giờ quá dài, số quá lớn: trả 422 thay vì 500
- [x] Thêm người đã có tài khoản chỉ tạo lời mời, họ đồng ý mới có quyền
- [x] Dùng lại refresh token đã đổi thì đăng xuất mọi nơi; đổi mật khẩu vô hiệu access token cũ ngay (migration `0010`)
- [x] `/api/docs` mặc định tắt (`API_DOCS=true` để mở), thêm CSP và HSTS, bỏ `X-Powered-By`

Giới hạn còn lại:
- Khi chưa có reverse proxy tin cậy, ai đó cố tình sai 200 lần sẽ chặn đăng nhập từ **thiết bị mới** trong 15 phút (thiết bị đã dùng vẫn vào được)
- Đăng ký vẫn báo email đã tồn tại (muốn hết phải có xác thực email); hiện chỉ giới hạn số lượt
- CSP còn cho phép script nội tuyến (`unsafe-inline`) do cách Next dựng trang
- Giới hạn số luồng tính theo từng tiến trình API

### 0.3. Unit test (01/01/2027)

| Phần | Kết quả |
|---|---|
| API (`pytest`, PostgreSQL thật) | 82/82 qua, độ phủ 92% |
| Web (`npm test`) | 8/8 qua |
| E2E (Playwright, Chrome) | 5/5 qua, gồm màn hình điện thoại, hướng dẫn người mới và kiểm tra CSP |
| `ruff check`, `typecheck` | sạch |

File test API: `test_unit` (22), `test_hardening` (15), `test_auth` (14), `test_features` (10), `test_growth` (5), `test_security` (5), `test_media` (4), `test_office` (3), `test_ai_mode` (2), `test_search` (1), `test_maintenance` (1).

Còn thiếu:
- [ ] `services/publishers.py` mới phủ 50%, `providers.py` 74% (phần gọi Facebook, TikTok, Gemini thật)
- [ ] Web mới test `lib/api.ts`, `office/world.ts` và `office/japan-layout.ts`, chưa có test component

Làm khác plan:
- Giao diện ưu tiên **desktop** (menu trái, nhiều cột) thay vì mobile-first như PRD, theo yêu cầu của bạn; màn hình hẹp vẫn có thanh đáy.
- Pipeline là các bước Celery thường, không dùng LangGraph (chờ duyệt chỉ là một trạng thái).
- Văn phòng nhận cập nhật qua SSE thay vì WebSocket (dữ liệu chỉ đi một chiều); máy chủ đọc database mỗi giây.
- Nhân vật 3D dựng từ khối cơ bản, chưa có model `.glb`.
- File lưu trên đĩa (`storage/`), chưa dùng S3/R2.

Chưa làm:
- [ ] Kết nối kênh bằng OAuth (hiện dán token tay), tự gia hạn token
- [ ] Tự kéo chỉ số từ TikTok/Facebook (hiện nhập tay), ROI theo doanh thu
- [ ] Tự lấy, trả lời, ẩn bình luận trên nền tảng (hiện dán tay, chỉ gợi ý)
- [x] Video quay thật của sản phẩm, logo, nhạc nền
- [x] Cảnh báo 80% hạn mức, gợi ý model, chi phí theo phòng ban, sửa phòng ban
- [x] Phân vai nhân viên theo từng bước, hiệu ứng chuyển giao việc, cập nhật realtime
- [x] Quản lý thành viên, đổi mật khẩu, giới hạn đăng nhập sai, test E2E
- [x] Test E2E trong CI (đã chạy xanh trên GitHub, commit `4c3ee1d`)
- [x] Văn phòng 3D theo phòng ban, vai Quản lý điều phối, trang tổng quan chi tiết
- [x] Tải thử trên máy dev (`apps/api/scripts/load_test.py`): 100 người cùng lúc, 0 lỗi, p95 khoảng 1,1 giây (một tiến trình API, chỉ request đọc)
- [x] Rà soát bảo mật mức ứng dụng (01/01/2027). Khi deploy còn phải: đặt `ALLOW_REGISTRATION=false`, `COOKIE_SECURE=true`, đổi mật khẩu PostgreSQL, cho reverse proxy ghi đè `X-Forwarded-For` rồi đặt `TRUST_PROXY_IP=true`
- [ ] Deploy staging, tải thử lại trên server đó
- [ ] Hồ sơ app TikTok và Meta (bạn nộp)

## 1. Cần chốt trước khi code

### 1.1. Thay đổi bên ngoài so với PRD

| PRD ghi | Hiện trạng | Đề xuất |
|---|---|---|
| Gemini 2.5 Flash | Ngừng từ 01/12/2026, request tự chuyển sang model mới | `gemini-3.5-flash-lite` |
| Gemini 2.5 Pro | Như trên | `gemini-3.8-flash` (hoặc `gemini-4-carbon` cho việc cần suy luận sâu) |
| Veo | Đã deprecated | `gemini-omni-1.2-flash` |
| TTS | Có hỗ trợ tiếng Việt | `gemini-3.8-flash-tts` hoặc `gemini-3.8-flash-lite-tts` |
| `vector(768)` | Vẫn dùng được | `gemini-embedding-2` với `output_dimensionality=768` |

Tên model và đơn giá để trong cấu hình/DB, không viết cứng trong code.

Nguồn: [deprecations](https://ai.google.dev/gemini-api/docs/deprecations), [models](https://ai.google.dev/gemini-api/docs/models), [speech](https://ai.google.dev/gemini-api/docs/speech-generation).

### 1.2. Rủi ro ngoài tầm code (làm hồ sơ từ tuần 1)

- **TikTok:** app chưa qua audit chỉ đăng được ở chế độ riêng tư, tài khoản đăng cũng phải để private, tối đa 5 người dùng/24h ([guidelines](https://developers.tiktok.com/doc/content-sharing-guidelines)).
- **Facebook:** quyền đăng video lên Page cần App Review ([Video API](https://developers.facebook.com/docs/video-api/overview)).
- Trong lúc chờ duyệt: cho tải MP4 + caption để đăng tay.
- **Chi phí video AI:** mức *0.15–0.45$/video* trong PRD khó đạt nếu sinh video bằng AI (giá Veo trước đây theo nguồn bên thứ ba: 0.05–0.40$/giây; giá model mới chưa kiểm tra). Mặc định nên dựng từ ảnh/video thật + ảnh AI + TTS bằng FFmpeg; video AI là tuỳ chọn theo từng cảnh.

### 1.3. Chỗ PRD cần sửa

**Lộ trình:** V1 có "render lại từng cảnh" và Telegram báo "video render xong", nhưng FFmpeg lại xếp ở V2. Plan này đưa **ghép video cơ bản vào V1**; V2 làm phần nâng cao.

**Database** (bổ sung ngay trong migration đầu tiên):

| Vấn đề | Cách sửa |
|---|---|
| Không lưu trạng thái từng bước/cảnh, nên không render lại riêng được | Thêm `run_steps` và `scene_assets` (audio, hình, clip, hash đầu vào) |
| Yêu cầu refresh cookie nhưng không có bảng lưu | Thêm `refresh_tokens` (hash, hết hạn, thu hồi) |
| Không có nơi lưu chat Telegram | Thêm `notification_channels` |
| Đơn giá `DECIMAL(12,8)` theo từng token bị làm tròn (vd. 0.075$/1M) | Lưu giá theo **1 triệu đơn vị** |
| `ai_agents.status` không diễn tả được chờ duyệt, vượt ngân sách | Thêm `waiting_approval`, `budget_paused` |
| `workflow_runs.status` thiếu huỷ/từ chối | Thêm `cancelled`, `rejected` |
| `approval_status` gộp duyệt và đăng, không có trạng thái đăng lỗi | Tách bảng `publications` (mỗi nền tảng một dòng) |
| `schedules` không có múi giờ | Thêm `timezone`, mặc định `Asia/Ho_Chi_Minh` |
| `external_comment_id` unique toàn cục | Đổi thành unique `(platform, external_comment_id)` |

## 2. Kiến trúc

Theo PRD: Next.js + Tailwind (PWA), FastAPI, **LangGraph** (chọn thay CrewAI vì cần tạm dừng chờ duyệt rồi chạy tiếp), Celery + Redis, PostgreSQL + pgvector, FFmpeg, lưu file S3/R2 (local dùng MinIO).

Máy hiện có Python 3.12, Node 24, Docker, FFmpeg. PostgreSQL, Redis, MinIO và Celery worker chạy bằng Docker (Celery không hỗ trợ chính thức Windows). Không dùng Apache/MySQL của XAMPP.

```
Office-AI/
├── apps/
│   ├── web/                  # Next.js
│   │   ├── app/(auth)/ , app/(main)/{home,office,review,agents,costs}
│   │   └── components/ , lib/api/
│   └── api/                  # FastAPI
│       ├── app/
│       │   ├── core/         # config, auth, phân quyền
│       │   ├── models/ , schemas/ , routers/
│       │   ├── services/     # gemini, cost, budget, media, telegram, publish
│       │   ├── workflows/    # LangGraph
│       │   └── workers/      # Celery tasks, beat
│       ├── migrations/       # Alembic
│       └── tests/
├── docker-compose.yml
└── .env.example
```

Nguyên tắc từ đầu:
- Mọi lời gọi AI đi qua **một cổng duy nhất**: kiểm tra ngân sách → gọi → ghi `usage_logs`.
- Mọi truy vấn lọc theo `workspace_id`.
- Mỗi bước workflow chạy lại được mà không tính tiền hay đăng bài hai lần.
- Token mạng xã hội được mã hoá; secret không commit.

## 3. V1: MVP (4 tuần)

### Tuần 1: Nền móng
- [ ] Monorepo, Docker Compose, `.env.example`, CI chạy lint + test
- [ ] Migration Alembic cho schema V1 (gồm mục 1.3)
- [ ] Đăng ký/đăng nhập, JWT + refresh cookie HttpOnly, vai trò owner/admin/editor/viewer
- [ ] Layout mobile-first, bottom nav 5 tab, PWA manifest
- [ ] Nộp hồ sơ app TikTok và Meta

**Xong khi:** đăng nhập được trên điện thoại; user workspace A không đọc được dữ liệu workspace B (có test).

### Tuần 2: Dữ liệu nghiệp vụ và chi phí
- [ ] CRUD phòng ban, agent (bottom sheet)
- [ ] Brand Kit, từ điển phát âm, từ khoá cấm
- [ ] Danh mục sản phẩm, upload media
- [ ] Cổng gọi Gemini, `ai_model_pricing`, `usage_logs`
- [ ] Budget cap ngày/tháng, kill-switch, ước tính trước khi chạy

**Xong khi:** vượt hạn mức thì lời gọi bị chặn, kể cả khi nhiều worker chạy song song.

### Tuần 3: Pipeline sản xuất
- [ ] Workflow: ý tưởng → chống trùng (pgvector) → kịch bản JSON (`hook`, `scenes[]`, `visual_prompt`, `voiceover_text`, `duration_sec`) → kiểm tra từ cấm
- [ ] TTS từng cảnh (áp dụng từ điển phát âm), ảnh từng cảnh
- [ ] FFmpeg ghép MP4 dọc 9:16 kèm phụ đề tiếng Việt
- [ ] Render lại đúng một cảnh

**Xong khi:** nhập một từ khoá ra được MP4; sửa lời thoại một cảnh chỉ tốn tiền cảnh đó.

### Tuần 4: Duyệt bài và hoàn thiện
- [ ] Màn duyệt vuốt phải/trái, có cả nút bấm
- [ ] Telegram: báo render xong, nút Duyệt/Huỷ, cảnh báo ngân sách (local dùng long polling)
- [ ] Màn chi phí theo agent/phòng ban
- [ ] Kiểm thử đầu-cuối, sửa lỗi, deploy staging

Ở V1, "Duyệt" đánh dấu sẵn sàng đăng và cho tải file; đăng tự động làm ở V2.

## 4. V2: Tự động hoá, 3D, ROI (4 tuần)

| Tuần | Việc | Xong khi |
|---|---|---|
| 5 | Celery Beat theo múi giờ, Content Calendar tuần/tháng, ghép media gốc + nhạc nền | Lịch 07:00 tự tạo bài chờ duyệt, không chạy trùng |
| 6 | Kết nối OAuth, đăng TikTok/Facebook, retry, cảnh báo token hết hạn | Đăng được lên tài khoản thử |
| 7 | Văn phòng 3D (R3F) + WebSocket, 5 trạng thái, công tắc 2D/3D | Mượt trên điện thoại tầm trung; 3D chỉ tải khi bật |
| 8 | Đồng bộ chỉ số, tính ROI, agent Chiến lược học từ top 5 video | Báo cáo tuần hiển thị view và chi phí từng video |

Cần chuẩn bị model `.glb` và animation có giấy phép sử dụng trước tuần 7. Chỉ số như thời gian xem trung bình, link clicks phụ thuộc quyền API của từng nền tảng, cần xác minh trước tuần 8. ROI theo doanh thu cần thêm nguồn dữ liệu đơn hàng, PRD chưa có.

## 5. V3: CSKH và quản trị (3 tuần)

| Tuần | Việc | Xong khi |
|---|---|---|
| 9 | Community Manager: lấy bình luận, phân loại, trả lời hỏi giá, ẩn spam, đẩy khiếu nại cho người | Có chế độ "chỉ gợi ý" trước khi bật tự trả lời |
| 10 | Prompt versioning + rollback, Agent Playground (vẫn tính chi phí) | Rollback 1 click |
| 11 | Audit log, rà soát bảo mật, tải thử, tài liệu vận hành | Thao tác quan trọng đều có log |

Bình luận là dữ liệu không tin cậy: chống prompt injection, giá và ưu đãi chỉ lấy từ Product Catalog. Khả năng đọc/trả lời bình luận và inbox qua API (nhất là TikTok) cần xác minh trước tuần 9.

## 6. Kiểm thử

- Unit: tính chi phí, ngân sách, phân quyền, kiểm tra từ cấm.
- Integration: workflow với Gemini giả lập, không tốn tiền trong CI.
- E2E (Playwright, viewport điện thoại): đăng nhập → tạo nội dung → duyệt.

## 7. Câu hỏi còn mở

Đã chốt: giữ stack Python/Next.js như PRD; một người làm, nên làm tuần tự theo thứ tự trên, mốc tuần chỉ để tham khảo.

1. Dùng nội bộ hay bán SaaS cho nhiều khách? Ảnh hưởng đến đăng ký tài khoản, tính phí, xét duyệt app.
2. Đã có Gemini API key (bật billing), tài khoản TikTok/Facebook Business chưa?
