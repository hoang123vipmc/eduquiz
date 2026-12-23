<h1 align="center">OpenQuiz</h1>

<p align="center">
  <strong>Nền tảng ôn luyện trắc nghiệm trực tuyến tích hợp trợ lý AI và gợi ý cá nhân hóa theo lịch thi</strong><br/>
  <em>Fullstack open-source quiz platform built with Next.js 15, Laravel 13, PostgreSQL & Gemini AI</em>
</p>

<p align="center">
  <a href="https://openquiz-free.vercel.app">
    <img src="https://img.shields.io/badge/Live%20Demo-openquiz--free.vercel.app-2563eb?style=for-the-badge&logo=vercel" alt="Live Demo" />
  </a>
  <img src="https://img.shields.io/badge/Next.js-15.5-000000?style=for-the-badge&logo=next.js" alt="Next.js 15.5" />
  <img src="https://img.shields.io/badge/Laravel-13-FF2D20?style=for-the-badge&logo=laravel" alt="Laravel 13" />
  <img src="https://img.shields.io/badge/PHP-8.4_Docker-777BB4?style=for-the-badge&logo=php" alt="PHP 8.4" />
  <img src="https://img.shields.io/badge/PostgreSQL-Neon-4169E1?style=for-the-badge&logo=postgresql" alt="PostgreSQL" />
</p>

---

## Tổng quan kiến trúc

```mermaid
flowchart LR
  User["Trình duyệt (Web / Mobile)"] --> Vercel["Next.js 15 (Vercel)"]
  Vercel -->|"REST API + Bearer Token"| Render["Laravel 13 API (Render Docker: PHP 8.4 + OPcache + Gzip)"]
  Vercel -->|"/api/ai/ask (Server-only)"| Gemini["Google Gemini AI"]
  Vercel -->|"/api/schedule"| Render
  Render --> Neon["PostgreSQL (Neon Serverless Pooler)"]
  Render --> Cloudinary["Cloudinary (Ảnh câu hỏi)"]
  Render --> Google["Google OAuth 2.0 (One-time code)"]
```

---

## Tính năng nổi bật

| Nhóm | Tính năng |
|---|---|
| **Nhập đề thông minh** | Tải lên file `.docx` (hỗ trợ ảnh đính kèm, chống Zip Bomb) hoặc dán văn bản tiếng Việt — tự nhận diện câu hỏi, đáp án đúng, ảnh và xem trước trực tiếp |
| **Hai giao diện làm bài** | **Modern** (tối giản, hỗ trợ Light/Dark mode) và **iTest** (mô phỏng giao diện phòng thi thực tế), hỗ trợ phím tắt, đảo câu/đáp án, tự chuyển câu và làm lại câu sai |
| **Trợ lý AI (KaTeX)** | Giải thích chi tiết, tạo mẹo nhớ 3 giây, phản biện đáp án nghi sai bằng Gemini AI — render Markdown & công thức toán LaTeX qua KaTeX |
| **Cá nhân hóa lịch thi** | Đồng bộ lịch thi & bảng điểm học phần HUBT, tự động ưu tiên gợi ý đề trùng môn sắp thi (hỗ trợ tìm kiếm không dấu và từ viết tắt tiếng Việt như `gtss`) |
| **Tốc độ & trải nghiệm** | Prefetch khi mở modal cấu hình, bắn `POST /attempts/start` song song chuyển route, cache câu hỏi chế độ ôn tập theo `updated_at`, OPcache + Gzip phía server |
| **Phân tích & quản trị** | Thống kê điểm số với Recharts, lịch sử làm bài, ngân hàng câu hỏi, bookmark ghi chú, bảng xếp hạng và tab **Live Monitor** cho quản trị viên |
| **Hệ thống thiết kế** | UI/UX Pro Max (2026 Minimalist SaaS + Bento Grid), đồng bộ Light/Dark mode, responsive desktop/mobile |

---

## Tech Stack

### Frontend (`frontend/`)
- **Next.js 15.5** (App Router, Turbopack), **React 19**, **TypeScript 5**
- **Tailwind CSS v4** với semantic CSS variables cho Light/Dark mode
- **Zustand 5** (quản lý trạng thái làm bài, auth, cache câu hỏi)
- **react-markdown**, **remark-math**, **rehype-katex**, **KaTeX** (hiển thị công thức toán)
- **Recharts**, **Lucide React**

### Backend (`backend/`)
- **Laravel 13** (PHP 8.4 Docker trên Render, bật **OPcache** + Apache **Gzip `mod_deflate`**)
- **Laravel Sanctum** (Bearer Token có thời hạn hết hạn cấu hình qua `SANCTUM_EXPIRATION`)
- **Laravel Socialite** (Google OAuth 2.0 đổi mã 1 lần)
- **PostgreSQL** (Neon Serverless Pooler) ở production; hỗ trợ MySQL / SQLite khi chạy local
- **Cloudinary** lưu trữ ảnh câu hỏi (tự fallback về ổ đĩa local nếu chưa cấu hình)

