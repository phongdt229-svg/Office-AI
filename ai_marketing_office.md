# TÀI LIỆU ĐẶC TẢ SẢN PHẨM (PRD)
**Tên dự án:** AI Marketing Office (Văn phòng Marketing Đa tác nhân 3D)  
**Phiên bản:** Hoàn chỉnh (V1 → V2 → V3)  
**Nền tảng:** Web App / Progressive Web App (PWA) – **Ưu tiên Mobile-First**  
**Core AI Engine:** Google Gemini API (Gemini 2.5 Flash / Pro) kết hợp API tạo Audio/Video (TTS, Veo, Runway, HeyGen...)

---

## 1. TỔNG QUAN & ĐỊNH HƯỚNG GIAO DIỆN (UI/UX MOBILE-FIRST)

Hệ thống mô phỏng một công ty Marketing thực thụ, nơi mỗi **Agent AI** là một nhân viên chuyên môn hóa có thể tương tác, quản lý và theo dõi trực quan ngay trên điện thoại hoặc máy tính.

### 1.1. Nguyên tắc thiết kế (Gần gũi & Dễ thao tác)
* **Thân thiện, dễ hiểu:** Hạn chế thuật ngữ kỹ thuật rối rắm (thay "Token/Prompt" bằng nhãn dễ hiểu như *"Mức độ chi tiêu"*, *"Kỹ năng nhân viên"*).
* **Tối ưu thao tác một tay trên Mobile:**
  * **Bottom Navigation Bar (Thanh điều hướng đáy):** 5 tab cốt lõi: `Trang chủ` | `Văn phòng 3D` | `Duyệt bài` | `Nhân sự` | `Chi phí`.
  * **Thẻ vuốt (Swipe Cards):** Màn hình duyệt kịch bản/video hỗ trợ vuốt phải để **Duyệt & Đăng**, vuốt trái để **Yêu cầu làm lại**.
  * **Bottom Sheet:** Khi bấm vào một Agent trong không gian 3D hoặc danh sách, thông tin chi tiết trượt nhẹ từ dưới lên thay vì chuyển trang.
* **Chế độ 2D / 3D linh hoạt:** Bật/tắt nhanh giữa **Văn phòng 3D sinh động** và **Danh sách 2D gọn nhẹ** (tiết kiệm pin và data khi dùng 4G/5G).

---

## 2. CẤU TRÚC TỔ CHỨC & MÔ HÌNH 3D VIRTUAL OFFICE

### 2.1. Quản lý Phòng ban & Nhân sự AI
* **Phòng ban (Departments):** Thêm/Sửa/Xóa linh hoạt (VD: *Phòng Ý tưởng, Phòng Biên kịch, Phòng Video, Phòng Đăng bài, Phòng Phân tích, Phòng CSKH*).
* **Nhân sự AI (AI Agents):** Thêm không giới hạn vào từng phòng ban. Mỗi Agent gồm:
  * Tên, chức danh, hình đại diện 3D (`.glb`).
  * Kỹ năng / Tính cách (`System Prompt`) – có hỗ trợ **Agent Playground** để chat test nhanh trước khi chạy thật.
  * Model AI sử dụng (*Gemini Flash* cho tác vụ nhanh/rẻ; *Gemini Pro* cho tác vụ cần tư duy sâu).
  * Công cụ kết nối (*Google Search, API tạo ảnh/video, TikTok/Facebook API*).

### 2.2. Chuyển động 3D đồng bộ thời gian thực (Digital Twin)
Sử dụng **React Three Fiber (Three.js)** + **WebSocket** để đồng bộ hoạt ảnh của nhân vật theo đúng trạng thái Backend:
* **Idle (Rảnh):** Ngồi thư giãn, vươn vai, uống cà phê.
* **Working (Đang làm việc):** Gõ bàn phím liên tục, màn hình máy tính phát sáng, hiện bong bóng trạng thái trên đầu (VD: *"Đang viết kịch bản..."*).
* **Hand-off (Chuyển giao việc):** Bắn luồng sáng dữ liệu (data packet) từ bàn Agent gửi sang bàn Agent nhận.
* **Waiting Approval (Chờ duyệt):** Nhân vật đứng dậy vẫy tay + hiện chấm vàng trên đầu. Chạm vào nhân vật để mở ngay bảng duyệt bài.
* **Error / Budget Paused (Lỗi / Vượt ngân sách):** Nhân vật ôm đầu, đèn bàn chuyển màu đỏ cảnh báo.

