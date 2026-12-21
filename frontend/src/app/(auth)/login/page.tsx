"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuthStore } from "@/store/authStore";
import axios from "axios";
import api from "@/lib/axios";
import { getSafeRedirectPath } from "@/lib/safeRedirect";
import { Sparkles } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const login = useAuthStore((state) => state.login);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showForgotNote, setShowForgotNote] = useState(false);
  const [redirectUrl, setRedirectUrl] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const rawRedirect = params.get("redirect") || sessionStorage.getItem("auth_redirect");
      if (rawRedirect) {
        const safeRedirect = getSafeRedirectPath(rawRedirect, "");
        if (safeRedirect) {
          setRedirectUrl(safeRedirect);
          sessionStorage.setItem("auth_redirect", safeRedirect);
        } else {
          sessionStorage.removeItem("auth_redirect");
        }
      }
      const err = params.get("error");
      if (err) {
        if (err === "banned") {
          setError("Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.");
        } else {
          setError("Lỗi đăng nhập Google: " + decodeURIComponent(err));
        }
      }
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const { data } = await api.post("/auth/login", { email, password });
      if (data.success) {
        login(data.data.token, data.data.user);
        const target = getSafeRedirectPath(
          redirectUrl || sessionStorage.getItem("auth_redirect"),
          "/dashboard"
        );
        sessionStorage.removeItem("auth_redirect");
        router.push(target);
      }
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        const resData = err.response?.data as
          | { errors?: Record<string, string[]>; message?: string }
          | undefined;
        if (resData?.errors) {
          const firstErrorKey = Object.keys(resData.errors)[0];
          setError(resData.errors[firstErrorKey][0]);
        } else if (resData?.message) {
          setError(resData.message);
        } else if (err.message) {
          setError(`Lỗi kết nối: ${err.message}. Vui lòng kiểm tra lại cấu hình API.`);
        } else {
          setError("Đăng nhập thất bại. Vui lòng kiểm tra lại email hoặc mật khẩu.");
        }
      } else if (err instanceof Error) {
        setError(`Lỗi kết nối: ${err.message}. Vui lòng kiểm tra lại cấu hình API.`);
      } else {
        setError("Đăng nhập thất bại. Vui lòng kiểm tra lại email hoặc mật khẩu.");
      }
    } finally {
      setLoading(false);
    }
  };

  const loginWithGoogle = async () => {
    try {
      if (redirectUrl) {
        sessionStorage.setItem("auth_redirect", redirectUrl);
      }
      setLoading(true);
      const { data } = await api.get("/auth/redirect/google");
      if (data && data.url) {
        window.location.href = data.url;
        return;
      }
    } catch (e) {
      console.warn("Direct redirect fallback", e);
    }
    window.location.href = `${
      process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1"
    }/auth/redirect/google`;
  };

  return (
    <div className="w-full max-w-[380px] space-y-6 z-10 animate-in fade-in duration-200">
      <div>
        {/* Mobile Brand Logo */}
        <Link href="/" className="md:hidden inline-flex items-center gap-2 mb-6">
          <img
            src="/icon.svg"
            alt="OpenQuiz"
            width={28}
            height={28}
            className="w-7 h-7 shrink-0"
          />
          <span className="font-semibold text-lg tracking-tight text-foreground">
            OpenQuiz
          </span>
        </Link>

        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
          Đăng nhập tài khoản
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground mt-1.5 leading-relaxed">
          Nhập thông tin tài khoản để tiếp tục ôn luyện và tra cứu lịch thi.
        </p>
      </div>

      {redirectUrl && (
        <div className="p-3.5 rounded-xl bg-primary/10 border border-primary/20 flex items-start gap-2.5 text-left">
          <Sparkles className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs font-semibold text-foreground">Lời mời vào phòng thi</p>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Đăng nhập để hệ thống đưa bạn vào thẳng bài thi được chia sẻ.
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" aria-busy={loading}>
        {error && (
          <div
            role="alert"
            className="p-3 text-xs text-red-700 dark:text-red-300 bg-destructive/10 rounded-xl border border-destructive/25 font-medium"
          >
            {error}
          </div>
        )}

        <div className="space-y-3.5">
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="block text-xs font-medium text-foreground">
              Địa chỉ Email
            </label>
            <Input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              required
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="login-password" className="block text-xs font-medium text-foreground">
                Mật khẩu
              </label>
              <button
                type="button"
                onClick={() => setShowForgotNote((v) => !v)}
                aria-expanded={showForgotNote}
                className="text-xs text-primary hover:underline font-medium cursor-pointer whitespace-nowrap"
              >
                Quên mật khẩu?
              </button>
            </div>
            <Input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
            />
            {showForgotNote && (
              <p className="p-3 rounded-xl bg-secondary/60 border border-border text-xs text-muted-foreground leading-relaxed">
                Để đặt lại mật khẩu, vui lòng đăng nhập bằng Google hoặc liên hệ{" "}
                <a
                  href="mailto:contact.openquiz@gmail.com"
                  className="text-primary font-medium hover:underline"
                >
                  contact.openquiz@gmail.com
                </a>
                .
              </p>
            )}
          </div>
        </div>

        <Button
          type="submit"
          className="w-full h-10 text-xs sm:text-sm font-semibold"
          disabled={loading}
        >
          {loading ? "Đang xác thực..." : "Đăng nhập"}
        </Button>

        <div className="relative my-4">
          <div className="absolute inset-0 flex items-center" aria-hidden="true">
            <div className="w-full border-t border-border"></div>
          </div>
          <div className="relative flex justify-center text-[11px] font-mono text-muted-foreground uppercase">
            <span className="px-2.5 bg-background">Hoặc</span>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          disabled={loading}
          className="w-full h-10 flex items-center justify-center gap-2 text-xs sm:text-sm font-medium"
          onClick={loginWithGoogle}
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              fill="#4285F4"
            />
            <path
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              fill="#34A853"
            />
            <path
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              fill="#FBBC05"
            />
            <path
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              fill="#EA4335"
            />
          </svg>
          <span>Tiếp tục với Google</span>
        </Button>

        <p className="text-center text-xs text-muted-foreground pt-2">
          Chưa có tài khoản?{" "}
          <Link href="/register" className="font-semibold text-primary hover:underline">
            Đăng ký ngay
          </Link>
        </p>
      </form>
    </div>
  );
}