---

## Bảo mật & Hiệu năng

- **OAuth an toàn:** Backend trả mã dùng một lần `?code=` (TTL 60 giây) thay vì đặt token trực tiếp lên URL; client đổi qua `POST /api/v1/auth/exchange-code`.
- **Chống Open Redirect:** Kiểm tra đường dẫn redirect sau đăng nhập qua `getSafeRedirectPath()`.
- **HTTP Security Headers:** Cấu hình CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `HSTS` trong `frontend/next.config.ts`.
- **Bảo vệ API AI:** `/api/ai/ask` chỉ đọc `GEMINI_API_KEY` phía server, bắt buộc xác thực Bearer token Sanctum và giới hạn tần suất theo từng người dùng.
- **Chống Zip Bomb & validate dữ liệu:** Giới hạn dung lượng XML/ảnh giải nén từ `.docx`, kiểm tra URL ảnh hợp lệ, ẩn `is_correct` và `explanation` phía server khi thi thật.
- **Tối ưu truy vấn & cache:** `QuizQuestionCache` (TTL 24 giờ, tự làm mới khi sửa/xóa câu hỏi), bỏ transaction dư khi tạo lượt ôn tập mới, bỏ query `exists` thừa và loại bỏ `remainingTime`/`elapsedTime` khỏi `localStorage` persist để không serialize lại cả bộ đề mỗi giây.

---

## Hướng dẫn chạy local

### Yêu cầu
- **Node.js >= 20**, npm >= 10
- **PHP >= 8.3** (môi trường production dùng **PHP 8.4 Docker**), Composer
- PostgreSQL, MySQL hoặc SQLite

### 1. Backend (`backend/`)

```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate
php artisan serve
```

### 2. Frontend (`frontend/`)

```bash
cd frontend
npm install
cp .env.local.example .env.local   # Điền NEXT_PUBLIC_API_URL và GEMINI_API_KEY
npm run dev
```

Mở `http://localhost:3000`.

---

## Kiểm thử

### Frontend Unit Tests (zero-dependency, chạy bằng `node:test`)

```bash
cd frontend
npm test
```

Bao phủ các module lõi:
- `parseQuizText` — bóc tách câu hỏi, đáp án đúng, ảnh inline, số thập phân.
- `isQuizMatchingSearch` & `rankQuizzesBySchedule` — tìm kiếm tiếng Việt không dấu/từ viết tắt và xếp hạng theo lịch thi.
- `getSafeRedirectPath` — chặn Open Redirect.
- `normalizeAiMarkdown` — chuẩn hóa LaTeX giữ nguyên khối code.
- `formatQuizDuration` & `formatQuizUploadDate` — định dạng thời lượng và thời gian tải đề.

### Backend Feature Tests (Laravel PHPUnit)

```bash
cd backend
php artisan test
```

Kiểm tra endpoint health `/up`, yêu cầu xác thực `401` trên `/api/v1/user` và validate mã `exchange-code`.

---

## Cấu trúc dự án

```text
/
├── frontend/                  # Next.js 15 App Router (TypeScript)
│   ├── src/
│   │   ├── app/               # Landing, Auth, Dashboard, Quiz Player, API Routes
│   │   ├── components/        # UI primitives, layout, quiz modals, admin monitor
│   │   ├── lib/               # API client, parser, recommendations, markdown, time utils
│   │   └── store/             # Zustand stores (auth, quiz)
│   ├── tests/core.test.mjs    # Unit tests (node --test)
│   ├── next.config.ts         # Security headers & build config
│   └── .env.local.example
│
├── backend/                   # Laravel 13 REST API (PHP 8.4 Docker)
│   ├── app/
│   │   ├── Http/Controllers/  # Auth, Quiz, Question, Attempt, Schedule, Admin
│   │   ├── Http/Middleware/   # Role, SecurityHeaders, TrackTraffic
│   │   ├── Models/            # Eloquent models (22 migrations)
│   │   └── Services/          # QuizQuestionCache
│   ├── database/migrations/   # Lược đồ PostgreSQL / SQLite
│   ├── tests/Feature/         # Feature & API security tests
│   ├── Dockerfile             # PHP 8.4 Apache + OPcache + Gzip
│   └── .env.example
│
├── .gitignore
└── README.md
```

---

## Liên hệ & Demo

- **Live Demo:** [openquiz-free.vercel.app](https://openquiz-free.vercel.app)
- **Báo lỗi & góp ý:** [GitHub Issues](https://github.com/hoang123vipmc/eduquiz/issues)

<p align="center"><em>OpenQuiz — Dự án học thuật mở & phi lợi nhuận dành cho sinh viên.</em></p>