---

## 3. QUY TRÌNH LÀM VIỆC & CÁC TÍNH NĂNG CỐT LÕI (V1 – V2 – V3)

### 3.1. V1: Nền tảng Sản xuất Tự động & An toàn Vận hành
* **Bộ nhớ thương hiệu & Kho sản phẩm (Brand Kit & Product Catalog):**
  * Lưu trữ Logo, bảng màu, font chữ, giọng văn chuẩn, từ khóa cấm (Brand Safety) để mọi Agent hiểu đúng thương hiệu.
  * Danh mục sản phẩm (Tên, giá, USP, link mua, ưu đãi) và kho Media gốc (ảnh/video quay thật, nhạc nền bản quyền) để ghép vào video.
* **Luồng sản xuất tự động (Workflow Engine & Cron Job):**
  1. **Khởi tạo ý tưởng (Thủ công / Tự động):** Nhập từ khóa hoặc để Agent Nghiên cứu tự quét xu hướng, đối chiếu lịch sử (`pgvector`) chống trùng lặp.
  2. **Viết kịch bản:** Xuất chuẩn **JSON Schema** (`hook`, `scenes[]`, `visual_prompt`, `voiceover_text`, `duration_sec`).
  3. **Sản xuất Video:** Gọi TTS (kèm **Từ điển phát âm** cho từ tiếng Anh/tên riêng) + tạo ảnh/video → Ghép MP4 kèm phụ đề tự động qua FFmpeg.
  4. **Duyệt & Đăng bài:** Đẩy vào Trạm duyệt bài trên web/mobile → Đăng qua TikTok Content Posting API & Facebook Graph API.
  5. **Lặp lại hàng ngày:** Thiết lập lịch chạy tự động (VD: *07:00 sáng mỗi ngày*).
* **Chỉnh sửa & Chạy lại từng bước (Step-level Regeneration):** Cho phép sửa lời thoại ở 1 cảnh bất kỳ và chỉ render lại đúng cảnh đó để tiết kiệm thời gian và tiền API.
* **Thông báo tức thời (Telegram / Email Alert):** Bắn tin về điện thoại khi video render xong (kèm nút **Duyệt/Hủy** nhanh), sắp chạm trần ngân sách, hoặc mất kết nối token TikTok/Facebook.

### 3.2. V2: Lịch nội dung, Đo lường & Tự học (Analytics & Feedback Loop)
* **Lịch nội dung trực quan (Content Calendar):** Xem toàn bộ kế hoạch đăng bài theo Tuần / Tháng để biết ngày nào trống bài, kênh nào đang quá tải.
* **Đồng bộ chỉ số & Tính ROI thực tế:** Tự động kéo lượt xem (Views), thời gian xem trung bình, Like, Comment, Share từ TikTok/Facebook về đối chiếu với chi phí API đã bỏ ra.
* **Vòng lặp tự học (Learning Loop):** Agent Chiến lược tự đọc lại top 5 video hiệu quả nhất tuần trước để rút kinh nghiệm về Hook/chủ đề và áp dụng cho tuần sau.

### 3.3. V3: Tự động CSKH, Quản trị phiên bản & Bảo mật nâng cao
* **Tự động trả lời bình luận / Inbox (Community Manager Agent):** Quét bình luận mới, phân loại (Hỏi giá, Khen, Khiếu nại, Spam). Tự trả lời kịch bản hỏi giá, ẩn spam, và đẩy cảnh báo về điện thoại nếu gặp khách khó tính.
* **Quản lý phiên bản Prompt (Prompt Versioning):** Lưu lịch sử thay đổi `system_prompt` của từng Agent; cho phép **Rollback** 1 click nếu bản sửa mới kém hiệu quả.
* **Nhật ký hệ thống (Audit Log):** Ghi lại toàn bộ thao tác quan trọng của người dùng trong Workspace (ai duyệt bài, ai sửa ngân sách, ai xóa Agent).

---

## 4. TÍNH TOÁN & KIỂM SOÁT CHI PHÍ AI (FINOPS)

### 4.1. Công thức tính chi phí
$$\text{Cost}_{\text{LLM}} = \left(\frac{\text{Input Tokens}}{1.000.000} \times \text{Giá Input}\right) + \left(\frac{\text{Output Tokens}}{1.000.000} \times \text{Giá Output}\right)$$

