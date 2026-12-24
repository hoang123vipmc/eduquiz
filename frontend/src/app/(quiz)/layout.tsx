"use client";

import React, { useEffect } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/store/authStore";
import { useQuizStore } from "@/store/quizStore";

const StudyMusicPlayer = dynamic(
  () => import("@/components/quiz/StudyMusicPlayer").then((mod) => mod.StudyMusicPlayer),
  { ssr: false }
);

const ExamClockCountdown = dynamic(
  () => import("@/components/common/ExamClockCountdown").then((mod) => mod.ExamClockCountdown),
  { ssr: false }
);

export default function QuizLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isAuthenticated, checkAuth } = useAuthStore();
  const isPractice = useQuizStore((s) => s.isPractice);
  const status = useQuizStore((s) => s.status);
  const router = useRouter();
  const pathname = usePathname();
  const [mounted, setMounted] = React.useState(false);

  useEffect(() => {
    setMounted(true);
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    if (mounted && !isAuthenticated && !localStorage.getItem('auth_token')) {
      const currentUrl = typeof window !== 'undefined' ? window.location.pathname + window.location.search : '';
      if (typeof window !== 'undefined' && currentUrl) {
        sessionStorage.setItem('auth_redirect', currentUrl);
      }
      const redirectParam = currentUrl ? `?redirect=${encodeURIComponent(currentUrl)}` : '';
      router.push(`/login${redirectParam}`);
    }
  }, [isAuthenticated, router, mounted]);

  if (!mounted) return null;
  if (!isAuthenticated && !localStorage.getItem('auth_token')) return null;

  const showStudyMusic = Boolean(pathname?.startsWith("/play/") && isPractice && status === "doing");

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Không có sidebar/topbar chuẩn để focus vào việc làm bài */}
      {children}
      {showStudyMusic && <StudyMusicPlayer />}
      {showStudyMusic && <ExamClockCountdown variant="floating" />}
    </div>
  );
}
