/**
 * Utility helper to match and score quizzes based on student exam schedules.
 */

export interface ScheduleItem {
  subject: string;
  status: "upcoming" | "today" | "passed";
  date: string;
  time: string;
  countdownText?: string;
  searchKeyword?: string;
  room?: string;
}

export interface QuizItem {
  id: number;
  title: string;
  description?: string | null;
  cover_image?: string | null;
  passing_score?: number | null;
  user_id?: number;
  author?: {
    id?: number;
    name?: string | null;
    avatar?: string | null;
  } | null;
  category?: {
    id: number;
    name: string;
  } | null;
  total_questions?: number;
  questions_count?: number;
  duration_minutes?: number;
  [key: string]: unknown;
}

export interface RecommendedQuiz extends QuizItem {
  isRecommended?: boolean;
  matchedSubject?: ScheduleItem;
  recommendPriority?: number; // Higher means more urgent / relevant
}

/**
 * Remove Vietnamese accents, normalize symbols and special keywords
 */
export function normalizeVietnamese(str: string): string {
  if (!str) return "";
  return str
    .toLowerCase()
    .replace(/c\+\+/g, " cpp ")
    .replace(/c#/g, " csharp ")
    .replace(/\.net/g, " dotnet ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hasPhrase(haystack: string, phrase: string): boolean {
  if (!haystack || !phrase) return false;
  return ` ${haystack} `.includes(` ${phrase} `);
}

/**
 * Common generic words that should NOT be used alone to match subjects
 */
const STOP_WORDS = new Set([
  "cong", "nghe", "thong", "tin", "mon", "hoc", "dai", "cuong",
  "co", "ban", "nang", "cao", "va", "cac", "nhung", "ung", "dung",
  "phan", "he", "thuat", "toan", "tap", "khoa", "chuong", "bai",
  "kiem", "tra", "thi", "de", "ngan", "hang", "cau", "hoi", "trac", "nghiem",
  "lap", "trinh", "khai", "quat", "ve", "nhap"
]);

/**
 * Common University IT & General Acronyms <-> Full subject names
 */
const SUBJECT_ACRONYMS: Record<string, string[]> = {
  "dtdm": ["dien toan dam may", "cloud"],
  "qtm": ["quan tri mang"],
  "csdl": ["co so du lieu", "database"],
  "hdt": ["huong doi tuong"],
  "oop": ["huong doi tuong", "lap trinh huong doi tuong"],
  "cnpm": ["cong nghe phan mem"],
  "hdh": ["he dieu hanh"],
  "mmt": ["mang may tinh"],
  "hqtcsdl": ["he quan tri co so du lieu"],
  "tthcm": ["tu tuong ho chi minh", "tu tuong hcm"],
  "ktct": ["kinh te chinh tri"],
  "cnxhkh": ["chu nghia xa hoi khoa hoc"],
  "lsd": ["lich su dang"],
  "lsdcsvn": ["lich su dang"],
  "pldc": ["phap luat dai cuong"],
  "mnm": ["ma nguon mo", "open source"],
  "dss": ["he ho tro", "ho tro ra quyet dinh"],
  "datamining": ["data mining", "khai pha du lieu"],
  "gtss": ["giai thuat song song", "tinh toan song song"],
  "pttc": ["phan tich tai chinh"],
};

/**
 * Highly distinctive technical keywords where presence in subject requires presence in title
 */
const DISTINCTIVE_WORDS = [
  "java", "python", "php", "cpp", "csharp", "linux", "cloud",
  "ai", "sql", "iot", "android", "flutter", "golang", "kotlin", "swift"
];

/**
 * Score how well a quiz title matches an exam schedule subject (0 = no match).
 * Precision is critical: whole-word / whole-phrase matching only, never raw substring checks on short tokens like "ai".
 */
export function getSubjectMatchScore(quiz: QuizItem, subject: string): number {
  if (!subject || !quiz.title) return 0;

  const normSubject = normalizeVietnamese(subject);
  const normTitle = normalizeVietnamese(quiz.title);

  if (!normSubject || !normTitle) return 0;

  const subjectWords = normSubject.split(" ");
  const titleTokens = normTitle.split(" ");

  // 1. Direct whole-phrase containment
  if (hasPhrase(normTitle, normSubject)) {
    return 100;
  }
  if (normTitle.length >= 5 && hasPhrase(normSubject, normTitle)) {
    return 100;
  }
  // Space-collapsed compound terms (e.g. "datamining" <-> "data mining")
  const collapsedSubject = normSubject.replace(/\s+/g, "");
  const collapsedTitle = normTitle.replace(/\s+/g, "");
  if (collapsedSubject.length >= 6 && collapsedTitle.includes(collapsedSubject)) {
    return 95;
  }

  // 2. Acronym & Alias Matching on word/phrase boundaries
  for (const [acronym, aliases] of Object.entries(SUBJECT_ACRONYMS)) {
    const subjectMatchesAcronym =
      subjectWords.includes(acronym) || aliases.some((a) => hasPhrase(normSubject, a));

    if (subjectMatchesAcronym) {
      const titleMatchesAcronym =
        titleTokens.includes(acronym) || aliases.some((a) => hasPhrase(normTitle, a));
      if (titleMatchesAcronym) {
        return 90;
      }
    }
  }

  // 3. Distinctive keyword gatekeeper (WHOLE WORD ONLY to prevent "ai" matching "khai", "giai", "tai")
  for (const dw of DISTINCTIVE_WORDS) {
    if (subjectWords.includes(dw) && !titleTokens.includes(dw)) {
      return 0;
    }
  }
  for (const dw of DISTINCTIVE_WORDS) {
    if (titleTokens.includes(dw) && !subjectWords.includes(dw)) {
      return 0;
    }
  }

  if (DISTINCTIVE_WORDS.some((dw) => subjectWords.includes(dw) && titleTokens.includes(dw))) {
    return 75;
  }

  // 4. Meaningful word token matching (deduplicated, WHOLE WORD ONLY)
  const uniqueSubjectWords = Array.from(
    new Set(subjectWords.filter((w) => w.length >= 3 && !STOP_WORDS.has(w)))
  );

  if (uniqueSubjectWords.length === 0) {
    return 0;
  }

  const matchedCount = uniqueSubjectWords.filter((w) => titleTokens.includes(w)).length;

  if (uniqueSubjectWords.length === 1) {
    return matchedCount === 1 ? 65 : 0;
  }

  const ratio = matchedCount / uniqueSubjectWords.length;
  if (matchedCount >= 2 && ratio >= 0.6) {
    return Math.round(50 + ratio * 20);
  }

  return 0;
}

/**
 * Check if a quiz specifically matches a subject from the student exam schedule.
 */
export function isQuizMatchingSubject(quiz: QuizItem, subject: string): boolean {
  return getSubjectMatchScore(quiz, subject) > 0;
}

function getDaysUntilExam(schedule: ScheduleItem): number {
  if (schedule.date) {
    const parts = schedule.date.split("/");
    if (parts.length === 3) {
      const day = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const year = parseInt(parts[2], 10);
      const examDate = new Date(year, month, day);
      if (!isNaN(examDate.getTime())) {
        const now = new Date();
        const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const diffDays = Math.ceil((examDate.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24));
        return diffDays;
      }
    }
  }
  if (schedule.countdownText) {
    const m = schedule.countdownText.match(/(\d+)/);
    if (m) return parseInt(m[1], 10);
  }
  return 99;
}

/**
 * Rank and annotate quizzes according to a student's exam schedules.
 * Ensures only real matches get highlighted with exam dates, prioritizing match quality and urgency.
 */
export function rankQuizzesBySchedule(
  quizzes: QuizItem[],
  schedules: ScheduleItem[]
): RecommendedQuiz[] {
  if (!schedules || schedules.length === 0) {
    return quizzes.map((q) => ({ ...q, isRecommended: false }));
  }

  const annotated: RecommendedQuiz[] = quizzes.map((quiz) => {
    let bestMatch: ScheduleItem | undefined = undefined;
    let maxPriority = 0;

    for (const schedule of schedules) {
      const matchScore = getSubjectMatchScore(quiz, schedule.subject);
      if (matchScore > 0) {
        let priority = matchScore;

        if (schedule.status === "today") {
          priority = 1000 + matchScore;
        } else if (schedule.status === "upcoming") {
          const daysUntil = getDaysUntilExam(schedule);
          const urgencyBonus = Math.max(0, 100 - Math.min(Math.max(daysUntil, 0), 100));
          priority = 500 + urgencyBonus + matchScore;
        } else {
          priority = 100 + matchScore;
        }

        if (priority > maxPriority) {
          maxPriority = priority;
          bestMatch = schedule;
        }
      }
    }

    if (bestMatch) {
      return {
        ...quiz,
        isRecommended: true,
        matchedSubject: bestMatch,
        recommendPriority: maxPriority,
      };
    }

    return {
      ...quiz,
      isRecommended: false,
      recommendPriority: 0,
    };
  });

  return annotated.sort((a, b) => {
    const diff = (b.recommendPriority || 0) - (a.recommendPriority || 0);
    if (diff !== 0) return diff;
    return b.id - a.id;
  });
}