*(Nếu sử dụng Context Caching cho tài liệu thương hiệu dài, hệ thống sẽ tính thêm phần Cached Token theo đơn giá rẻ hơn).*

### 4.2. Tính năng kiểm soát ngân sách
* **Dự toán trước khi chạy (Pre-flight Estimator):** Báo trước chi phí ước tính trước khi chạy chiến dịch (VD: *~0.15$ – 0.45$ / video*).
* **Biểu đồ trực quan:** Xem phòng ban nào, Agent nào đang tốn nhiều tiền nhất.
* **Cơ chế Cắt lỗ (Budget Cap & Kill-switch):** Đặt hạn mức ngày/tháng (VD: *tối đa $5/ngày*). Vượt ngưỡng tự động tạm dừng workflow và gửi cảnh báo Telegram.
* **Gợi ý tối ưu (Smart Routing):** Nhắc nhở nếu đang dùng model đắt (*Gemini Pro*) cho việc đơn giản (*viết hashtag*).

---

## 5. KIẾN TRÚC KỸ THUẬT ĐỀ XUẤT (TECH STACK)

| Thành phần | Công nghệ đề xuất | Lý do lựa chọn |
| :--- | :--- | :--- |
| **Frontend & 3D** | Next.js (React) + Tailwind CSS + React Three Fiber | Giao diện hiện đại chuẩn Mobile-First/PWA, dựng văn phòng 3D mượt mà. |
| **Backend & AI Orchestration** | Python (FastAPI) + LangGraph / CrewAI | Quản lý luồng Multi-Agent, trạng thái và bộ đếm Token chuẩn xác. |
| **Task Queue & Scheduler** | Celery + Redis | Xử lý tác vụ tạo video bất đồng bộ, Retry khi lỗi API và lập lịch Cron Job. |
| **Database** | PostgreSQL + pgvector | Lưu thông tin phòng ban, log chi phí AI và vector nội dung chống trùng lặp. |
| **Realtime** | WebSocket / Socket.IO | Đồng bộ hoạt ảnh 3D và tiến độ chạy Workflow theo thời gian thực. |
| **Media Processing** | FFmpeg (Cloud Worker) + AWS S3 / Cloudflare R2 | Ghép audio, phụ đề, media gốc và lưu trữ file video thành phẩm. |

---

## 6. THIẾT KẾ CƠ SỞ DỮ LIỆU ĐẦY ĐỦ (POSTGRESQL + PGVECTOR)

Hệ thống bắt buộc **đăng nhập mới truy cập được** (JWT + HttpOnly Refresh Cookie) và hỗ trợ phân quyền theo Workspace.

