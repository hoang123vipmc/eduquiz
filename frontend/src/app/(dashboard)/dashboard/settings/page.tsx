"use client";

import React, { useState } from "react";
import {
  Settings,
  User,
  Lock,
  Monitor,
  Moon,
  Sun,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Upload,
  GraduationCap,
  ExternalLink,
  Volume2,
  VolumeX,
  Headphones,
  Lightbulb,
  Clock,
  Eye,
  EyeOff,
} from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { useTheme } from "next-themes";
import api from "@/lib/axios";
import { cn } from "@/lib/utils";
import { soundManager } from "@/lib/soundEffects";
import {
  DEFAULT_EXAM_COUNTDOWN_CONFIG,
  EXAM_COUNTDOWN_EVENT,
  ExamCountdownConfig,
  readExamCountdownConfig,
  saveExamCountdownConfig,
} from "@/lib/examCountdown";

export default function SettingsPage() {
  const { user, updateUser } = useAuthStore();
  const { theme, setTheme } = useTheme();

  const [activeTab, setActiveTab] = useState<"account" | "security" | "appearance" | "sound">(
    "account"
  );
  const [soundEnabled, setSoundEnabled] = useState(soundManager.isEnabled());
  const [clockConfig, setClockConfig] = useState<ExamCountdownConfig>(
    DEFAULT_EXAM_COUNTDOWN_CONFIG
  );

  React.useEffect(() => {
    const sync = () => setClockConfig(readExamCountdownConfig());
    sync();
    window.addEventListener(EXAM_COUNTDOWN_EVENT, sync);
    return () => window.removeEventListener(EXAM_COUNTDOWN_EVENT, sync);
  }, []);

  const updateClockConfig = (patch: Partial<ExamCountdownConfig>) => {
    const next = { ...readExamCountdownConfig(), ...patch };
    setClockConfig(next);
    saveExamCountdownConfig(next);
  };

  // Account Form
  const [name, setName] = useState(user?.name || "");
  const [avatar, setAvatar] = useState(user?.avatar || "");
  const [studentId, setStudentId] = useState(user?.student_id || "");
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [profileMessage, setProfileMessage] = useState({ type: "", text: "" });

  const hasProvider = Boolean((user as { provider_id?: string | null } | null)?.provider_id);

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (!file.type.startsWith("image/")) {
        setProfileMessage({
          type: "error",
          text: "Vui lòng chọn file hình ảnh hợp lệ (PNG, JPG, WEBP).",
        });
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        setAvatar(reader.result as string);
      };
      reader.readAsDataURL(file);

      setIsUploadingAvatar(true);
      const formData = new FormData();
      formData.append("image", file);
      try {
        const { data } = await api.post("/upload/image", formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        if (data.success && data.url) {
          setAvatar(data.url);
        }
      } catch (err) {
        console.warn("Upload ảnh lên server thất bại, đang dùng dữ liệu ảnh trực tiếp", err);
      } finally {
        setIsUploadingAvatar(false);
      }
    }
  };

  // Security Form
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState({ type: "", text: "" });

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsUpdatingProfile(true);
    setProfileMessage({ type: "", text: "" });
    try {
      const { data } = await api.put("/user/profile", {
        name,
        avatar,
        student_id: studentId.trim() || null,
      });
      if (data.success) {
        updateUser({ name, avatar, student_id: studentId.trim() || null });
        setProfileMessage({
          type: "success",
          text: "Cập nhật thông tin và ảnh đại diện thành công.",
        });
      }
    } catch (error: unknown) {
      const msg =
        (error as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        "Lỗi cập nhật thông tin.";
      setProfileMessage({ type: "error", text: msg });
    } finally {
      setIsUpdatingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setPasswordMessage({ type: "error", text: "Mật khẩu xác nhận không khớp." });
      return;
    }
    setIsChangingPassword(true);
    setPasswordMessage({ type: "", text: "" });
    try {
      const { data } = await api.put("/user/password", {
        current_password: currentPassword,
        new_password: newPassword,
        new_password_confirmation: confirmPassword,
      });
      if (data.success) {
        setPasswordMessage({ type: "success", text: "Đổi mật khẩu thành công." });
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      }
    } catch (error: unknown) {
      const msg =
        (error as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        "Lỗi đổi mật khẩu.";
      setPasswordMessage({ type: "error", text: msg });
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleToggleSound = () => {
    const next = soundManager.toggle();
    setSoundEnabled(next);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      {/* Header */}
      <header className="flex items-center gap-3.5 pb-4 border-b border-border">
        <span
          className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0"
          aria-hidden="true"
        >
          <Settings className="w-5 h-5" />
        </span>
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground truncate">
            Cài đặt hệ thống
          </h1>
          <p className="text-muted-foreground text-xs sm:text-sm mt-0.5">
            Quản lý thông tin tài khoản và tùy chỉnh giao diện
          </p>
        </div>
      </header>

      <div className="flex flex-col md:flex-row gap-5">
        {/* Sidebar Menu */}
        <nav
          role="tablist"
          aria-label="Mục cài đặt"
          className="w-full md:w-60 flex flex-row md:flex-col gap-1 shrink-0 overflow-x-auto pb-1 md:pb-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "account"}
            onClick={() => setActiveTab("account")}
            className={cn(
              "flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors duration-200 text-left cursor-pointer whitespace-nowrap shrink-0",
              activeTab === "account"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            )}
          >
            <User className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Thông tin tài khoản</span>
          </button>

          {/* Ẩn mục Đổi mật khẩu nếu dùng Google Login */}
          {!hasProvider && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "security"}
              onClick={() => setActiveTab("security")}
              className={cn(
                "flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors duration-200 text-left cursor-pointer whitespace-nowrap shrink-0",
                activeTab === "security"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              )}
            >
              <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Đổi mật khẩu</span>
            </button>
          )}

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "appearance"}
            onClick={() => setActiveTab("appearance")}
            className={cn(
              "flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors duration-200 text-left cursor-pointer whitespace-nowrap shrink-0",
              activeTab === "appearance"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            )}
          >
            <Monitor className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Giao diện hiển thị</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "sound"}
            onClick={() => setActiveTab("sound")}
            className={cn(
              "flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors duration-200 text-left cursor-pointer whitespace-nowrap shrink-0",
              activeTab === "sound"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            )}
          >
            <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Âm thanh &amp; Hiệu ứng</span>
          </button>
        </nav>

        {/* Content Area */}
        <section className="flex-1 min-w-0 bg-card border border-border rounded-2xl p-5 sm:p-6 min-h-[400px]">
          {/* Account Tab */}
          {activeTab === "account" && (
            <div>
              <h2 className="text-lg font-bold text-foreground mb-5 pb-3.5 border-b border-border/70">
                Thông tin cá nhân
              </h2>

              <form onSubmit={handleUpdateProfile} className="space-y-5 max-w-lg">
                {/* Avatar Section */}
                <div className="pb-5 border-b border-border/70 space-y-4">
                  <span className="block text-sm font-semibold text-foreground">
                    Ảnh đại diện (Avatar)
                  </span>

                  <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
                    {/* Current Preview */}
                    <div className="w-24 h-24 aspect-square rounded-full overflow-hidden border-2 border-primary bg-muted shrink-0 relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={avatar || "/images/avatar-student.jpg"}
                        alt="Xem trước ảnh đại diện"
                        width={96}
                        height={96}
                        className="w-full h-full object-cover"
                      />
                      {isUploadingAvatar && (
                        <div
                          className="absolute inset-0 bg-black/60 flex items-center justify-center text-white"
                          aria-label="Đang tải ảnh lên"
                        >
                          <Loader2 className="w-6 h-6 animate-spin" aria-hidden="true" />
                        </div>
                      )}
                    </div>

                    {/* Primary Actions: Upload File & URL */}
                    <div className="flex-1 space-y-3 w-full min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold cursor-pointer transition-colors duration-200 whitespace-nowrap">
                          <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>Tải ảnh từ máy tính</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleAvatarFileChange}
                            className="hidden"
                          />
                        </label>
                        <span className="text-xs text-muted-foreground">
                          JPG, PNG, WEBP (tối đa 5MB)
                        </span>
                      </div>

                      <div>
                        <label htmlFor="settings-avatar-url" className="sr-only">
                          Đường dẫn URL ảnh đại diện
                        </label>
                        <input
                          id="settings-avatar-url"
                          type="url"
                          value={avatar}
                          onChange={(e) => setAvatar(e.target.value)}
                          placeholder="Hoặc dán URL ảnh từ internet (https://...)"
                          className="w-full bg-background border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary text-foreground placeholder:text-muted-foreground text-xs rounded-xl px-3.5 py-2.5 outline-none transition-colors"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Preset Defaults */}
                  <div className="pt-1">
                    <p className="text-xs font-medium text-muted-foreground mb-2">
                      Hoặc chọn ảnh mẫu có sẵn:
                    </p>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      {[
                        { name: "3D Học viên", url: "/images/avatar-student.jpg" },
                        {
                          name: "Học viên Nữ",
                          url: "https://api.dicebear.com/7.x/notionists/svg?seed=Aria",
                        },
                        {
                          name: "Coder",
                          url: "https://api.dicebear.com/7.x/notionists/svg?seed=Felix",
                        },
                        {
                          name: "Học giả",
                          url: "https://api.dicebear.com/7.x/notionists/svg?seed=Oliver",
                        },
                        {
                          name: "Sáng tạo",
                          url: "https://api.dicebear.com/7.x/notionists/svg?seed=Maya",
                        },
                      ].map((preset) => {
                        const isSelected =
                          avatar === preset.url ||
                          (!avatar && preset.url === "/images/avatar-student.jpg");
                        return (
                          <button
                            key={preset.name}
                            type="button"
                            onClick={() => setAvatar(preset.url)}
                            aria-label={`Chọn ảnh mẫu ${preset.name}`}
                            aria-pressed={isSelected}
                            className={cn(
                              "w-11 h-11 aspect-square rounded-full overflow-hidden border-2 transition-colors duration-200 p-0.5 cursor-pointer shrink-0",
                              isSelected
                                ? "border-primary ring-2 ring-primary/25"
                                : "border-border hover:border-primary/50 opacity-80 hover:opacity-100"
                            )}
                            title={preset.name}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={preset.url}
                              alt=""
                              width={40}
                              height={40}
                              className="w-full h-full object-cover rounded-full"
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="settings-email"
                    className="block text-sm font-medium text-muted-foreground mb-1.5"
                  >
                    Địa chỉ Email (Không thể đổi)
                  </label>
                  <input
                    id="settings-email"
                    type="email"
                    value={user?.email || ""}
                    disabled
                    className="w-full bg-secondary/60 border border-border text-muted-foreground rounded-xl px-4 py-2.5 outline-none opacity-80 cursor-not-allowed text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="settings-name"
                    className="block text-sm font-medium text-foreground mb-1.5"
                  >
                    Họ và tên hiển thị
                  </label>
                  <input
                    id="settings-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nhập tên của bạn"
                    required
                    className="w-full bg-background border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary text-foreground placeholder:text-muted-foreground rounded-xl px-4 py-2.5 outline-none transition-colors text-sm"
                  />
                </div>

                {/* Student ID Section */}
                <div className="rounded-2xl border border-border bg-secondary/40 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <GraduationCap className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                      <label
                        htmlFor="settings-student-id"
                        className="text-sm font-semibold text-foreground"
                      >
                        Mã sinh viên (MSV)
                      </label>
                    </div>
                    {studentId && (
                      <a
                        href={`/dashboard/schedule?msv=${encodeURIComponent(studentId)}`}
                        className="text-xs text-primary hover:underline inline-flex items-center gap-1 font-medium whitespace-nowrap"
                      >
                        <span>Xem lịch thi</span>
                        <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                  <input
                    id="settings-student-id"
                    type="text"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    placeholder="VD: 2823231208 (không bắt buộc)"
                    maxLength={20}
                    className="w-full bg-card border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary text-foreground placeholder:text-muted-foreground rounded-xl px-4 py-2.5 outline-none transition-colors text-sm font-mono tabular-nums"
                  />
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Website sẽ dùng MSV này để tự động gợi ý các đề thi phù hợp với lịch thi của bạn.
                  </p>
                </div>

                {profileMessage.text && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={cn(
                      "p-3 rounded-xl text-sm flex items-center gap-2.5 border",
                      profileMessage.type === "success"
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                        : "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25"
                    )}
                  >
                    {profileMessage.type === "success" ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>{profileMessage.text}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isUpdatingProfile || !name}
                  className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-sm px-5 py-2.5 rounded-xl transition-colors duration-200 disabled:opacity-50 disabled:pointer-events-none inline-flex items-center gap-2 cursor-pointer"
                >
                  {isUpdatingProfile ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <span>Lưu thay đổi</span>
                  )}
                </button>
              </form>
            </div>
          )}

          {/* Security Tab */}
          {activeTab === "security" && (
            <div>
              <h2 className="text-lg font-bold text-foreground mb-5 pb-3.5 border-b border-border/70">
                Đổi mật khẩu
              </h2>

              <form onSubmit={handleChangePassword} className="space-y-4 max-w-md">
                <div>
                  <label
                    htmlFor="settings-current-pwd"
                    className="block text-sm font-medium text-foreground mb-1.5"
                  >
                    Mật khẩu hiện tại
                  </label>
                  <input
                    id="settings-current-pwd"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                    className="w-full bg-background border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary text-foreground rounded-xl px-4 py-2.5 outline-none transition-colors text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="settings-new-pwd"
                    className="block text-sm font-medium text-foreground mb-1.5"
                  >
                    Mật khẩu mới (Tối thiểu 6 ký tự)
                  </label>
                  <input
                    id="settings-new-pwd"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    minLength={6}
                    className="w-full bg-background border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary text-foreground rounded-xl px-4 py-2.5 outline-none transition-colors text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="settings-confirm-pwd"
                    className="block text-sm font-medium text-foreground mb-1.5"
                  >
                    Nhập lại mật khẩu mới
                  </label>
                  <input
                    id="settings-confirm-pwd"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={6}
                    className="w-full bg-background border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary text-foreground rounded-xl px-4 py-2.5 outline-none transition-colors text-sm"
                  />
                </div>

                {passwordMessage.text && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={cn(
                      "p-3 rounded-xl text-sm flex items-center gap-2.5 border",
                      passwordMessage.type === "success"
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                        : "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25"
                    )}
                  >
                    {passwordMessage.type === "success" ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>{passwordMessage.text}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={
                    isChangingPassword || !currentPassword || !newPassword || !confirmPassword
                  }
                  className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-sm px-5 py-2.5 rounded-xl transition-colors duration-200 disabled:opacity-50 disabled:pointer-events-none inline-flex items-center gap-2 cursor-pointer"
                >
                  {isChangingPassword ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <span>Đổi mật khẩu</span>
                  )}
                </button>
              </form>
            </div>
          )}

          {/* Appearance Tab */}
          {activeTab === "appearance" && (
            <div>
              <h2 className="text-lg font-bold text-foreground mb-5 pb-3.5 border-b border-border/70">
                Giao diện hiển thị
              </h2>

              <div
                role="group"
                aria-label="Chọn chủ đề sáng hoặc tối"
                className="grid grid-cols-1 md:grid-cols-3 gap-4"
              >
                {/* Light Mode */}
                <button
                  type="button"
                  aria-pressed={theme === "light"}
                  onClick={() => setTheme("light")}
                  className={cn(
                    "flex flex-col items-center p-3.5 rounded-2xl border-2 transition-colors duration-200 cursor-pointer",
                    theme === "light"
                      ? "border-primary bg-primary/5"
                      : "border-border bg-background hover:border-primary/40"
                  )}
                >
                  <div className="w-full h-24 bg-[#fafafa] rounded-xl mb-3 flex items-center justify-center overflow-hidden border border-[#e4e4e7]">
                    <Sun className="w-7 h-7 text-amber-500" aria-hidden="true" />
                  </div>
                  <span className="text-sm font-semibold text-foreground">Sáng (Light)</span>
                </button>

                {/* Dark Mode */}
                <button
                  type="button"
                  aria-pressed={theme === "dark"}
                  onClick={() => setTheme("dark")}
                  className={cn(
                    "flex flex-col items-center p-3.5 rounded-2xl border-2 transition-colors duration-200 cursor-pointer",
                    theme === "dark"
                      ? "border-primary bg-primary/5"
                      : "border-border bg-background hover:border-primary/40"
                  )}
                >
                  <div className="w-full h-24 bg-[#09090b] rounded-xl mb-3 flex items-center justify-center overflow-hidden border border-[#27272a]">
                    <Moon className="w-7 h-7 text-[#3b82f6]" aria-hidden="true" />
                  </div>
                  <span className="text-sm font-semibold text-foreground">Tối (Dark)</span>
                </button>

                {/* System Mode */}
                <button
                  type="button"
                  aria-pressed={theme === "system"}
                  onClick={() => setTheme("system")}
                  className={cn(
                    "flex flex-col items-center p-3.5 rounded-2xl border-2 transition-colors duration-200 cursor-pointer",
                    theme === "system"
                      ? "border-primary bg-primary/5"
                      : "border-border bg-background hover:border-primary/40"
                  )}
                >
                  <div className="w-full h-24 rounded-xl mb-3 relative overflow-hidden border border-border flex items-center justify-center">
                    <div className="absolute inset-y-0 left-0 w-1/2 bg-[#fafafa]" />
                    <div className="absolute inset-y-0 right-0 w-1/2 bg-[#09090b]" />
                    <div className="relative z-10 w-10 h-10 rounded-lg bg-card border border-border flex items-center justify-center">
                      <Monitor className="w-5 h-5 text-foreground" aria-hidden="true" />
                    </div>
                  </div>
                  <span className="text-sm font-semibold text-foreground">Theo hệ thống</span>
                </button>
              </div>

              {/* Sound Effects Preference */}
              <div className="mt-7 pt-6 border-t border-border/70">
                <h3 className="text-sm font-bold text-foreground mb-1 flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                  <span>Âm thanh hiệu ứng làm bài thi</span>
                </h3>
                <p className="text-xs text-muted-foreground mb-4">
                  Phát âm thanh vui tươi khi trả lời đúng, tiếng êm khi trả lời sai và âm thanh chúc mừng khi nộp bài thi.
                </p>
                <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-secondary/35 border border-border max-w-xl">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-10 h-10 rounded-lg bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0"
                      aria-hidden="true"
                    >
                      {soundEnabled ? (
                        <Volume2 className="w-5 h-5" />
                      ) : (
                        <VolumeX className="w-5 h-5 text-muted-foreground" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <span className="text-sm font-semibold text-foreground block truncate">
                        Âm thanh phản hồi xúc giác
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {soundEnabled ? "Đang bật" : "Đang tắt"}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={soundEnabled}
                    aria-label="Bật hoặc tắt âm thanh phản hồi xúc giác"
                    onClick={handleToggleSound}
                    className={cn(
                      "w-12 h-6 rounded-full transition-colors duration-200 relative cursor-pointer shrink-0",
                      soundEnabled ? "bg-primary" : "bg-border"
                    )}
                  >
                    <span
                      className={cn(
                        "block w-5 h-5 rounded-full bg-white transition-transform duration-200 shadow-xs absolute top-0.5 left-0.5",
                        soundEnabled ? "translate-x-6" : "translate-x-0"
                      )}
                    />
                  </button>
                </div>
              </div>

              {/* Exam Clock & Countdown Preference */}
              <div className="mt-7 pt-6 border-t border-border/70">
                <h3 className="text-sm font-bold text-foreground mb-1 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                  <span>Đồng hồ thời gian thực &amp; Đếm ngược giờ thi</span>
                </h3>
                <p className="text-xs text-muted-foreground mb-4">
                  Hiển thị đồng hồ thực, đếm ngược tới giờ thi kèm ghi chú nhắc nhở (báo trước 30 phút). Có thể ẩn gọn hoặc tắt hẳn.
                </p>
                <div className="space-y-3 max-w-xl">
                  <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-secondary/35 border border-border">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-10 h-10 rounded-lg bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0"
                        aria-hidden="true"
                      >
                        <Clock className="w-5 h-5" />
                      </span>
                      <div className="min-w-0">
                        <span className="text-sm font-semibold text-foreground block truncate">
                          Bật tính năng đồng hồ &amp; đếm ngược
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {clockConfig.enabled ? "Đang bật" : "Đã tắt hẳn"}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={clockConfig.enabled}
                      aria-label="Bật hoặc tắt tính năng đồng hồ và đếm ngược giờ thi"
                      onClick={() => updateClockConfig({ enabled: !clockConfig.enabled })}
                      className={cn(
                        "w-12 h-6 rounded-full transition-colors duration-200 relative cursor-pointer shrink-0",
                        clockConfig.enabled ? "bg-primary" : "bg-border"
                      )}
                    >
                      <span
                        className={cn(
                          "block w-5 h-5 rounded-full bg-white transition-transform duration-200 shadow-xs absolute top-0.5 left-0.5",
                          clockConfig.enabled ? "translate-x-6" : "translate-x-0"
                        )}
                      />
                    </button>
                  </div>

                  {clockConfig.enabled && (
                    <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-secondary/20 border border-border">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-10 h-10 rounded-lg bg-secondary text-foreground border border-border flex items-center justify-center shrink-0"
                          aria-hidden="true"
                        >
                          {clockConfig.hidden ? (
                            <EyeOff className="w-5 h-5 text-muted-foreground" />
                          ) : (
                            <Eye className="w-5 h-5 text-primary" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <span className="text-sm font-semibold text-foreground block truncate">
                            Hiển thị trên thanh công cụ
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {clockConfig.hidden
                              ? "Đang ẩn gọn thành biểu tượng đồng hồ"
                              : "Đang hiển thị đầy đủ giờ thực & đếm ngược"}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={!clockConfig.hidden}
                        aria-label="Hiển thị hoặc ẩn gọn đồng hồ trên thanh công cụ"
                        onClick={() => updateClockConfig({ hidden: !clockConfig.hidden })}
                        className={cn(
                          "w-12 h-6 rounded-full transition-colors duration-200 relative cursor-pointer shrink-0",
                          !clockConfig.hidden ? "bg-primary" : "bg-border"
                        )}
                      >
                        <span
                          className={cn(
                            "block w-5 h-5 rounded-full bg-white transition-transform duration-200 shadow-xs absolute top-0.5 left-0.5",
                            !clockConfig.hidden ? "translate-x-6" : "translate-x-0"
                          )}
                        />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Sound & Audio Tab */}
          {activeTab === "sound" && (
            <div className="space-y-5">
              <div className="pb-3.5 border-b border-border/70">
                <h2 className="text-lg font-bold text-foreground">
                  Âm thanh &amp; Hiệu ứng làm bài
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                  Tùy chỉnh âm thanh phản hồi xúc giác khi luyện thi và làm bài trắc nghiệm trên OpenQuiz
                </p>
              </div>

              {/* Master Switch Card */}
              <div className="p-5 rounded-2xl bg-secondary/35 border border-border flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <span
                    className={cn(
                      "w-11 h-11 rounded-lg flex items-center justify-center shrink-0 border transition-colors duration-200",
                      soundEnabled
                        ? "bg-primary/10 text-primary border-primary/20"
                        : "bg-secondary text-muted-foreground border-border"
                    )}
                    aria-hidden="true"
                  >
                    {soundEnabled ? (
                      <Volume2 className="w-5 h-5" />
                    ) : (
                      <VolumeX className="w-5 h-5" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-bold text-foreground">
                      Bật âm thanh hiệu ứng
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {soundEnabled
                        ? "Âm thanh đang BẬT trên trình duyệt này."
                        : "Âm thanh đang TẮT. Bài thi sẽ chạy ở chế độ im lặng."}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={soundEnabled}
                  aria-label="Bật hoặc tắt âm thanh hiệu ứng làm bài"
                  onClick={handleToggleSound}
                  className={cn(
                    "w-12 h-7 rounded-full transition-colors duration-200 relative cursor-pointer shrink-0",
                    soundEnabled ? "bg-primary" : "bg-border"
                  )}
                >
                  <span
                    className={cn(
                      "block w-5 h-5 rounded-full bg-white transition-transform duration-200 shadow-xs absolute top-1 left-1",
                      soundEnabled ? "translate-x-5" : "translate-x-0"
                    )}
                  />
                </button>
              </div>

              {/* Test Audio Section */}
              <div className="p-5 rounded-2xl bg-card border border-border space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-foreground inline-flex items-center gap-2">
                    <Headphones className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                    <span>Nghe thử các âm thanh hiệu ứng</span>
                  </h3>
                  <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-primary/10 text-primary border border-primary/20 whitespace-nowrap">
                    Web Audio API
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Bấm các nút dưới đây để nghe thử trực tiếp âm thanh phát ra khi làm bài thi:
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => soundManager.playCorrect()}
                    className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold text-xs flex items-center justify-between gap-2 transition-colors duration-200 cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">1. Trả lời ĐÚNG (Chime)</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold whitespace-nowrap shrink-0">
                      <span>Nghe thử</span>
                      <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => soundManager.playWrong()}
                    className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/15 text-rose-700 dark:text-rose-300 font-semibold text-xs flex items-center justify-between gap-2 transition-colors duration-200 cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">2. Trả lời SAI (Buzz êm)</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold whitespace-nowrap shrink-0">
                      <span>Nghe thử</span>
                      <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => soundManager.playClick()}
                    className="p-3.5 rounded-xl border border-blue-500/30 bg-blue-500/10 hover:bg-blue-500/15 text-blue-700 dark:text-blue-300 font-semibold text-xs flex items-center justify-between gap-2 transition-colors duration-200 cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">3. Chuyển câu (Click tick)</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold whitespace-nowrap shrink-0">
                      <span>Nghe thử</span>
                      <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => soundManager.playFinish()}
                    className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold text-xs flex items-center justify-between gap-2 transition-colors duration-200 cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">4. Nộp bài thi (Fanfare)</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold whitespace-nowrap shrink-0">
                      <span>Nghe thử</span>
                      <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    </span>
                  </button>
                </div>
              </div>

              {/* Instructions */}
              <div className="p-4 rounded-xl bg-accent/60 border border-primary/20 text-xs text-muted-foreground space-y-1.5 leading-relaxed">
                <p className="text-foreground font-semibold inline-flex items-center gap-1.5">
                  <Lightbulb className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                  <span>Vị trí bật/tắt nhanh</span>
                </p>
                <p>
                  Trong khi làm bài thi ở bất kỳ phòng thi nào, bạn cũng có thể bấm vào biểu tượng{" "}
                  <strong className="text-foreground">Loa (Volume)</strong> trên thanh tiêu đề góc trên cùng bên phải để bật/tắt nhanh.
                </p>
                <p>
                  Âm thanh được tạo trực tiếp bằng Web Audio API, hoàn toàn không tốn dữ liệu mạng và không độ trễ.
                </p>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
