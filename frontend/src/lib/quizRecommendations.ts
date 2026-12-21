/**
 * Utility helper to match and score quizzes based on student exam schedules
 * and smart search queries (accent-insensitive + Vietnamese acronyms/abbreviations).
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
  created_at?: string | null;
  updated_at?: string | null;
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
  "lap", "trinh", "khai", "quat", "ve", "nhap", "cua", "cho", "voi", "trong"
]);

/**
 * Pure Vietnamese connector words stripped when computing core initials
 */
const CONNECTOR_WORDS = new Set([
  "ve", "va", "cua", "cac", "nhung", "trong", "cho", "voi", "tu", "tai", "den", "theo", "bang", "o", "la"
]);

/**
 * Common academic lead-in phrases stripped before computing core acronyms
 * e.g. "khai quat ve giai thuat song song" -> "giai thuat song song" -> "gtss"
 */
const ACADEMIC_LEAD_INS = [
  "khai quat", "nhap mon", "dai cuong", "co so", "nguyen ly", "ly thuyet",
  "tong quan", "chuyen de", "thuc hanh", "ung dung", "de cuong", "ngan hang",
  "cau hoi", "on tap", "bai tap"
];

/**
 * Common 3-letter Vietnamese words that should NOT be treated as generated acronyms
 * to avoid false positives (e.g. "tin", "hoc", "cho", "anh", "van", "mon", ...).
 */
const COMMON_3_LETTER_VI_WORDS = new Set([
  "anh", "ban", "bao", "bay", "bon", "cac", "cai", "cao", "cau", "chi",
  "cho", "chu", "con", "cua", "cung", "dau", "deu", "doi", "gia", "gio",
  "gui", "hai", "hay", "hoa", "hoc", "khi", "kho", "lam", "luu", "moi",
  "mon", "mot", "nam", "nay", "nha", "nhu", "noi", "pho", "qua", "sau",
  "sua", "tai", "tam", "tao", "ten", "the", "thi", "thu", "tim", "tin",
  "tot", "tri", "tru", "tuc", "van", "xem", "xoa", "cac", "nay", "mot"
]);

/**
 * Common University IT & General Acronyms <-> Full subject names
 */
const SUBJECT_ACRONYMS: Record<string, string[]> = {
  "dtdm": ["dien toan dam may", "cloud"],
  "qtm": ["quan tri mang"],
  "csdl": ["co so du lieu", "database"],
  "csdlhdt": ["co so du lieu huong doi tuong", "oodb"],
  "oodb": ["co so du lieu huong doi tuong", "csdl hdt", "csdlhdt"],
  "hdt": ["huong doi tuong"],
  "oop": ["huong doi tuong", "lap trinh huong doi tuong"],
  "cnpm": ["cong nghe phan mem"],
  "pttkht": ["phan tich thiet ke he thong"],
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
  "kqgtss": ["khai quat giai thuat song song", "khai quat ve giai thuat song song"],
  "pttc": ["phan tich tai chinh"],
  "hdkd": ["hoat dong kinh doanh"],
  "atbmtt": ["an toan bao mat thong tin"],
  "attt": ["an toan thong tin"],
  "ttnt": ["tri tue nhan tao"],
  "ctdl": ["cau truc du lieu"],
  "ctdlgt": ["cau truc du lieu va giai thuat", "cau truc du lieu giai thuat"],
  "xstk": ["xac suat thong ke"],
  "ktmt": ["kien truc may tinh"],
  "kskd": ["khoi su kinh doanh"],
  "ktt": ["ke toan thue"],
  "tmdt": ["thuong mai dien tu"],
  "ltm": ["lap trinh mang"],
  "hhtqd": ["he ho tro ra quyet dinh"],
};

/**
 * Highly distinctive technical keywords where presence in subject requires presence in title
 */
const DISTINCTIVE_WORDS = [
  "java", "python", "php", "cpp", "csharp", "linux", "cloud",
  "ai", "sql", "iot", "android", "flutter", "golang", "kotlin", "swift"
];