```sql
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "vector";

-- ==========================================
-- 1. XÁC THỰC & PHÂN QUYỀN
-- ==========================================
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    avatar_url TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    last_login_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE workspaces (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(150) NOT NULL,
    owner_id UUID REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE workspace_members (
    workspace_id UUID REFERENCES workspaces(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL CHECK (role IN ('owner', 'admin', 'editor', 'viewer')),
    joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    PRIMARY KEY (workspace_id, user_id)
);

-- ==========================================
-- 2. V1: BRAND KIT, SẢN PHẨM & MEDIA GỐC
-- ==========================================
CREATE TABLE brand_kits (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    workspace_id UUID UNIQUE REFERENCES workspaces(id) ON DELETE CASCADE,
    brand_name VARCHAR(150) NOT NULL,
    logo_url TEXT,
    color_palette JSONB DEFAULT '[]',       -- VD: ["#111827", "#3B82F6"]
    tone_of_voice TEXT,                     -- Giọng văn chuẩn
    banned_keywords TEXT[],                 -- Từ khóa cấm (Brand Safety)
    pronunciation_dict JSONB DEFAULT '{}',  -- VD: {"Shopee": "Sóp-pi", "CRM": "Xi-A-Em"}
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE products (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    workspace_id UUID REFERENCES workspaces(id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    price DECIMAL(12,2),
    usp TEXT,                               -- Điểm mạnh sản phẩm
    promotion_info TEXT,                    -- Ưu đãi hiện hành
    purchase_url TEXT,
    media_assets JSONB DEFAULT '[]',        -- Ảnh/video quay thật sản phẩm
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ==========================================
-- 3. PHÒNG BAN, AI AGENT & 3D
-- ==========================================
CREATE TABLE departments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    workspace_id UUID REFERENCES workspaces(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    color_theme VARCHAR(20) DEFAULT '#3B82F6',
    zone_position JSONB DEFAULT '{"x": 0, "y": 0, "z": 0}',
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE ai_agents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    department_id UUID REFERENCES departments(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    role_title VARCHAR(100) NOT NULL,
    system_prompt TEXT NOT NULL,
    provider VARCHAR(50) DEFAULT 'google',
    model_name VARCHAR(100) NOT NULL,
    temperature DECIMAL(3,2) DEFAULT 0.70,
    tools_config JSONB DEFAULT '[]',
    avatar_model_url TEXT,
    desk_position JSONB DEFAULT '{"x": 0, "y": 0, "z": 0, "rotY": 0}',
    current_action VARCHAR(50) DEFAULT 'idle',
    status VARCHAR(20) DEFAULT 'idle' CHECK (status IN ('idle', 'working', 'error')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- V3: Lịch sử phiên bản Prompt (Rollback 1 click)
CREATE TABLE agent_prompt_versions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    agent_id UUID REFERENCES ai_agents(id) ON DELETE CASCADE,
    version_number INT NOT NULL,
    system_prompt TEXT NOT NULL,
    change_note VARCHAR(255),
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ==========================================
-- 4. WORKFLOW & LẬP LỊCH TỰ ĐỘNG
-- ==========================================
CREATE TABLE workflows (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    workspace_id UUID REFERENCES workspaces(id) ON DELETE CASCADE,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    require_human_approval BOOLEAN DEFAULT TRUE,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE workflow_nodes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    workflow_id UUID REFERENCES workflows(id) ON DELETE CASCADE,
    agent_id UUID REFERENCES ai_agents(id) ON DELETE SET NULL,
    step_order INT NOT NULL,
    node_type VARCHAR(50) NOT NULL,
    config JSONB DEFAULT '{}'
);

CREATE TABLE schedules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    workflow_id UUID REFERENCES workflows(id) ON DELETE CASCADE,
    cron_expression VARCHAR(100) NOT NULL,
    input_mode VARCHAR(20) DEFAULT 'auto' CHECK (input_mode IN ('auto', 'keyword')),
    default_keywords TEXT,
    next_run_at TIMESTAMP WITH TIME ZONE,
    is_enabled BOOLEAN DEFAULT TRUE
);

CREATE TABLE workflow_runs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    workflow_id UUID REFERENCES workflows(id) ON DELETE CASCADE,
    triggered_by VARCHAR(50) DEFAULT 'schedule',
    status VARCHAR(30) DEFAULT 'running' CHECK (status IN ('running', 'waiting_approval', 'completed', 'failed', 'paused_budget')),
    total_cost_usd DECIMAL(10,6) DEFAULT 0,
    started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    completed_at TIMESTAMP WITH TIME ZONE
);

-- ==========================================
-- 5. NỘI DUNG, KÊNH ĐĂNG & LỊCH (CONTENT CALENDAR)
-- ==========================================
CREATE TABLE content_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    workspace_id UUID REFERENCES workspaces(id) ON DELETE CASCADE,
    run_id UUID REFERENCES workflow_runs(id) ON DELETE SET NULL,
    product_id UUID REFERENCES products(id) ON DELETE SET NULL,
    topic VARCHAR(255),
    idea_text TEXT,
    script_json JSONB,                      -- Kịch bản chia theo cảnh để hỗ trợ render lại từng cảnh
    video_url TEXT,
    caption TEXT,
    hashtags TEXT[],
    idea_embedding vector(768),
    scheduled_publish_at TIMESTAMP WITH TIME ZONE, -- Dùng cho Content Calendar (V2)
    approval_status VARCHAR(20) DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected', 'published')),
    published_platforms JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE social_accounts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    workspace_id UUID REFERENCES workspaces(id) ON DELETE CASCADE,
    platform VARCHAR(20) NOT NULL CHECK (platform IN ('tiktok', 'facebook')),
    account_name VARCHAR(150),
    access_token_encrypted TEXT NOT NULL,
    token_expires_at TIMESTAMP WITH TIME ZONE,
    is_connected BOOLEAN DEFAULT TRUE
);

-- ==========================================
-- 6. V2 & V3: ĐO LƯỜNG ROI, BÌNH LUẬN & AUDIT LOG
-- ==========================================
CREATE TABLE content_analytics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    content_id UUID REFERENCES content_items(id) ON DELETE CASCADE,
    platform VARCHAR(20) NOT NULL CHECK (platform IN ('tiktok', 'facebook')),
    views INT DEFAULT 0,
    avg_watch_time_sec DECIMAL(6,2) DEFAULT 0,
    likes INT DEFAULT 0,
    comments INT DEFAULT 0,
    shares INT DEFAULT 0,
    link_clicks INT DEFAULT 0,
    synced_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE comment_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    content_id UUID REFERENCES content_items(id) ON DELETE CASCADE,
    platform VARCHAR(20) NOT NULL,
    external_comment_id VARCHAR(150) UNIQUE,
    author_name VARCHAR(150),
    comment_text TEXT NOT NULL,
    intent_category VARCHAR(30) CHECK (intent_category IN ('price_inquiry', 'praise', 'complaint', 'spam', 'other')),
    ai_reply_text TEXT,
    action_taken VARCHAR(30) CHECK (action_taken IN ('replied', 'hidden', 'escalated_human', 'ignored')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    workspace_id UUID REFERENCES workspaces(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,           -- VD: 'approve_content', 'update_budget', 'rollback_prompt'
    target_entity VARCHAR(100),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ==========================================
-- 7. QUẢN LÝ CHI PHÍ AI (FINOPS)
-- ==========================================
CREATE TABLE ai_model_pricing (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    provider VARCHAR(50) NOT NULL,
    model_name VARCHAR(100) UNIQUE NOT NULL,
    unit_type VARCHAR(20) NOT NULL CHECK (unit_type IN ('token', 'character', 'second', 'image')),
    input_price_per_unit DECIMAL(12,8) DEFAULT 0,
    output_price_per_unit DECIMAL(12,8) DEFAULT 0,
    cached_price_per_unit DECIMAL(12,8) DEFAULT 0,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE usage_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    workspace_id UUID REFERENCES workspaces(id) ON DELETE CASCADE,
    run_id UUID REFERENCES workflow_runs(id) ON DELETE CASCADE,
    agent_id UUID REFERENCES ai_agents(id) ON DELETE SET NULL,
    model_name VARCHAR(100) NOT NULL,
    input_units INT DEFAULT 0,
    output_units INT DEFAULT 0,
    cached_units INT DEFAULT 0,
    cost_usd DECIMAL(10,6) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE budget_configs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    workspace_id UUID UNIQUE REFERENCES workspaces(id) ON DELETE CASCADE,
    daily_limit_usd DECIMAL(10,2) DEFAULT 5.00,
    monthly_limit_usd DECIMAL(10,2) DEFAULT 100.00,
    auto_pause_on_limit BOOLEAN DEFAULT TRUE,
    alert_webhook_url TEXT
);
```

