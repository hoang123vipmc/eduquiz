"use client";

import React, { useEffect, useRef, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuthStore } from "@/store/authStore";
import api from "@/lib/axios";
import { getSafeRedirectPath } from "@/lib/safeRedirect";
import { Loader2, AlertCircle } from "lucide-react";

function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const login = useAuthStore((state) => state.login);
  const [error, setError] = useState<string | null>(null);
  const hasHandledRef = useRef(false);

  useEffect(() => {
    if (hasHandledRef.current) return;
    hasHandledRef.current = true;

    const code = searchParams.get("code");
    const legacyToken = searchParams.get("token");
    const errorParam = searchParams.get("error");

    if (typeof window !== "undefined" && (code || legacyToken)) {
      // Remove auth parameters from the URL bar / history immediately.
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    if (errorParam) {
      if (errorParam === "banned") {
        setError("Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.");
      } else {
        setError("Đăng nhập bằng Google không thành công. Vui lòng thử lại.");
      }
      return;
    }

    if (!code && !legacyToken) {
      setError("Không tìm thấy mã xác thực phiên đăng nhập.");
      return;
    }

    const completeGoogleLogin = async () => {
      try {
        let token = "";
        let userData = null;

        if (code) {
          const { data } = await api.post("/auth/exchange-code", { code });
          if (data?.success && data?.data?.token && data?.data?.user) {
            token = data.data.token;
            userData = data.data.user;
          }
        } else if (legacyToken) {
          // shortcut: temporary fallback during Render deploy transition; remove once backend only emits ?code=
          localStorage.setItem("auth_token", legacyToken);
          const { data } = await api.get("/user");
          if (data?.success && data?.data) {
            token = legacyToken;
            userData = data.data;
          }
        }

        if (token && userData) {
          // TODO(security): migrate from localStorage Bearer token to HttpOnly cookie when frontend and API share one root domain.
          login(token, userData);
          const redirectTarget = getSafeRedirectPath(
            typeof window !== "undefined" ? sessionStorage.getItem("auth_redirect") : null,
            "/dashboard"
          );
          if (typeof window !== "undefined") {
            sessionStorage.removeItem("auth_redirect");
          }
          router.replace(redirectTarget);
        } else {
          setError("Không thể lấy thông tin tài khoản người dùng.");
        }
      } catch (err: unknown) {
        console.error("Lỗi xác thực người dùng Google:", err);
        setError("Phiên đăng nhập không hợp lệ hoặc đã hết hạn.");
      }
    };

    completeGoogleLogin();
  }, [searchParams, login, router]);

  if (error) {
    return (
      <div
        role="alert"
        className="w-full max-w-[420px] p-6 bg-card border border-border rounded-2xl text-center space-y-4 shadow-xl"
      >
        <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
          <AlertCircle className="w-7 h-7" aria-hidden="true" />
        </div>
        <h1 className="text-xl font-bold text-foreground tracking-tight">Đăng nhập thất bại</h1>
        <p className="text-sm text-muted-foreground leading-relaxed">{error}</p>
        <button
          type="button"
          onClick={() => router.replace("/login")}
          className="w-full py-2.5 px-4 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition-colors duration-200 cursor-pointer"
        >
          Quay lại trang Đăng nhập
        </button>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className="w-full max-w-[420px] p-8 bg-card border border-border rounded-2xl text-center space-y-4 shadow-xl"
    >
      <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center mx-auto">
        <Loader2 className="w-7 h-7 animate-spin" aria-hidden="true" />
      </div>
      <h1 className="text-xl font-bold text-foreground tracking-tight">Đang xác thực Google...</h1>
      <p className="text-sm text-muted-foreground leading-relaxed">
        Vui lòng đợi trong giây lát, hệ thống đang đồng bộ phiên đăng nhập của bạn.
      </p>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div
          role="status"
          aria-busy="true"
          className="w-full max-w-[420px] p-8 bg-card border border-border rounded-2xl text-center space-y-4 shadow-xl"
        >
          <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">Đang tải...</p>
        </div>
      }
    >
      <AuthCallbackContent />
    </Suspense>
  );
}