/**
 * Extract plausible Vietnamese acronyms (3+ chars) from a normalized phrase.
 * Examples:
 * - "khai quat ve giai thuat song song" -> { "kqvgtss", "kqgtss", "gtss", ... }
 * - "lap trinh thiet bi di dong" -> { "lttbdd", "ttbdd", "tbdd", ... }
 * - "ky thuat do hoa may tinh" -> { "ktdhmt", "dhmt", ... }
 */
export function extractVietnameseAcronyms(normalizedText: string): Set<string> {
  const acronyms = new Set<string>();
  if (!normalizedText) return acronyms;

  const words = normalizedText.split(" ").filter(Boolean);
  if (words.length < 3) return acronyms;

  const addIfValid = (abbr: string) => {
    if (abbr.length < 3 || abbr.length > 10) return;
    if (!/^[a-z0-9]+$/.test(abbr)) return;
    if (abbr.length === 3 && COMMON_3_LETTER_VI_WORDS.has(abbr)) return;
    acronyms.add(abbr);
  };

  // 1. Full initials of all words & without pure Vietnamese connectors
  addIfValid(words.map((w) => w[0]).join(""));

  const contentWords = words.filter((w) => !CONNECTOR_WORDS.has(w));
  if (contentWords.length >= 3) {
    addIfValid(contentWords.map((w) => w[0]).join(""));
  }

  // 2. Core initials after stripping common academic lead-ins (e.g. "khai quat")
  let corePhrase = contentWords.join(" ");
  for (const lead of ACADEMIC_LEAD_INS) {
    if (corePhrase.startsWith(lead + " ")) {
      corePhrase = corePhrase.slice(lead.length + 1).trim();
    }
  }
  const coreWords = corePhrase.split(" ").filter(Boolean);
  if (coreWords.length >= 3) {
    addIfValid(coreWords.map((w) => w[0]).join(""));
  }

  // 3. Contiguous sub-acronyms (length 3-6) from content words
  for (let start = 0; start < contentWords.length; start++) {
    for (let len = 3; len <= 6 && start + len <= contentWords.length; len++) {
      const slice = contentWords.slice(start, start + len);
      addIfValid(slice.map((w) => w[0]).join(""));
    }
  }

  return acronyms;
}

/**
 * Expand single-token candidate abbreviations from tokens array, including
 * joining adjacent short tokens (e.g. ["hd", "kd"] -> "hdkd", ["csdl", "hdt"] -> "csdlhdt").
 */
function extractCandidateAbbrTokens(tokens: string[]): string[] {
  const candidates = new Set<string>();
  for (const t of tokens) {
    if (t.length >= 3 && t.length <= 10 && /^[a-z]+$/.test(t)) {
      if (!(t.length === 3 && COMMON_3_LETTER_VI_WORDS.has(t))) {
        candidates.add(t);
      }
    }
  }
  for (let i = 0; i < tokens.length; i++) {
    let joined = tokens[i];
    for (let j = i + 1; j < Math.min(i + 3, tokens.length); j++) {
      if (tokens[j].length > 4 || tokens[i].length > 4) break;
      joined += tokens[j];
      if (joined.length >= 3 && joined.length <= 10 && /^[a-z]+$/.test(joined)) {
        candidates.add(joined);
      }
    }
  }
  return Array.from(candidates);
}

/**
 * Count how many meaningful words in `longWords` are matched by `shortTokens`,
 * either directly or via exact initials of a contiguous 2-6 word slice (e.g. "hd" -> "hoat dong").
 */
function countAbbrevExpandedCoverage(shortTokens: string[], longWords: string[]): number {
  const matchedIndices = new Set<number>();

  for (let i = 0; i < longWords.length; i++) {
    if (shortTokens.includes(longWords[i])) {
      matchedIndices.add(i);
    }
  }

  for (const tok of shortTokens) {
    if (tok.length < 2 || tok.length > 6 || !/^[a-z]+$/.test(tok)) continue;
    // Skip if token already directly matches a full word
    if (longWords.includes(tok)) continue;

    for (let start = 0; start <= longWords.length - tok.length; start++) {
      let matchesAll = true;
      for (let k = 0; k < tok.length; k++) {
        if (longWords[start + k][0] !== tok[k]) {
          matchesAll = false;
          break;
        }
      }
      if (matchesAll) {
        for (let k = 0; k < tok.length; k++) {
          matchedIndices.add(start + k);
        }
        break;
      }
    }
  }

  let meaningfulMatched = 0;
  for (const idx of matchedIndices) {
    const w = longWords[idx];
    if (w.length >= 3 && !STOP_WORDS.has(w)) {
      meaningfulMatched++;
    }
  }
  return meaningfulMatched;
}

