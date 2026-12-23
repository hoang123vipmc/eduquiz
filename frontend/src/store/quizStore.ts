import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import api from '@/lib/axios';

interface Option {
    id: number;
    option_text: string;
    order?: number;
    is_correct?: boolean | number;
}

interface Question {
    id: number;
    question_text: string;
    type: string;
    order?: number;
    options: Option[];
    question_image?: string | null;
    explanation?: string;
}

interface QuizMetaInfo {
    id: number;
    title: string;
    category?: string | null;
    updated_at?: string | null;
}

interface StartQuizResult {
    attempt_id: number;
    mode: string;
    remaining_time: number | null;
    elapsed_time?: number;
    quiz?: QuizMetaInfo | null;
    answers?: Record<number, number>;
    total_questions?: number;
    questions: Question[];
}

interface PracticeCacheEntry {
    updatedAt: string | null;
    quiz: QuizMetaInfo | null;
    questions: Question[];
    cachedAt: number;
}

const PRACTICE_CACHE_PREFIX = 'openquiz_practice_cache_v1_';
const PRACTICE_CACHE_TTL_MS = 2 * 60 * 60 * 1000; // 2h when updated_at matches
const PRACTICE_CACHE_FALLBACK_TTL_MS = 5 * 60 * 1000; // 5m when expectedUpdatedAt is unknown
const PENDING_START_TTL_MS = 15_000;

let pendingStart: {
    key: string;
    promise: Promise<StartQuizResult | null>;
    createdAt: number;
} | null = null;

// Buffers clicks made during optimistic 0ms practice render before attempt_id arrives.
let queuedAnswers = new Map<number, number>();

export function buildStartKey(
    quizId: number,
    mode: string,
    unlimited: boolean,
    shuffleQuestions: boolean,
    shuffleOptions: boolean,
    questionLimit?: number
): string {
    return `${quizId}:${mode}:${unlimited ? 1 : 0}:${shuffleQuestions ? 1 : 0}:${shuffleOptions ? 1 : 0}:${questionLimit || 0}`;
}

export function isPracticeCacheFresh(
    entry: Pick<PracticeCacheEntry, 'updatedAt' | 'cachedAt'> | null,
    expectedUpdatedAt: string | null | undefined,
    nowMs: number = Date.now()
): boolean {
    if (!entry) return false;
    const age = nowMs - entry.cachedAt;
    if (age < 0 || age > PRACTICE_CACHE_TTL_MS) return false;
    if (expectedUpdatedAt) {
        return entry.updatedAt === expectedUpdatedAt;
    }
    return age <= PRACTICE_CACHE_FALLBACK_TTL_MS;
}

function readPracticeCache(
    quizId: number,
    expectedUpdatedAt?: string | null
): PracticeCacheEntry | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw = sessionStorage.getItem(`${PRACTICE_CACHE_PREFIX}${quizId}`);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as PracticeCacheEntry;
        if (!Array.isArray(parsed?.questions) || parsed.questions.length === 0) return null;
        if (!isPracticeCacheFresh(parsed, expectedUpdatedAt)) return null;
        return parsed;
    } catch {
        return null;
    }
}

function writePracticeCache(
    quizId: number,
    updatedAt: string | null,
    quiz: QuizMetaInfo | null,
    questions: Question[]
): void {
    if (typeof window === 'undefined' || !questions.length) return;
    try {
        const entry: PracticeCacheEntry = {
            updatedAt,
            quiz,
            questions,
            cachedAt: Date.now(),
        };
        sessionStorage.setItem(`${PRACTICE_CACHE_PREFIX}${quizId}`, JSON.stringify(entry));
    } catch {
        // Ignore sessionStorage quota errors for very large quizzes.
    }
}

