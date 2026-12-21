import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";

// shortcut: in-memory rate limiting & auth cache reset on serverless cold starts; switch to Upstash Redis for strict multi-instance enforcement
const userRateLimitMap = new Map<string, { count: number; resetAt: number }>();
const verifiedTokenCache = new Map<string, { userId: string; expiresAt: number }>();
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 12;
const TOKEN_CACHE_TTL_MS = 5 * 60 * 1000;

function checkRateLimit(userKey: string): boolean {
  const now = Date.now();
  const entry = userRateLimitMap.get(userKey);

  if (!entry || now > entry.resetAt) {
    userRateLimitMap.set(userKey, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }

  if (entry.count >= MAX_REQUESTS_PER_WINDOW) {
    return false;
  }

  entry.count++;
  return true;
}

async function verifyBearerToken(token: string): Promise<string | null> {
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const cached = verifiedTokenCache.get(tokenHash);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.userId;
  }

  const apiBase = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1").replace(/\/+$/, "");
  try {
    const res = await fetch(`${apiBase}/user`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });

    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    const id = json?.data?.id;
    if (!json?.success || !id) return null;

    const userId = String(id);
    verifiedTokenCache.set(tokenHash, {
      userId,
      expiresAt: Date.now() + TOKEN_CACHE_TTL_MS,
    });
    if (verifiedTokenCache.size > 500) {
      const oldest = verifiedTokenCache.keys().next().value;
      if (oldest) verifiedTokenCache.delete(oldest);
    }
    return userId;
  } catch {
    return null;
  }
}

// Cleanup rate limit & token caches every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [k, entry] of userRateLimitMap.entries()) {
    if (now > entry.resetAt) {
      userRateLimitMap.delete(k);
    }
  }
  for (const [k, entry] of verifiedTokenCache.entries()) {
    if (now > entry.expiresAt) {
      verifiedTokenCache.delete(k);
    }
  }
}, 5 * 60 * 1000);

// In-memory cache cho lời giải AI (TTL 12h) - tiết kiệm hạn ngạch tối đa
const aiResponseCache = new Map<string, { text: string; expiresAt: number }>();
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;

// Danh sách các model theo thứ tự ưu tiên hạn ngạch cao nhất (500 RPD & 15 RPM)
// Loại bỏ hoàn toàn các model bị kịch trần 20 RPD (gemini-3.6-flash, gemini-3.8-flash, gemini-3.7-flash)
const CANDIDATE_MODELS = [
  "gemini-3.5-flash-lite",     // 500 RPD / 15 RPM - Cực nhanh & nhiều quota nhất
  "gemini-3.1-flash-lite",     // 500 RPD / 15 RPM - Ổn định
  "gemini-flash-lite-latest",  // Route Lite tự động
  "gemini-3.5-flash",          // 20 RPD - Dự phòng
  "gemini-3-flash-preview",    // 20 RPD - Dự phòng
];

