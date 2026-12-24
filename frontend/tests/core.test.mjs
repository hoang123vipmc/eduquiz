import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { parseQuizText } from "../src/lib/utils/quizParser.ts";
import { isQuizMatchingSearch, rankQuizzesBySchedule } from "../src/lib/quizRecommendations.ts";
import { getSafeRedirectPath } from "../src/lib/safeRedirect.ts";
import { normalizeAiMarkdown } from "../src/lib/aiMarkdown.ts";
import { formatQuizDuration, formatQuizUploadDate } from "../src/lib/utils/time.ts";
import { parseYouTubeInput } from "../src/lib/youtube.ts";
import {
  formatCountdown,
  parseVietnameseExamDate,
  pickNearestUpcomingExam,
  shouldTriggerExamAlert,
} from "../src/lib/examCountdown.ts";

describe("parseQuizText", () => {
  it("parses numbered questions with asterisk correct answer", () => {
    const sample = [
      "Câu 1: Giao thức HTTPS sử dụng cổng mặc định nào?",
      "A. 80",
      "*B. 443",
      "C. 21",
      "D. 25",
    ].join("\n");

    const parsed = parseQuizText(sample);
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].options.length, 4);
    assert.equal(parsed[0].options[1].isCorrect, true);
    assert.equal(parsed[0].options[0].isCorrect, false);
  });

  it("parses trailing answer key line and inline image tag", () => {
    const sample = [
      "Câu 2: Quan sát sơ đồ sau [IMAGE: https://res.cloudinary.com/demo/image/upload/sample.png]",
      "A. Ring",
      "B. Star",
      "C. Mesh",
      "=> Đáp án đúng: C",
    ].join("\n");

    const parsed = parseQuizText(sample);
    assert.equal(parsed.length, 1);
    assert.equal(
      parsed[0].questionImage,
      "https://res.cloudinary.com/demo/image/upload/sample.png"
    );
    assert.equal(parsed[0].options[2].isCorrect, true);
  });

  it("preserves decimal numbers without misclassifying as option headers", () => {
    const sample = [
      "Câu 3: Giá trị nào là phiên bản HTTP hiện đại?",
      "A. 1.0",
      "*B. 3.0",
    ].join("\n");

    const parsed = parseQuizText(sample);
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].options.length, 2);
    assert.equal(parsed[0].options[1].isCorrect, true);
  });
});

describe("quizRecommendations", () => {
  it("matches Vietnamese titles with acronyms and accent-insensitive queries", () => {
    const quiz = {
      id: 1,
      title: "Khái quát về giải thuật song song",
      category: { id: 1, name: "Công nghệ thông tin" },
    };

    assert.equal(isQuizMatchingSearch(quiz, "gtss"), true);
    assert.equal(isQuizMatchingSearch(quiz, "giai thuat song song"), true);
    assert.equal(isQuizMatchingSearch(quiz, "ke toan doanh nghiep"), false);
  });

  it("prioritizes today exam quizzes ahead of upcoming and unmatched quizzes", () => {
    const quizzes = [
      { id: 1, title: "Lịch sử Đảng Cộng sản" },
      { id: 2, title: "Đề cương GTSS 2026" },
      { id: 3, title: "Mạng máy tính căn bản" },
    ];
    const schedules = [
      { subject: "Mạng máy tính", status: "upcoming", date: "30/12/2026", time: "08h00" },
      { subject: "Khái quát về giải thuật song song", status: "today", date: "23/12/2026", time: "14h00" },
    ];

    const ranked = rankQuizzesBySchedule(quizzes, schedules);
    assert.equal(ranked[0].id, 2);
    assert.equal(ranked[0].isRecommended, true);
    assert.equal(ranked[1].id, 3);
    assert.equal(ranked[1].isRecommended, true);
    assert.equal(ranked[2].id, 1);
    assert.equal(ranked[2].isRecommended, false);
  });
});

describe("getSafeRedirectPath", () => {
  it("allows safe relative paths and blocks open redirects", () => {
    assert.equal(getSafeRedirectPath("/dashboard/quizzes"), "/dashboard/quizzes");
    assert.equal(getSafeRedirectPath("/play/12?mode=exam"), "/play/12?mode=exam");
    assert.equal(getSafeRedirectPath("https://evil.com"), "/dashboard");
    assert.equal(getSafeRedirectPath("//evil.com"), "/dashboard");
    assert.equal(getSafeRedirectPath("/\\evil.com"), "/dashboard");
    assert.equal(getSafeRedirectPath("/ok\r\nInjected: 1"), "/dashboard");
    assert.equal(getSafeRedirectPath(null), "/dashboard");
  });
});

describe("normalizeAiMarkdown", () => {
  it("normalizes LaTeX delimiters while leaving code segments untouched", () => {
    const input = "Công thức \\(E = mc^2\\) và code `\\(keep_me\\)`\n\\[a^2 + b^2 = c^2\\]";
    const out = normalizeAiMarkdown(input);
    assert.match(out, /\$E = mc\^2\$/);
    assert.match(out, /`\\\(keep_me\\\)`/);
    assert.match(out, /\$\$\na\^2 \+ b\^2 = c\^2\n\$\$/);
  });
});

