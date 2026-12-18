import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import api from '@/lib/axios';

interface Option {
    id: number;
    option_text: string;
    order: number;
    is_correct?: boolean | number;
}

interface Question {
    id: number;
    question_text: string;
    type: string;
    options: Option[];
    question_image?: string | null;
    explanation?: string;
}

interface QuizMetaInfo {
    id: number;
    title: string;
    category?: string | null;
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
    
    startQuiz: (quizId: number, mode: string, unlimited?: boolean, shuffleQuestions?: boolean, shuffleOptions?: boolean, fresh?: boolean, questionLimit?: number) => Promise<any>;
    retryWrong: (oldAttemptId: number) => Promise<any>;
    clearWrongAnswers: () => Promise<void>;
    resumeQuiz: (attemptId: number) => Promise<void>;
    selectAnswer: (questionId: number, optionId: number) => Promise<void>;
    submitQuiz: () => Promise<any>;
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

            startQuiz: async (quizId, mode, unlimited = false, shuffleQuestions = false, shuffleOptions = false, fresh = true, questionLimit?: number) => {
                // Luôn dọn dẹp state trước khi bắt đầu bài mới để không bị dính câu trả lời của phiên trước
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

                const { data } = await api.post('/attempts/start', { 
                    quiz_id: quizId, 
                    mode, 
                    unlimited,
                    fresh: true,
                    question_limit: questionLimit && questionLimit > 0 ? questionLimit : undefined
                });

                if (data.success) {
                    let questions = [...data.data.questions];
                    
                    // Sắp xếp thứ tự câu hỏi
                    if (shuffleQuestions) {
                        for (let i = questions.length - 1; i > 0; i--) {
                            const j = Math.floor(Math.random() * (i + 1));
                            [questions[i], questions[j]] = [questions[j], questions[i]];
                        }
                    } else {
                        // Đảm bảo tuyệt đối: Nếu không bật đảo câu, giữ nguyên 100% thứ tự gốc theo order và id
                        questions.sort((a, b) => {
                            const orderA = a.order !== undefined && a.order !== null ? Number(a.order) : null;
                            const orderB = b.order !== undefined && b.order !== null ? Number(b.order) : null;
                            if (orderA !== null && orderB !== null && orderA !== orderB) {
                                return orderA - orderB;
                            }
                            return (Number(a.id) || 0) - (Number(b.id) || 0);
                        });
                    }
                    
                    // Sắp xếp thứ tự đáp án
                    if (shuffleOptions) {
                        questions = questions.map(q => {
                            const options = [...(q.options || [])];
                            for (let i = options.length - 1; i > 0; i--) {
                                const j = Math.floor(Math.random() * (i + 1));
                                [options[i], options[j]] = [options[j], options[i]];
                            }
                            return { ...q, options };
                        });
                    } else {
                        // Giữ nguyên thứ tự đáp án gốc A, B, C, D khi không bật đảo đáp án
                        questions = questions.map(q => {
                            const options = [...(q.options || [])];
                            options.sort((a, b) => {
                                const orderA = a.order !== undefined && a.order !== null ? Number(a.order) : null;
                                const orderB = b.order !== undefined && b.order !== null ? Number(b.order) : null;
                                if (orderA !== null && orderB !== null && orderA !== orderB) {
                                    return orderA - orderB;
                                }
                                return (Number(a.id) || 0) - (Number(b.id) || 0);
                            });
                            return { ...q, options };
                        });
                    }

                    const hasRemaining = data.data.remaining_time !== null && data.data.remaining_time !== undefined;
                    const rem = hasRemaining ? Math.max(0, Math.floor(Number(data.data.remaining_time))) : null;
                    const elap = Math.max(0, Math.floor(Number(data.data.elapsed_time || 0)));

                    set({
                        attemptId: data.data.attempt_id,
                        quizInfo: data.data.quiz ?? null,
                        questions: questions,
                        remainingTime: rem,
                        elapsedTime: elap,
                        deadlineAt: rem !== null ? Date.now() + rem * 1000 : null,
                        startedAtMs: rem === null ? Date.now() - elap * 1000 : null,
                        answers: data.data.answers ? { ...data.data.answers } : {},
                        status: 'doing',
                        isPractice: data.data.mode === 'practice',
                    });
                    return data.data;
                }
                return null;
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
                            answers: data.data.answers ? { ...data.data.answers } : {}
                        });
                    }
                } catch (error) {
                    console.error("Lỗi khi xóa đáp án sai:", error);
                    throw error;
                }
            },

            selectAnswer: async (questionId, optionId) => {
                const { attemptId, status } = get();
                if (status !== 'doing' || !attemptId) return;

                // Optimistic update UI
                set((state) => ({
                    answers: { ...state.answers, [questionId]: optionId }
                }));

                // Send to backend
                try {
                    await api.post(`/attempts/${attemptId}/answer`, {
                        question_id: questionId,
                        option_id: optionId
                    });
                } catch (e) {
                    // Nếu lỗi có thể rollback state, nhưng tạm thời để đơn giản
                    console.error("Lỗi lưu đáp án", e);
                }
            },

            submitQuiz: async () => {
                const { attemptId, status } = get();
                if (status !== 'doing' || !attemptId) return null;

                // Chuyển sang trạng thái submitted ngay lập tức để chặn double click và timer tick đồng thời
                set({ status: 'submitted' });

                try {
                    const { data } = await api.post(`/attempts/${attemptId}/submit`);
                    if (data.success) {
                        const result = data.data;
                        // Nộp bài thành công: Kết thúc dứt điểm phiên làm bài, giải phóng toàn bộ state và storage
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
                } catch (e: any) {
                    // Nếu lỗi, khôi phục trạng thái 'doing' để người dùng có thể bấm thử lại
                    set({ status: 'doing' });
                    console.error("Lỗi nộp bài", e);
                    throw new Error(e.response?.data?.message || e.message || "Lỗi nộp bài");
                }
            },

            tick: () => {
                const { remainingTime, elapsedTime, deadlineAt, startedAtMs, status } = get();
                if (status !== 'doing') return;

                if (remainingTime !== null) {
                    const newTime = deadlineAt !== null
                        ? Math.max(0, Math.ceil((deadlineAt - Date.now()) / 1000))
                        : Math.max(0, remainingTime - 1);
                    set({ remainingTime: newTime });
                } else {
                    const newElapsed = startedAtMs !== null
                        ? Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000))
                        : elapsedTime + 1;
                    set({ elapsedTime: newElapsed });
                }
            },

            clearQuiz: () => {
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
            }
        }),
        {
            name: 'quiz-storage',
            partialize: (state) => ({ 
                attemptId: state.attemptId, 
                quizInfo: state.quizInfo,
                answers: state.answers, 
                status: state.status,
                remainingTime: state.remainingTime,
                elapsedTime: state.elapsedTime,
                deadlineAt: state.deadlineAt,
                startedAtMs: state.startedAtMs,
                questions: state.questions,
                isPractice: state.isPractice
            }),
        }
    )
);