export async function POST(request: NextRequest) {
  // 1. Authentication Check (require valid Sanctum Bearer token)
  const authHeader = request.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(\S+)$/i);
  if (!match) {
    return NextResponse.json(
      { success: false, message: "Vui lòng đăng nhập để sử dụng trợ lý phân tích AI." },
      { status: 401 }
    );
  }
  const userId = await verifyBearerToken(match[1]);
  if (!userId) {
    return NextResponse.json(
      { success: false, message: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn." },
      { status: 401 }
    );
  }

  // 2. Rate Limiting Check (keyed by verified user ID)
  if (!checkRateLimit(userId)) {
    return NextResponse.json(
      { success: false, message: "Bạn đã gửi quá nhiều yêu cầu hỏi AI. Vui lòng chờ 1 phút rồi thử lại." },
      { status: 429 }
    );
  }

  // 3. Secret Key strictly from server-only environment variable
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { success: false, message: "Hệ thống chưa cấu hình Gemini API Key trên máy chủ." },
      { status: 500 }
    );
  }

  try {
    const body = await request.json();
    const { mode, questionText, options, correctOptionText, selectedOptionText, quizTitle } = body;

    // 3. Input Validation
    if (!questionText || typeof questionText !== "string" || questionText.length > 5000) {
      return NextResponse.json(
        { success: false, message: "Nội dung câu hỏi không hợp lệ hoặc quá dài." },
        { status: 400 }
      );
    }

    if (!Array.isArray(options) || options.length > 20) {
      return NextResponse.json(
        { success: false, message: "Danh sách lựa chọn không hợp lệ." },
        { status: 400 }
      );
    }

    const aiMode =
      mode === "mnemonic" || mode === "tips"
        ? "mnemonic"
        : mode === "debate"
        ? "debate"
        : "explain";

    // 3.5 Kiểm tra bộ nhớ đệm (Cache Hit -> Phản hồi tức thì 0ms, không tốn quota API)
    const cacheKey = `${aiMode}:${questionText.trim()}:${correctOptionText || ""}`;
    const cachedEntry = aiResponseCache.get(cacheKey);
    if (cachedEntry && Date.now() < cachedEntry.expiresAt) {
      return NextResponse.json({
        success: true,
        data: {
          text: cachedEntry.text,
          cached: true,
        },
      });
    }

    // 4. Build Prompt
    const letters = ["A", "B", "C", "D", "E", "F", "G", "H"];
    const optsList = options
      .map((opt: any, i: number) => {
        const isCorrect =
          opt.is_correct === 1 ||
          opt.is_correct === true ||
          String(opt.is_correct) === "1" ||
          String(opt.is_correct) === "true";
        const label = letters[i] || `${i + 1}`;
        const optText = String(opt.option_text || opt.text || "").slice(0, 500);
        return `${label}. ${optText}${isCorrect ? " ✓ (đáp án theo đề)" : ""}`;
      })
      .join("\n");

    const ctx = [
      `Đề thi: ${String(quizTitle || "Câu hỏi trắc nghiệm").slice(0, 200)}`,
      `Câu hỏi: ${questionText}`,
      `Các lựa chọn:\n${optsList}`,
      correctOptionText ? `Đáp án theo đề: ${String(correctOptionText).slice(0, 500)}` : "",
      selectedOptionText ? `Học sinh chọn: ${String(selectedOptionText).slice(0, 500)}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    let prompt = "";
    if (aiMode === "mnemonic") {
      prompt = `${ctx}

Bạn là Chuyên gia Siêu Trí Nhớ & Mẹo Thi Trắc Nghiệm (Mnemonics & Study Hacks Expert).
Nhiệm vụ: Cung cấp các MẸO NHỚ ĐỈNH CAO để học sinh NHẬN DIỆN ĐÁP ÁN TRONG 3 GIÂY và KHÔNG BAO GIỜ BỊ QUÊN KHI VÀO PHÒNG THI!

Hãy trình bày sinh động bằng Markdown theo cấu trúc sau:
⚡ **1. Mẹo nhận diện 3 giây (Trigger Keyword):**
- Thấy từ khóa then chốt nào trong câu hỏi -> Chốt ngay đáp án nào trong tích tắc?

🧠 **2. Thần chú ghi nhớ / Câu vần dễ thuộc:**
- Câu thơ vần, từ viết tắt (acronym), hoặc cách chơi chữ vui nhộn để khắc sâu vào trí nhớ.

🚫 **3. Cảnh báo bẫy thi & Cách loại trừ:**
- Giảng viên hay gài bẫy ở điểm nào? Vì sao các đáp án nhiễu dễ khiến học sinh mất điểm?

💡 **4. Liên tưởng đời thực (Siêu dễ nhớ):**
- Ví von khái niệm này giống một sự vật/tình huống đời thường nào để liên tưởng ngay lập tức?

Yêu cầu: Viết súc tích, trực diện, kích thích trí nhớ, dùng tiếng Việt tự nhiên và icon trực quan.`;
    } else if (aiMode === "explain") {
      prompt = `${ctx}

Hãy giải thích CHI TIẾT bằng tiếng Việt:
1. **Đáp án đúng** là gì và tại sao?
2. **Tại sao** các đáp án khác sai?
3. **Kiến thức cần nhớ** liên quan?

Trọng tâm ngắn gọn, dùng markdown.`;
    } else {
      prompt = `${ctx}

Hãy PHÂN TÍCH KHÁCH QUAN với vai trò chuyên gia:
1. **Đáp án theo đề** có chính xác không? Tại sao?
2. **Nếu đáp án có thể sai**, chỉ ra điểm bất hợp lý và đề xuất đáp án đúng hơn.
3. **Kết luận** đáp án nào chính xác nhất theo kiến thức thực tế?

Trả lời khách quan, có dẫn chứng, bằng tiếng Việt, dùng markdown.`;
    }

    // 5. Call Gemini API with Multi-Model Fallback
    let answerText = "";
    let lastErrorMsg = "";

    for (const model of CANDIDATE_MODELS) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        const geminiRes = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(12000),
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.7,
              maxOutputTokens: 1200,
            },
          }),
        });

        if (geminiRes.ok) {
          const data = await geminiRes.json();
          const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) {
            answerText = text;
            break; // Thành công! Thoát vòng lặp ngay lập tức
          }
        } else {
          const errJson = await geminiRes.json().catch(() => ({}));
          lastErrorMsg = errJson?.error?.message || `Lỗi từ Gemini (${geminiRes.status})`;
          console.warn(`[AskAI] Model ${model} failed (${geminiRes.status}): ${lastErrorMsg}. Trying fallback...`);
        }
      } catch (callErr: any) {
        lastErrorMsg = callErr?.message || "Lỗi kết nối Gemini API";
        console.warn(`[AskAI] Model ${model} network exception: ${lastErrorMsg}. Trying fallback...`);
      }
    }

    if (!answerText) {
      return NextResponse.json(
        {
          success: false,
          message:
            lastErrorMsg ||
            "Máy chủ AI hiện đang bận do lưu lượng truy cập cao. Vui lòng bấm 'Thử lại' sau giây lát.",
        },
        { status: 502 }
      );
    }

    // Lưu vào bộ nhớ đệm (giới hạn tối đa 500 câu hỏi gần nhất)
    aiResponseCache.set(cacheKey, {
      text: answerText,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });
    if (aiResponseCache.size > 500) {
      const oldestKey = aiResponseCache.keys().next().value;
      if (oldestKey) aiResponseCache.delete(oldestKey);
    }

    return NextResponse.json({
      success: true,
      data: {
        text: answerText,
      },
    });

  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error.message || "Lỗi xử lý yêu cầu AI." },
      { status: 500 }
    );
  }
}

