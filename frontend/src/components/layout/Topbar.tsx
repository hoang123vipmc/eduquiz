"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/authStore";
import { useTheme } from "next-themes";
import { Search, X, Menu, Sun, Moon } from "lucide-react";
import { NotificationDropdown } from "./NotificationDropdown";
import { ExamClockCountdown } from "@/components/common/ExamClockCountdown";

interface TopbarProps {
  onOpenMobile?: () => void;
}

export function Topbar({ onOpenMobile }: TopbarProps) {
  const { user } = useAuthStore();
  const router = useRouter();
  const { setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        target?.isContentEditable
      ) {
        return;
      }
      if (searchInputRef.current && searchInputRef.current.offsetParent !== null) {
        e.preventDefault();
        searchInputRef.current.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchTerm.trim()) {
      router.push(`/dashboard/quizzes?search=${encodeURIComponent(searchTerm.trim())}`);
    } else {
      router.push("/dashboard/quizzes");
    }
  };

  return (
    <header className="h-14 bg-background/95 backdrop-blur-xs border-b border-border sticky top-0 z-30 px-3 sm:px-6 flex items-center justify-between gap-3 sm:gap-6 shrink-0">
      {/* Mobile Hamburger & Brand */}
      <div className="flex items-center gap-2 sm:hidden shrink-0">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label="Mở menu"
          className="p-1.5 -ml-1 text-muted-foreground hover:text-foreground rounded-lg hover:bg-secondary transition-colors duration-200 cursor-pointer"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>
        <Link
          href="/dashboard"
          className="flex items-center gap-2 font-semibold text-foreground cursor-pointer"
        >
          <img
            src="/icon.svg"
            alt="OpenQuiz"
            width={24}
            height={24}
            className="w-6 h-6 shrink-0"
          />
          <span className="text-sm tracking-tight font-semibold text-foreground">
            OpenQuiz
          </span>
        </Link>
      </div>

      {/* Command Search Bar */}
      <div className="flex-1 max-w-xl min-w-0">
        <form onSubmit={handleSearch} className="relative hidden sm:block w-full" role="search">
          <div className="flex items-center h-9 w-full rounded-xl bg-secondary/60 hover:bg-secondary focus-within:bg-card focus-within:ring-2 focus-within:ring-primary/20 border border-border focus-within:border-primary px-3 transition-colors duration-200 gap-2.5">
            <Search className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm kiếm đề thi, môn học, ngân hàng câu hỏi..."
              aria-label="Tìm kiếm đề thi"
              className="w-full min-w-0 bg-transparent text-xs sm:text-[13px] text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
            {searchTerm ? (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                aria-label="Xóa tìm kiếm"
                className="p-0.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors duration-200 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className="hidden md:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground bg-card border border-border rounded-md shrink-0"
              >
                /
              </kbd>
            )}
          </div>
        </form>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          type="button"
          onClick={() => router.push("/dashboard/quizzes")}
          aria-label="Tìm kiếm đề thi"
          className="sm:hidden p-1.5 text-muted-foreground hover:text-foreground rounded-lg hover:bg-secondary transition-colors duration-200 cursor-pointer"
        >
          <Search className="w-4 h-4" aria-hidden="true" />
        </button>

        <ExamClockCountdown variant="topbar" />

        {mounted && (
          <button
            type="button"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            aria-label="Chuyển đổi giao diện sáng/tối"
            title={
              resolvedTheme === "dark"
                ? "Chuyển sang giao diện sáng"
                : "Chuyển sang giao diện tối"
            }
            className="p-2 text-muted-foreground hover:text-foreground rounded-xl hover:bg-secondary transition-colors duration-200 cursor-pointer"
          >
            {resolvedTheme === "dark" ? (
              <Sun className="w-4 h-4 text-foreground" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4 text-foreground" aria-hidden="true" />
            )}
          </button>
        )}

        <NotificationDropdown />

        <div className="h-4 w-px bg-border mx-1 hidden sm:block" aria-hidden="true" />

        <Link
          href="/dashboard/settings"
          className="flex items-center gap-2 py-1 px-1.5 rounded-xl hover:bg-secondary transition-colors duration-200 cursor-pointer group min-w-0"
          title="Tài khoản cá nhân"
        >
          <div className="hidden md:flex flex-col items-end max-w-[140px] min-w-0">
            <span className="text-xs font-medium text-foreground group-hover:text-primary transition-colors duration-200 leading-tight truncate w-full text-right">
              {user?.name || "Học viên"}
            </span>
            <span className="text-[10px] text-muted-foreground leading-tight truncate">
              {user?.role === "admin" ? "Quản trị viên" : "Học viên"}
            </span>
          </div>
          <div className="relative w-7 h-7 rounded-full overflow-hidden border border-border shrink-0 bg-secondary">
            <img
              src={user?.avatar || "/images/avatar-student.jpg"}
              alt={user?.name || "Avatar"}
              width={28}
              height={28}
              className="w-full h-full object-cover"
            />
          </div>
        </Link>
      </div>
    </header>
  );
}