/**
 * Score how well a quiz title matches an exam schedule subject (0 = no match).
 * Precision is critical: whole-word / whole-phrase matching & guarded acronym rules only.
 */
export function getSubjectMatchScore(quiz: QuizItem, subject: string): number {
  if (!subject || !quiz.title) return 0;

  const normSubject = normalizeVietnamese(subject);
  const normTitle = normalizeVietnamese(quiz.title);

  if (!normSubject || !normTitle) return 0;

  const subjectWords = normSubject.split(" ").filter(Boolean);
  const titleTokens = normTitle.split(" ").filter(Boolean);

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

  // 2. Dictionary Acronym & Alias Matching on word/phrase boundaries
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

  // 4. Automatic Bidirectional Vietnamese Acronym Matching
  //    e.g. "Khái quát về giải thuật song song" <-> "gtss", "Đề cương GTSS 2026"
  const subjectAcronyms = extractVietnameseAcronyms(normSubject);
  const titleAcronyms = extractVietnameseAcronyms(normTitle);
  const titleAbbrCandidates = extractCandidateAbbrTokens(titleTokens);
  const subjectAbbrCandidates = extractCandidateAbbrTokens(subjectWords);

  if (titleAbbrCandidates.some((c) => subjectAcronyms.has(c))) {
    return 88;
  }
  if (subjectAbbrCandidates.some((c) => titleAcronyms.has(c))) {
    return 88;
  }

  // 5. Meaningful word token matching + mixed abbreviation expansion
  //    e.g. "phân tích tài chính các hđ kd" <-> "Phân tích tài chính các hoạt động kinh doanh"
  const uniqueSubjectWords = Array.from(
    new Set(subjectWords.filter((w) => w.length >= 3 && !STOP_WORDS.has(w)))
  );

  if (uniqueSubjectWords.length === 0) {
    return 0;
  }

  const directMatchedCount = uniqueSubjectWords.filter((w) => titleTokens.includes(w)).length;
  const expandedMatchedCount = countAbbrevExpandedCoverage(titleTokens, subjectWords);
  const matchedCount = Math.max(directMatchedCount, expandedMatchedCount);

  if (uniqueSubjectWords.length === 1) {
    return matchedCount === 1 ? 65 : 0;
  }

  const ratio = matchedCount / uniqueSubjectWords.length;
  if (matchedCount >= 2 && ratio >= 0.6) {
    return Math.round(50 + Math.min(ratio, 1) * 20);
  }

  return 0;
}

/**
 * Check if a quiz specifically matches a subject from the student exam schedule.
 */
export function isQuizMatchingSubject(quiz: QuizItem, subject: string): boolean {
  return getSubjectMatchScore(quiz, subject) > 0;
}

/**
 * Smart search matcher used in quiz listing & my-quizzes pages.
 * Supports accent-insensitive search across title/description/category AND
 * bidirectional Vietnamese acronyms/abbreviations (e.g. "gtss" <-> "Khái quát giải thuật song song").
 */
export function isQuizMatchingSearch(quiz: QuizItem, query: string): boolean {
  const trimmed = (query || "").trim();
  if (!trimmed) return true;

  const normQuery = normalizeVietnamese(trimmed);
  if (!normQuery) return true;

  const normTitle = normalizeVietnamese(quiz.title || "");
  const normDesc = normalizeVietnamese(quiz.description || "");
  const normCat = normalizeVietnamese(quiz.category?.name || "");

  if (
    normTitle.includes(normQuery) ||
    normDesc.includes(normQuery) ||
    normCat.includes(normQuery)
  ) {
    return true;
  }

  return getSubjectMatchScore(quiz, trimmed) > 0;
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
