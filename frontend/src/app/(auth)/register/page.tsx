"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuthStore } from "@/store/authStore";
import axios from "axios";
import api from "@/lib/axios";
import { GraduationCap, Info } from "lucide-react";

export default function RegisterPage() {
  const router = useRouter();
  const login = useAuthStore((state) => state.login);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [studentId, setStudentId] = useState("");
  const [agreedTerms, setAgreedTerms] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (!agreedTerms) {
      setError("Vui lòng đọc và tích chọn đồng ý với Điều khoản sử dụng và Chính sách bảo mật.");
      return;
    }
    if (password !== passwordConfirmation) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const { data } = await api.post("/auth/register", {
        name,
        email,
        password,
        password_confirmation: passwordConfirmation,
        student_id: studentId.trim() || null,
      });
      if (data.success) {
        login(data.data.token, data.data.user);
        const redirectTarget =
          typeof window !== "undefined"
            ? sessionStorage.getItem("auth_redirect") || "/dashboard"
            : "/dashboard";
        if (typeof window !== "undefined") {
          sessionStorage.removeItem("auth_redirect");
        }
        router.push(redirectTarget);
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
          setError("Đăng ký thất bại. Vui lòng kiểm tra lại thông tin.");
        }
      } else if (err instanceof Error) {
        setError(`Lỗi kết nối: ${err.message}. Vui lòng kiểm tra lại cấu hình API.`);
      } else {
        setError("Đăng ký thất bại. Vui lòng kiểm tra lại thông tin.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-[400px] space-y-5 animate-in fade-in duration-200">
      <div>
        <Link href="/" className="md:hidden inline-flex items-center gap-2 mb-5">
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
          Tạo tài khoản mới
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground mt-1">
          Khởi tạo không gian ôn thi cá nhân trên OpenQuiz
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" aria-busy={loading}>
        {error && (
          <div
            role="alert"
            className="p-3 text-xs text-red-700 dark:text-red-300 bg-destructive/10 rounded-xl border border-destructive/25 font-medium"
          >
            {error}
          </div>
        )}

        <div className="space-y-3">
          <div>
            <label htmlFor="register-name" className="block text-xs font-medium mb-1 text-foreground">
              Họ và tên
            </label>
            <Input
              id="register-name"
              name="name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nguyễn Văn A"
              required
            />
          </div>
          <div>
            <label htmlFor="register-email" className="block text-xs font-medium mb-1 text-foreground">
              Email
            </label>
            <Input
              id="register-email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nhapemail@example.com"
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="register-password"
                className="block text-xs font-medium mb-1 text-foreground"
              >
                Mật khẩu
              </label>
              <Input
                id="register-password"
                name="password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Tối thiểu 8 ký tự"
                required
                minLength={8}
              />
            </div>
            <div>
              <label
                htmlFor="register-password-confirmation"
                className="block text-xs font-medium mb-1 text-foreground"
              >
                Xác nhận
              </label>
              <Input
                id="register-password-confirmation"
                name="password_confirmation"
                type="password"
                autoComplete="new-password"
                value={passwordConfirmation}
                onChange={(e) => setPasswordConfirmation(e.target.value)}
                placeholder="Nhập lại mật khẩu"
                required
                minLength={8}
              />
            </div>
          </div>

          {/* Optional Student ID */}
          <div className="rounded-xl border border-border bg-secondary/40 p-3.5 space-y-2">
            <div className="flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
              <label
                htmlFor="register-student-id"
                className="block text-xs font-semibold text-foreground"
              >
                Mã sinh viên HUBT{" "}
                <span className="font-normal text-muted-foreground">(Tùy chọn)</span>
              </label>
            </div>
            <Input
              id="register-student-id"
              name="student_id"
              type="text"
              autoComplete="off"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              placeholder="Ví dụ: 2823231208"
              maxLength={20}
              className="h-9 bg-card font-mono tabular-nums text-xs"
            />
            <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground leading-relaxed">
              <Info className="w-3 h-3 mt-0.5 shrink-0 text-primary" aria-hidden="true" />
              <span>
                Tự động đồng bộ lịch thi học kỳ, bảng điểm và gợi ý đề ôn tập theo môn thi.
              </span>
            </p>
          </div>

          {/* Legal agreement checkbox */}
          <div className="flex items-start gap-2 pt-1">
            <input
              id="agree-terms"
              type="checkbox"
              checked={agreedTerms}
              onChange={(e) => setAgreedTerms(e.target.checked)}
              required
              className="mt-0.5 w-4 h-4 rounded border-border text-primary focus:ring-primary accent-primary cursor-pointer shrink-0"
            />
            <label
              htmlFor="agree-terms"
              className="text-xs text-muted-foreground leading-relaxed cursor-pointer select-none"
            >
              Tôi đồng ý với{" "}
              <Link
                href="/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary font-medium hover:underline"
              >
                Điều khoản sử dụng
              </Link>{" "}
              và{" "}
              <Link
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary font-medium hover:underline"
              >
                Chính sách bảo mật
              </Link>{" "}
              của OpenQuiz.
            </label>
          </div>
        </div>

        <Button
          type="submit"
          className="w-full h-10 text-xs sm:text-sm font-semibold"
          disabled={loading || !agreedTerms}
        >
          {loading ? "Đang khởi tạo..." : "Đăng ký tài khoản"}
        </Button>
      </form>

      <p className="text-center text-xs text-muted-foreground pt-1">
        Đã có tài khoản?{" "}
        <Link href="/login" className="font-semibold text-primary hover:underline">
          Đăng nhập
        </Link>
      </p>
    </div>
  );
}