---

## 7. LỘ TRÌNH PHÁT TRIỂN CHI TIẾT (V1 → V2 → V3)

| Giai đoạn | Thời gian dự kiến | Hạng mục bàn giao chính |
| :--- | :--- | :--- |
| **V1 (MVP & Vận hành cơ bản)** | 4 tuần | Đăng nhập/Phân quyền, CRUD Phòng ban & Agent (Mobile-First), **Brand Kit & Product Catalog**, luồng chạy Gemini API (JSON Schema), **Step-level Regeneration**, **Từ điển phát âm TTS**, Bảng đếm chi phí + Budget Cap, **Thông báo Telegram** kèm nút Duyệt/Hủy. |
| **V2 (Tự động hóa, 3D & ROI)** | 4 tuần | Tích hợp FFmpeg ghép Media gốc + phụ đề, Cron Job chạy mỗi ngày, **Content Calendar**, **Văn phòng 3D React Three Fiber** đồng bộ WebSocket, đăng bài tự động TikTok/FB, **Đồng bộ chỉ số View/Like tính ROI & Vòng lặp tự học**. |
| **V3 (Mở rộng & Quản trị sâu)** | 3 tuần | **Agent CSKH tự trả lời/ẩn bình luận**, **Prompt Versioning (Rollback 1 click)**, **Audit Log** theo dõi thao tác người dùng, **Agent Playground** test prompt trực tiếp. |