describe("time utils", () => {
  it("formats quiz durations as mm:ss and text", () => {
    assert.equal(formatQuizDuration(125_000, "colon"), "02:05");
    assert.equal(formatQuizDuration(45_000, "text"), "45 seconds");
    assert.equal(formatQuizDuration(65_000, "text"), "1 minutes 5 seconds");
  });

  it("formats upload timestamps relatively and absolutely", () => {
    assert.equal(formatQuizUploadDate(null), null);
    assert.equal(formatQuizUploadDate("invalid-date"), null);

    const now = new Date(2026, 11, 23, 12, 0, 0).getTime();
    assert.equal(formatQuizUploadDate(new Date(now - 10_000).toISOString(), now)?.short, "Vừa xong");
    assert.equal(formatQuizUploadDate(new Date(now - 20 * 60_000).toISOString(), now)?.short, "20 phút trước");
    assert.equal(formatQuizUploadDate(new Date(now - 3 * 3_600_000).toISOString(), now)?.short, "3 giờ trước");
    assert.equal(formatQuizUploadDate(new Date(now - 26 * 3_600_000).toISOString(), now)?.short, "Hôm qua");
    assert.equal(formatQuizUploadDate(new Date(now - 5 * 86_400_000).toISOString(), now)?.short, "5 ngày trước");

    const oldDate = new Date(now - 12 * 86_400_000);
    const pad = (n) => String(n).padStart(2, "0");
    assert.equal(
      formatQuizUploadDate(oldDate.toISOString(), now)?.short,
      `${pad(oldDate.getDate())}/${pad(oldDate.getMonth() + 1)}/${oldDate.getFullYear()}`
    );
  });
});

describe("youtube utils", () => {
  it("parses supported YouTube URL formats into safe nocookie embeds", () => {
    const watch = parseYouTubeInput("https://www.youtube.com/watch?v=jfKfPfyJRdk");
    assert.equal(watch?.id, "jfKfPfyJRdk");
    assert.match(watch?.embedUrl || "", /^https:\/\/www\.youtube-nocookie\.com\/embed\/jfKfPfyJRdk\?/);

    const short = parseYouTubeInput("https://youtu.be/lTRiuFIWV54?t=12");
    assert.equal(short?.id, "lTRiuFIWV54");

    const live = parseYouTubeInput("https://www.youtube.com/live/4xDzrJKXOOY");
    assert.equal(live?.id, "4xDzrJKXOOY");

    const shorts = parseYouTubeInput("https://youtube.com/shorts/mPZkdNFkNps");
    assert.equal(shorts?.id, "mPZkdNFkNps");

    const playlist = parseYouTubeInput("https://www.youtube.com/playlist?list=PL1234567890abcdef");
    assert.equal(playlist?.isPlaylist, true);
    assert.match(playlist?.embedUrl || "", /embed\/videoseries\?.*list=PL1234567890abcdef/);

    const videoInList = parseYouTubeInput("https://www.youtube.com/watch?v=jfKfPfyJRdk&list=PL1234567890abcdef");
    assert.equal(videoInList?.isPlaylist, true);
    assert.match(videoInList?.embedUrl || "", /embed\/jfKfPfyJRdk\?.*list=PL1234567890abcdef/);
  });

  it("rejects untrusted hosts, javascript schemes, and plain search keywords", () => {
    assert.equal(parseYouTubeInput("https://evil.com/watch?v=jfKfPfyJRdk"), null);
    assert.equal(parseYouTubeInput("javascript:alert(1)"), null);
    assert.equal(parseYouTubeInput("lofi study music"), null);
    assert.equal(parseYouTubeInput(""), null);
  });
});

describe("examCountdown utils", () => {
  it("parses DD/MM/YYYY and YYYY-MM-DD Vietnamese exam times into UTC+7 timestamps", () => {
    const dmy = parseVietnameseExamDate("25/12/2026", "08h30");
    assert.equal(dmy, Date.UTC(2026, 11, 25, 1, 30, 0));

    const ymd = parseVietnameseExamDate("2026-12-25", "14:15");
    assert.equal(ymd, Date.UTC(2026, 11, 25, 7, 15, 0));

    assert.equal(parseVietnameseExamDate("32/12/2026", "08:00"), null);
    assert.equal(parseVietnameseExamDate("invalid", "08:00"), null);
  });

  it("picks the nearest upcoming exam across HUBT and custom schedules", () => {
    const now = Date.UTC(2026, 11, 25, 0, 0, 0); // 07:00 VN
    const hubt = [
      { subject: "Mạng máy tính", date: "24/12/2026", time: "08h00" },
      { subject: "Java Di Động", date: "25/12/2026", time: "13h30", room: "A302" },
    ];
    const custom = [
      { subject: "Ôn nhóm GTSS", date: "2026-12-25", time: "09:00", note: "Mang laptop" },
    ];

    const picked = pickNearestUpcomingExam(hubt, custom, now);
    assert.equal(picked?.subject, "Ôn nhóm GTSS");
    assert.equal(picked?.sourceLabel, "Lịch tự thêm");
    assert.equal(picked?.scheduleNote, "Mang laptop");
  });

  it("formats countdown durations and triggers alerts cleanly", () => {
    const underHour = formatCountdown(29 * 60_000 + 30_000);
    assert.equal(underHour.isPast, false);
    assert.equal(underHour.remainingMinutes, 30);
    assert.equal(underHour.compactText, "29p 30s");

    const multiDay = formatCountdown(2 * 86_400_000 + 4 * 3_600_000 + 15 * 60_000 + 8_000);
    assert.equal(multiDay.compactText, "2n 04:15:08");

    const past = formatCountdown(-1000);
    assert.equal(past.isPast, true);
    assert.equal(past.compactText, "Đã đến giờ thi");

    assert.equal(shouldTriggerExamAlert(29 * 60_000, 30, null, "exam1:30"), true);
    assert.equal(shouldTriggerExamAlert(31 * 60_000, 30, null, "exam1:30"), false);
    assert.equal(shouldTriggerExamAlert(20 * 60_000, 30, "exam1:30", "exam1:30"), false);
    assert.equal(shouldTriggerExamAlert(10 * 60_000, 0, null, "exam1:0"), false);
  });
});