function shuffleInPlace<T>(items: T[]): T[] {
    for (let i = items.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
}

function compareByOrderThenId(a: { order?: number | null; id?: number }, b: { order?: number | null; id?: number }): number {
    const orderA = a.order !== undefined && a.order !== null ? Number(a.order) : null;
    const orderB = b.order !== undefined && b.order !== null ? Number(b.order) : null;
    if (orderA !== null && orderB !== null && orderA !== orderB) {
        return orderA - orderB;
    }
    return (Number(a.id) || 0) - (Number(b.id) || 0);
}

export function orderQuestionsAndOptions(
    rawQuestions: Question[],
    shuffleQuestions: boolean,
    shuffleOptions: boolean
): Question[] {
    const questions = [...rawQuestions];
    if (shuffleQuestions) {
        shuffleInPlace(questions);
    } else {
        questions.sort(compareByOrderThenId);
    }

    return questions.map((q) => {
        const options = [...(q.options || [])];
        if (shuffleOptions) {
            shuffleInPlace(options);
        } else {
            options.sort(compareByOrderThenId);
        }
        return { ...q, options };
    });
}

interface QuizState {
    attemptId: number | null;
    quizInfo: QuizMetaInfo | null;
    questions: Question[];
    answers: Record<number, number>; // question_id -> option_id
    remainingTime: number | null;
    elapsedTime: number;
    deadlineAt: number | null;
    startedAtMs: number | null;
    status: 'idle' | 'doing' | 'submitted';
    isPractice: boolean;

    startQuiz: (
        quizId: number,
        mode: string,
        unlimited?: boolean,
        shuffleQuestions?: boolean,
        shuffleOptions?: boolean,
        fresh?: boolean,
        questionLimit?: number,
        expectedUpdatedAt?: string | null
    ) => Promise<StartQuizResult | null>;
    prefetchStartQuiz: (
        quizId: number,
        mode: string,
        unlimited?: boolean,
        shuffleQuestions?: boolean,
        shuffleOptions?: boolean,
        questionLimit?: number,
        expectedUpdatedAt?: string | null
    ) => void;
    retryWrong: (oldAttemptId: number) => Promise<unknown>;
    clearWrongAnswers: () => Promise<void>;
    resumeQuiz: (attemptId: number) => Promise<void>;
    selectAnswer: (questionId: number, optionId: number) => Promise<void>;
    submitQuiz: () => Promise<{ id: number; [key: string]: unknown } | null>;
    tick: () => void;
    clearQuiz: () => void;
}

export const useQuizStore = create<QuizState>()(
    persist(
        (set, get) => ({
            attemptId: null,
            quizInfo: null,
            questions: [],
            answers: {},
            remainingTime: null,
            elapsedTime: 0,
            deadlineAt: null,
            startedAtMs: null,
            status: 'idle',
            isPractice: false,

            startQuiz: async (
                quizId,
                mode,
                unlimited = false,
                shuffleQuestions = false,
                shuffleOptions = false,
                fresh = true,
                questionLimit?: number,
                expectedUpdatedAt?: string | null
            ) => {
                const limit = questionLimit && questionLimit > 0 ? questionLimit : 0;
                const key = buildStartKey(quizId, mode, unlimited, shuffleQuestions, shuffleOptions, limit);

                if (pendingStart && pendingStart.key === key && Date.now() - pendingStart.createdAt < PENDING_START_TTL_MS) {
                    return pendingStart.promise;
                }

                queuedAnswers = new Map<number, number>();
                const canUsePracticeCache = mode === 'practice' && limit === 0;
                const cached = canUsePracticeCache ? readPracticeCache(quizId, expectedUpdatedAt) : null;

                if (cached) {
                    set({
                        attemptId: null,
                        quizInfo: cached.quiz,
                        questions: orderQuestionsAndOptions(cached.questions, shuffleQuestions, shuffleOptions),
                        answers: {},
                        remainingTime: null,
                        elapsedTime: 0,
                        deadlineAt: null,
                        startedAtMs: Date.now(),
                        status: 'doing',
                        isPractice: true,
                    });
                } else {
                    // Clean previous attempt state so old answers never leak into a new run.
                    set({
                        attemptId: null,
                        quizInfo: null,
                        questions: [],
                        answers: {},
                        remainingTime: null,
                        elapsedTime: 0,
                        deadlineAt: null,
                        startedAtMs: null,
                        status: 'doing',
                        isPractice: mode === 'practice',
                    });
                }

                const thisPromise: Promise<StartQuizResult | null> = api
                    .post('/attempts/start', {
                        quiz_id: quizId,
                        mode,
                        unlimited,
                        fresh: fresh ?? true,
                        question_limit: limit > 0 ? limit : undefined,
                    })
                    .then(({ data }) => {
                        if (!data?.success) return null;
                        const payload = data.data as StartQuizResult;
                        const serverUpdatedAt = payload.quiz?.updated_at ?? null;

                        if (payload.mode === 'practice' && limit === 0) {
                            writePracticeCache(quizId, serverUpdatedAt, payload.quiz ?? null, payload.questions);
                        }

                        const keepOptimisticQuestions = Boolean(
                            cached &&
                            cached.updatedAt === serverUpdatedAt &&
                            cached.questions.length === payload.questions.length
                        );

                        const currentState = get();
                        const finalQuestions = keepOptimisticQuestions && currentState.questions.length > 0
                            ? currentState.questions
                            : orderQuestionsAndOptions(payload.questions, shuffleQuestions, shuffleOptions);

                        const mergedAnswers: Record<number, number> = {
                            ...(payload.answers ? { ...payload.answers } : {}),
                            ...(cached ? currentState.answers : {}),
                        };

                        const hasRemaining = payload.remaining_time !== null && payload.remaining_time !== undefined;
                        const rem = hasRemaining ? Math.max(0, Math.floor(Number(payload.remaining_time))) : null;
                        const elap = Math.max(0, Math.floor(Number(payload.elapsed_time || 0)));

                        set({
                            attemptId: payload.attempt_id,
                            quizInfo: payload.quiz ?? null,
                            questions: finalQuestions,
                            remainingTime: rem,
                            elapsedTime: elap,
                            deadlineAt: rem !== null ? Date.now() + rem * 1000 : null,
                            startedAtMs: rem === null ? (currentState.startedAtMs ?? Date.now() - elap * 1000) : null,
                            answers: mergedAnswers,
                            status: 'doing',
                            isPractice: payload.mode === 'practice',
                        });

                        // Flush answers selected during the optimistic window before attempt_id arrived.
                        if (queuedAnswers.size > 0) {
                            const toFlush = Array.from(queuedAnswers.entries());
                            queuedAnswers.clear();
                            for (const [qId, optId] of toFlush) {
                                api.post(`/attempts/${payload.attempt_id}/answer`, {
                                    question_id: qId,
                                    option_id: optId,
                                }).catch((err) => {
                                    console.error('Lỗi đồng bộ đáp án tạm', err);
                                });
                            }
                        }

                        return payload;
                    })
                    .finally(() => {
                        if (pendingStart?.promise === thisPromise) {
                            pendingStart = null;
                        }
                    });

                pendingStart = {
                    key,
                    promise: thisPromise,
                    createdAt: Date.now(),
                };

                return thisPromise;
            },

            prefetchStartQuiz: (
                quizId,
                mode,
                unlimited = false,
                shuffleQuestions = false,
                shuffleOptions = false,
                questionLimit?: number,
                expectedUpdatedAt?: string | null
            ) => {
                // Start the request immediately while route transition begins; swallow here since play page awaits the shared promise.
                get()
                    .startQuiz(
                        quizId,
                        mode,
                        unlimited,
                        shuffleQuestions,
                        shuffleOptions,
                        true,
                        questionLimit,
                        expectedUpdatedAt
                    )
                    .catch(() => {});
            },

            resumeQuiz: async (attemptId) => {
                const { data } = await api.get(`/attempts/${attemptId}/resume`);
                if (data.success) {
                    const hasRemaining = data.data.remaining_time !== null && data.data.remaining_time !== undefined;
                    const rem = hasRemaining ? Math.max(0, Math.floor(Number(data.data.remaining_time))) : null;
                    const elap = Math.max(0, Math.floor(Number(data.data.elapsed_time || 0)));

                    set({
                        attemptId: data.data.attempt_id,
                        quizInfo: data.data.quiz ?? null,
                        remainingTime: rem,
                        elapsedTime: elap,
                        deadlineAt: rem !== null ? Date.now() + rem * 1000 : null,
                        startedAtMs: rem === null ? Date.now() - elap * 1000 : null,
                        answers: data.data.answers,
                        status: 'doing',
                        isPractice: data.data.mode === 'practice',
                    });
                }
            },

            retryWrong: async (oldAttemptId: number) => {
                const { data } = await api.post(`/attempts/${oldAttemptId}/retry-wrong`);
                if (data.success) {
                    const hasRemaining = data.data.remaining_time !== null && data.data.remaining_time !== undefined;
                    const rem = hasRemaining ? Math.max(0, Math.floor(Number(data.data.remaining_time))) : null;
                    const elap = Math.max(0, Math.floor(Number(data.data.elapsed_time || 0)));

                    set({
                        attemptId: data.data.attempt_id,
                        quizInfo: data.data.quiz ?? null,
                        status: 'doing',
                        questions: data.data.questions || [],
                        answers: data.data.answers ? { ...data.data.answers } : {},
                        remainingTime: rem,
                        elapsedTime: elap,
                        deadlineAt: rem !== null ? Date.now() + rem * 1000 : null,
                        startedAtMs: rem === null ? Date.now() - elap * 1000 : null,
                        isPractice: data.data.mode === 'practice',
                    });
                    return data.data;
                }
                return null;
            },

            clearWrongAnswers: async () => {
                const { attemptId, status } = get();
                if (status !== 'doing' || !attemptId) return;

                try {
                    const { data } = await api.post(`/attempts/${attemptId}/clear-wrong`);
                    if (data.success) {
                        set({
                            answers: data.data.answers ? { ...data.data.answers } : {},
                        });
                    }
                } catch (error) {
                    console.error('Lỗi khi xóa đáp án sai:', error);
                    throw error;
                }
            },

            selectAnswer: async (questionId, optionId) => {
                const { attemptId, status } = get();
                if (status !== 'doing') return;

                set((state) => ({
                    answers: { ...state.answers, [questionId]: optionId },
                }));

                if (!attemptId) {
                    queuedAnswers.set(questionId, optionId);
                    return;
                }

                try {
                    await api.post(`/attempts/${attemptId}/answer`, {
                        question_id: questionId,
                        option_id: optionId,
                    });
                } catch (e) {
                    console.error('Lỗi lưu đáp án', e);
                }
            },

            submitQuiz: async () => {
                if (!get().attemptId && pendingStart) {
                    try {
                        await pendingStart.promise;
                    } catch {
                        return null;
                    }
                }

                const { attemptId, status } = get();
                if (status !== 'doing' || !attemptId) return null;

                set({ status: 'submitted' });

                try {
                    const { data } = await api.post(`/attempts/${attemptId}/submit`);
                    if (data.success) {
                        const result = data.data as { id: number; [key: string]: unknown };
                        set({
                            attemptId: null,
                            quizInfo: null,
                            questions: [],
                            answers: {},
                            remainingTime: null,
                            elapsedTime: 0,
                            deadlineAt: null,
                            startedAtMs: null,
                            status: 'idle',
                            isPractice: false,
                        });
                        return result;
                    }
                    return null;
                } catch (e: unknown) {
                    set({ status: 'doing' });
                    console.error('Lỗi nộp bài', e);
                    const errObj = e as { response?: { data?: { message?: string } }; message?: string };
                    throw new Error(errObj.response?.data?.message || errObj.message || 'Lỗi nộp bài');
                }
            },

            tick: () => {
                const { remainingTime, elapsedTime, deadlineAt, startedAtMs, status } = get();
                if (status !== 'doing') return;

                if (deadlineAt !== null || remainingTime !== null) {
                    const newTime =
                        deadlineAt !== null
                            ? Math.max(0, Math.ceil((deadlineAt - Date.now()) / 1000))
                            : Math.max(0, (remainingTime ?? 0) - 1);
                    set({ remainingTime: newTime });
                } else {
                    const newElapsed =
                        startedAtMs !== null
                            ? Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000))
                            : elapsedTime + 1;
                    set({ elapsedTime: newElapsed });
                }
            },

            clearQuiz: () => {
                queuedAnswers.clear();
                set({
                    attemptId: null,
                    quizInfo: null,
                    questions: [],
                    answers: {},
                    remainingTime: null,
                    elapsedTime: 0,
                    deadlineAt: null,
                    startedAtMs: null,
                    status: 'idle',
                    isPractice: false,
                });
            },
        }),
        {
            name: 'quiz-storage',
            // Omit remainingTime/elapsedTime so tick() never serializes 300+ questions to localStorage every second.
            partialize: (state) => ({
                attemptId: state.attemptId,
                quizInfo: state.quizInfo,
                answers: state.answers,
                status: state.status,
                deadlineAt: state.deadlineAt,
                startedAtMs: state.startedAtMs,
                questions: state.questions,
                isPractice: state.isPractice,
            }),
        }
    )
);
