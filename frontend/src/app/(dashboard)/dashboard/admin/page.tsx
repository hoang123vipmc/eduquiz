"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import api from "@/lib/axios";
import { useAuthStore } from "@/store/authStore";
import { cn } from "@/lib/utils";
import {
  Users,
  ShieldCheck,
  Ban,
  KeyRound,
  Trash2,
  ChevronRight,
  RefreshCcw,
  Search,
  AlertCircle,
  CheckCircle2,
  Loader2,
  UserCog,
  X,
  Shield,
  GraduationCap,
  BookOpen,
  TrendingUp,
  Activity,
} from "lucide-react";
import { LiveMonitorPanel } from "@/components/admin/LiveMonitorPanel";

// ─────────────────────────────── Types ───────────────────────────────
interface UserRow {
  id: number;
  name: string;
  email: string;
  role: "admin" | "teacher" | "student";
  is_banned: boolean;
  avatar: string | null;
  created_at: string;
  last_login_at: string | null;
  attempts_count: number;
}

interface Overview {
  total_users: number;
  new_users_week: number;
  total_attempts: number;
  banned_users: number;
  admin_users: number;
}

interface UserDetail {
  user: UserRow;
  history: Array<{
    quiz_title: string;
    score: number;
    accuracy: number;
    time_taken_seconds: number;
    created_at: string;
  }>;
}

interface PaginationMeta {
  from: number;
  to: number;
  total: number;
  last_page: number;
}

// ─────────────────────────────── Helpers ───────────────────────────────
const roleBadge = (role: string) => {
  if (role === "admin")
    return "bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25";
  if (role === "teacher")
    return "bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25";
  return "bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/25";
};

const roleIcon = (role: string) => {
  if (role === "admin") return <Shield className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
  if (role === "teacher") return <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
  return <GraduationCap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
};

const roleLabel = (role: string) =>
  ({ admin: "Quản trị", teacher: "Giáo viên", student: "Học sinh" }[role] ?? role);

const fmtDate = (s: string | null) =>
  s
    ? new Date(s).toLocaleDateString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      })
    : "—";

const fmtTime = (sec: number) => {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}p ${s}s`;
};

const getErrMessage = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

// ─────────────────────────────── Modal ───────────────────────────────
function ConfirmModal({
  title,
  message,
  confirmLabel,
  danger,
  onConfirm,
  onCancel,
  loading,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm(): void;
  onCancel(): void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="bg-card border border-border rounded-2xl shadow-2xl p-6 max-w-sm w-full">
        <h2 id="confirm-modal-title" className="text-lg font-bold text-foreground mb-2">
          {title}
        </h2>
        <p className="text-sm text-muted-foreground mb-6 leading-relaxed">{message}</p>
        <div className="flex gap-2.5 justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-xl border border-border bg-secondary text-foreground text-sm font-semibold hover:bg-secondary/80 transition-colors duration-200 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={cn(
              "px-4 py-2 rounded-xl text-sm font-semibold transition-colors duration-200 inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer",
              danger
                ? "bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                : "bg-primary hover:bg-primary/90 text-primary-foreground"
            )}
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AdminPage() {
  const router = useRouter();
  const { user: authUser } = useAuthStore();

  // Strict Guard: Chỉ duy nhất tài khoản có role admin mới được truy cập
  useEffect(() => {
    if (authUser && authUser.role !== "admin") {
      router.replace("/dashboard");
    }
  }, [authUser, router]);

  const [activeTab, setActiveTab] = useState<"users" | "live">("users");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [users, setUsers] = useState<UserRow[]>([]);

  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);

  // Detail panel
  const [selectedUser, setSelectedUser] = useState<UserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Modals
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm(): void;
  } | null>(null);
  const [modalLoading, setModalLoading] = useState(false);

  // Reset password form
  const [resetPwdModal, setResetPwdModal] = useState<UserRow | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [pwdLoading, setPwdLoading] = useState(false);
  const [pwdMsg, setPwdMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Toast
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  };

  // ── Fetch overview ──
  useEffect(() => {
    if (authUser?.role === "admin") {
      api
        .get("/admin/overview")
        .then(({ data }) => {
          if (data.success) setOverview(data.data);
        })
        .catch(() => {});
    }
  }, [authUser?.role]);

  // ── Fetch users ──
  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (roleFilter) params.set("role", roleFilter);
      if (statusFilter) params.set("status", statusFilter);
      params.set("page", String(page));

      const { data } = await api.get(`/admin/users?${params}`);
      if (data.success) {
        setUsers(data.data.data);
        setPagination(data.data);
      }
    } catch {
      showToast("error", "Không thể tải danh sách người dùng.");
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, statusFilter, page]);

  useEffect(() => {
    if (authUser?.role === "admin") {
      fetchUsers();
    }
  }, [fetchUsers, authUser?.role]);

  // ── View user detail ──
  const openDetail = async (u: UserRow) => {
    setDetailLoading(true);
    setSelectedUser(null);
    try {
      const { data } = await api.get(`/admin/users/${u.id}`);
      if (data.success) setSelectedUser(data.data);
    } catch {
      showToast("error", "Không thể tải thông tin chi tiết.");
    } finally {
      setDetailLoading(false);
    }
  };

  // ── Toggle ban ──
  const handleToggleBan = (u: UserRow) => {
    setConfirmModal({
      title: u.is_banned ? "Mở khóa tài khoản" : "Khóa tài khoản",
      message: u.is_banned
        ? `Người dùng ${u.name} (${u.email}) sẽ có thể đăng nhập trở lại.`
        : `Tài khoản ${u.name} (${u.email}) sẽ bị khóa và bị buộc đăng xuất ngay lập tức.`,
      confirmLabel: u.is_banned ? "Mở khóa" : "Khóa tài khoản",
      danger: !u.is_banned,
      onConfirm: async () => {
        setModalLoading(true);
        try {
          const { data } = await api.patch(`/admin/users/${u.id}/toggle-ban`);
          if (data.success) {
            showToast("success", data.message);
            setUsers((prev) =>
              prev.map((x) => (x.id === u.id ? { ...x, is_banned: data.data.is_banned } : x))
            );
            if (selectedUser?.user.id === u.id) {
              setSelectedUser((prev) =>
                prev ? { ...prev, user: { ...prev.user, is_banned: data.data.is_banned } } : null
              );
            }
          }
        } catch (e: unknown) {
          showToast("error", getErrMessage(e, "Lỗi thao tác."));
        } finally {
          setModalLoading(false);
          setConfirmModal(null);
        }
      },
    });
  };

  // ── Change role ──
  const handleChangeRole = (u: UserRow, newRole: string) => {
    setConfirmModal({
      title: "Thay đổi quyền hạn",
      message: `Đổi quyền của ${u.name} từ "${roleLabel(u.role)}" sang "${roleLabel(newRole)}"?`,
      confirmLabel: "Xác nhận",
      onConfirm: async () => {
        setModalLoading(true);
        try {
          const { data } = await api.patch(`/admin/users/${u.id}/role`, { role: newRole });
          if (data.success) {
            showToast("success", "Cập nhật quyền hạn thành công.");
            setUsers((prev) =>
              prev.map((x) => (x.id === u.id ? { ...x, role: data.data.role } : x))
            );
            if (selectedUser?.user.id === u.id) {
              setSelectedUser((prev) =>
                prev ? { ...prev, user: { ...prev.user, role: data.data.role } } : null
              );
            }
          }
        } catch (e: unknown) {
          showToast("error", getErrMessage(e, "Lỗi thao tác."));
        } finally {
          setModalLoading(false);
          setConfirmModal(null);
        }
      },
    });
  };

  // ── Delete user ──
  const handleDelete = (u: UserRow) => {
    setConfirmModal({
      title: "Xóa tài khoản",
      message: `Hành động này KHÔNG THỂ hoàn tác! Tài khoản ${u.name} (${u.email}) và toàn bộ dữ liệu liên quan sẽ bị xóa vĩnh viễn.`,
      confirmLabel: "Xóa vĩnh viễn",
      danger: true,
      onConfirm: async () => {
        setModalLoading(true);
        try {
          await api.delete(`/admin/users/${u.id}`);
          showToast("success", "Đã xóa tài khoản thành công.");
          setUsers((prev) => prev.filter((x) => x.id !== u.id));
          if (selectedUser?.user.id === u.id) setSelectedUser(null);
        } catch (e: unknown) {
          showToast("error", getErrMessage(e, "Lỗi thao tác."));
        } finally {
          setModalLoading(false);
          setConfirmModal(null);
        }
      },
    });
  };

  // ── Reset password ──
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPwdModal) return;
    setPwdLoading(true);
    setPwdMsg(null);
    try {
      const { data } = await api.post(`/admin/users/${resetPwdModal.id}/reset-password`, {
        new_password: newPassword,
      });
      if (data.success) {
        setPwdMsg({ type: "success", text: data.message });
        setNewPassword("");
        setTimeout(() => {
          setResetPwdModal(null);
          setPwdMsg(null);
        }, 1800);
      }
    } catch (e: unknown) {
      setPwdMsg({ type: "error", text: getErrMessage(e, "Lỗi đặt lại mật khẩu.") });
    } finally {
      setPwdLoading(false);
    }
  };

  if (!authUser) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]" aria-busy="true" role="status">
        <Loader2 className="w-7 h-7 animate-spin text-primary" aria-hidden="true" />
      </div>
    );
  }

  if (authUser.role !== "admin") {
    return null;
  }

  return (
    <div className="max-w-7xl mx-auto py-6 sm:py-8 px-2 sm:px-4 space-y-6">
      {/* Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={cn(
            "fixed top-5 right-5 z-[100] flex items-center gap-2.5 px-4 py-3 rounded-xl text-sm font-medium shadow-lg border bg-card",
            toast.type === "success"
              ? "text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
              : "text-rose-700 dark:text-rose-300 border-rose-500/30"
          )}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Header + Tab Switcher */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
        <div className="flex items-center gap-3.5 min-w-0">
          <span
            className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0"
            aria-hidden="true"
          >
            {activeTab === "live" ? (
              <Activity className="w-5 h-5" />
            ) : (
              <UserCog className="w-5 h-5" />
            )}
          </span>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground truncate">
              {activeTab === "live" ? "Giám sát trực tiếp" : "Quản lý người dùng"}
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              {activeTab === "live"
                ? "Theo dõi người online, bài đang làm, IP truy cập và lưu lượng hệ thống"
                : "Xem và quản trị toàn bộ tài khoản trong hệ thống"}
            </p>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Chế độ quản trị"
          className="inline-flex p-1 rounded-xl bg-secondary border border-border self-start sm:self-auto shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "users"}
            onClick={() => setActiveTab("users")}
            className={cn(
              "inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-200 cursor-pointer whitespace-nowrap",
              activeTab === "users"
                ? "bg-card text-foreground border border-border shadow-2xs"
                : "text-muted-foreground hover:text-foreground border border-transparent"
            )}
          >
            <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Quản lý người dùng</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "live"}
            onClick={() => setActiveTab("live")}
            className={cn(
              "inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-200 cursor-pointer whitespace-nowrap",
              activeTab === "live"
                ? "bg-card text-foreground border border-border shadow-2xs"
                : "text-muted-foreground hover:text-foreground border border-transparent"
            )}
          >
            <span
              className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse motion-reduce:animate-none shrink-0"
              aria-hidden="true"
            />
            <span>Giám sát trực tiếp</span>
          </button>
        </div>
      </header>

      {activeTab === "live" ? (
        <LiveMonitorPanel />
      ) : (
        <>
          {/* Overview Stats */}
          {overview && (
            <section aria-label="Tổng quan tài khoản">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
                {[
                  { label: "Tổng người dùng", value: overview.total_users, color: "text-primary" },
                  {
                    label: "Mới trong tuần",
                    value: overview.new_users_week,
                    color: "text-emerald-700 dark:text-emerald-300",
                  },
                  { label: "Lượt thi", value: overview.total_attempts, color: "text-foreground" },
                  {
                    label: "Tài khoản bị khóa",
                    value: overview.banned_users,
                    color: "text-rose-700 dark:text-rose-300",
                  },
                  {
                    label: "Quản trị viên",
                    value: overview.admin_users,
                    color: "text-amber-700 dark:text-amber-300",
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="p-4 rounded-2xl bg-card border border-border text-center transition-colors duration-200 hover:border-primary/30"
                  >
                    <p
                      className={cn(
                        "text-2xl sm:text-3xl font-bold font-mono tabular-nums leading-none",
                        stat.color
                      )}
                    >
                      {stat.value}
                    </p>
                    <p className="text-xs font-medium text-muted-foreground mt-2">{stat.label}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Main content: list + detail panel */}
          <div className={cn("flex gap-5", selectedUser || detailLoading ? "flex-col lg:flex-row" : "")}>
            {/* Users Table */}
            <section
              aria-label="Danh sách người dùng"
              aria-busy={loading}
              className={cn(
                "flex-1 min-w-0 space-y-4",
                selectedUser || detailLoading ? "lg:w-1/2" : "w-full"
              )}
            >
              {/* Filters */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <Search
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Tìm người dùng theo tên hoặc email"
                    placeholder="Tìm theo tên hoặc email..."
                    className="w-full pl-10 pr-4 py-2.5 bg-card border border-border rounded-xl text-sm text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-colors"
                  />
                </div>
                <select
                  value={roleFilter}
                  onChange={(e) => {
                    setRoleFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Lọc theo vai trò"
                  className="bg-card border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary cursor-pointer"
                >
                  <option value="">Tất cả vai trò</option>
                  <option value="admin">Quản trị</option>
                  <option value="teacher">Giáo viên</option>
                  <option value="student">Học sinh</option>
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Lọc theo trạng thái"
                  className="bg-card border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary cursor-pointer"
                >
                  <option value="">Tất cả trạng thái</option>
                  <option value="active">Hoạt động</option>
                  <option value="banned">Bị khóa</option>
                </select>
                <button
                  type="button"
                  onClick={fetchUsers}
                  className="p-2.5 rounded-xl border border-border bg-card hover:bg-secondary transition-colors duration-200 text-muted-foreground hover:text-foreground cursor-pointer"
                  title="Làm mới"
                  aria-label="Làm mới danh sách người dùng"
                >
                  <RefreshCcw className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {/* Table */}
              <div className="bg-card border border-border rounded-2xl overflow-hidden">
                {loading ? (
                  <div className="flex items-center justify-center py-16">
                    <Loader2 className="w-7 h-7 animate-spin text-primary" aria-hidden="true" />
                  </div>
                ) : users.length === 0 ? (
                  <div className="py-16 text-center">
                    <Users
                      className="w-10 h-10 text-muted-foreground mx-auto mb-3 opacity-40"
                      aria-hidden="true"
                    />
                    <p className="text-sm text-muted-foreground">Không tìm thấy tài khoản nào.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border bg-secondary/40">
                          <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                            Người dùng
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden sm:table-cell">
                            Vai trò
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden md:table-cell">
                            Ngày đăng ký
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden lg:table-cell">
                            Lượt thi
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                            Trạng thái
                          </th>
                          <th className="px-4 py-3" aria-label="Chi tiết" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {users.map((u) => (
                          <tr
                            key={u.id}
                            className={cn(
                              "hover:bg-secondary/40 transition-colors duration-150 cursor-pointer",
                              selectedUser?.user.id === u.id && "bg-primary/[0.05]"
                            )}
                            onClick={() => openDetail(u)}
                          >
                            <td className="px-4 py-3.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openDetail(u);
                                }}
                                className="flex items-center gap-3 text-left w-full min-w-0 cursor-pointer"
                              >
                                <span
                                  className="w-9 h-9 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0 text-primary text-xs font-bold"
                                  aria-hidden="true"
                                >
                                  {u.name.charAt(0).toUpperCase()}
                                </span>
                                <span className="min-w-0 block">
                                  <span className="block font-semibold text-foreground truncate">
                                    {u.name}
                                  </span>
                                  <span className="block text-xs text-muted-foreground truncate">
                                    {u.email}
                                  </span>
                                </span>
                              </button>
                            </td>
                            <td className="px-4 py-3.5 hidden sm:table-cell">
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold whitespace-nowrap",
                                  roleBadge(u.role)
                                )}
                              >
                                {roleIcon(u.role)}
                                <span>{roleLabel(u.role)}</span>
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-muted-foreground font-mono tabular-nums text-xs hidden md:table-cell whitespace-nowrap">
                              {fmtDate(u.created_at)}
                            </td>
                            <td className="px-4 py-3.5 text-foreground font-mono tabular-nums text-xs hidden lg:table-cell">
                              {u.attempts_count}
                            </td>
                            <td className="px-4 py-3.5">
                              {u.is_banned ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25 whitespace-nowrap">
                                  <Ban className="w-3 h-3 shrink-0" aria-hidden="true" />
                                  <span>Bị khóa</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 whitespace-nowrap">
                                  <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                                  <span>Hoạt động</span>
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3.5">
                              <ChevronRight
                                className="w-4 h-4 text-muted-foreground"
                                aria-hidden="true"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Pagination */}
              {pagination && pagination.last_page > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-muted-foreground">
                  <p className="font-mono tabular-nums">
                    Hiển thị {pagination.from}–{pagination.to} trong {pagination.total} tài khoản
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => p - 1)}
                      className="px-3.5 py-1.5 rounded-xl border border-border bg-card text-foreground hover:bg-secondary disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-200 cursor-pointer font-semibold text-xs"
                    >
                      Trước
                    </button>
                    <button
                      type="button"
                      disabled={page >= pagination.last_page}
                      onClick={() => setPage((p) => p + 1)}
                      className="px-3.5 py-1.5 rounded-xl border border-border bg-card text-foreground hover:bg-secondary disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-200 cursor-pointer font-semibold text-xs"
                    >
                      Sau
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Detail Panel */}
            {(selectedUser || detailLoading) && (
              <aside
                aria-label="Chi tiết người dùng"
                aria-busy={detailLoading}
                className="lg:w-[380px] shrink-0 bg-card border border-border rounded-2xl p-5 space-y-5 self-start"
              >
                {detailLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="w-7 h-7 animate-spin text-primary" aria-hidden="true" />
                  </div>
                ) : (
                  selectedUser && (
                    <>
                      {/* Header with close */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div
                            className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary text-lg font-bold shrink-0"
                            aria-hidden="true"
                          >
                            {selectedUser.user.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <h2 className="font-bold text-foreground text-base truncate">
                              {selectedUser.user.name}
                            </h2>
                            <p className="text-xs text-muted-foreground truncate">
                              {selectedUser.user.email}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedUser(null)}
                          aria-label="Đóng bảng chi tiết người dùng"
                          className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
                        >
                          <X className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold whitespace-nowrap",
                            roleBadge(selectedUser.user.role)
                          )}
                        >
                          {roleIcon(selectedUser.user.role)}
                          <span>{roleLabel(selectedUser.user.role)}</span>
                        </span>
                        {selectedUser.user.is_banned && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25 whitespace-nowrap">
                            <Ban className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>Bị khóa</span>
                          </span>
                        )}
                      </div>

                      {/* Meta info */}
                      <div className="grid grid-cols-2 gap-2.5 text-sm">
                        <div className="p-3 bg-secondary/45 border border-border/70 rounded-xl">
                          <p className="text-xs text-muted-foreground mb-0.5">Ngày đăng ký</p>
                          <p className="font-mono tabular-nums font-semibold text-foreground text-xs">
                            {fmtDate(selectedUser.user.created_at)}
                          </p>
                        </div>
                        <div className="p-3 bg-secondary/45 border border-border/70 rounded-xl">
                          <p className="text-xs text-muted-foreground mb-0.5">Đăng nhập lần cuối</p>
                          <p className="font-mono tabular-nums font-semibold text-foreground text-xs">
                            {fmtDate(selectedUser.user.last_login_at)}
                          </p>
                        </div>
                        <div className="p-3 bg-secondary/45 border border-border/70 rounded-xl col-span-2">
                          <p className="text-xs text-muted-foreground mb-0.5">Tổng số lượt thi</p>
                          <p className="font-mono tabular-nums font-semibold text-foreground text-sm">
                            {selectedUser.user.attempts_count} lượt
                          </p>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="space-y-2.5">
                        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                          Thao tác
                        </h3>

                        {/* Toggle ban */}
                        <button
                          type="button"
                          onClick={() => handleToggleBan(selectedUser.user)}
                          className={cn(
                            "w-full flex items-center gap-2.5 px-4 py-2.5 rounded-xl border text-sm font-semibold transition-colors duration-200 cursor-pointer",
                            selectedUser.user.is_banned
                              ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15"
                              : "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/15"
                          )}
                        >
                          {selectedUser.user.is_banned ? (
                            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                          ) : (
                            <Ban className="w-4 h-4 shrink-0" aria-hidden="true" />
                          )}
                          <span>
                            {selectedUser.user.is_banned ? "Mở khóa tài khoản" : "Khóa tài khoản"}
                          </span>
                        </button>

                        {/* Change role */}
                        <div className="flex items-center gap-2">
                          <ShieldCheck
                            className="w-4 h-4 text-muted-foreground shrink-0"
                            aria-hidden="true"
                          />
                          <select
                            value={selectedUser.user.role}
                            onChange={(e) => handleChangeRole(selectedUser.user, e.target.value)}
                            aria-label="Đổi vai trò người dùng"
                            className="flex-1 bg-card border border-border rounded-xl px-3 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary cursor-pointer"
                          >
                            <option value="student">Học sinh</option>
                            <option value="teacher">Giáo viên</option>
                            <option value="admin">Quản trị viên</option>
                          </select>
                          <span className="text-xs text-muted-foreground whitespace-nowrap">
                            Đổi vai trò
                          </span>
                        </div>

                        {/* Reset password */}
                        <button
                          type="button"
                          onClick={() => {
                            setResetPwdModal(selectedUser.user);
                            setNewPassword("");
                            setPwdMsg(null);
                          }}
                          className="w-full flex items-center gap-2.5 px-4 py-2.5 rounded-xl border border-border bg-card hover:bg-secondary text-foreground text-sm font-semibold transition-colors duration-200 cursor-pointer"
                        >
                          <KeyRound
                            className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0"
                            aria-hidden="true"
                          />
                          <span>Đặt lại mật khẩu</span>
                        </button>

                        {/* Delete */}
                        <button
                          type="button"
                          onClick={() => handleDelete(selectedUser.user)}
                          className="w-full flex items-center gap-2.5 px-4 py-2.5 rounded-xl border border-rose-500/25 bg-rose-500/5 hover:bg-rose-500/15 text-rose-700 dark:text-rose-300 text-sm font-semibold transition-colors duration-200 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>Xóa tài khoản vĩnh viễn</span>
                        </button>
                      </div>

                      {/* History */}
                      {selectedUser.history.length > 0 && (
                        <div>
                          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
                            <TrendingUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Lịch sử thi gần đây</span>
                          </h3>
                          <div className="space-y-2">
                            {selectedUser.history.map((h, i) => (
                              <div
                                key={i}
                                className="flex items-center justify-between p-3 bg-secondary/40 border border-border/60 rounded-xl text-xs gap-2"
                              >
                                <p className="font-medium text-foreground truncate flex-1 min-w-0">
                                  {h.quiz_title || "Đề thi"}
                                </p>
                                <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                                  <span
                                    className={cn(
                                      "font-bold",
                                      h.score >= 50
                                        ? "text-emerald-700 dark:text-emerald-300"
                                        : "text-rose-700 dark:text-rose-300"
                                    )}
                                  >
                                    {h.score}/100
                                  </span>
                                  <span className="text-muted-foreground">
                                    {fmtTime(h.time_taken_seconds)}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )
                )}
              </aside>
            )}
          </div>

          {/* Confirm Modal */}
          {confirmModal && (
            <ConfirmModal
              title={confirmModal.title}
              message={confirmModal.message}
              confirmLabel={confirmModal.confirmLabel}
              danger={confirmModal.danger}
              loading={modalLoading}
              onConfirm={confirmModal.onConfirm}
              onCancel={() => setConfirmModal(null)}
            />
          )}

          {/* Reset Password Modal */}
          {resetPwdModal && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="reset-pwd-title"
            >
              <div className="bg-card border border-border rounded-2xl shadow-2xl p-6 max-w-sm w-full">
                <h2 id="reset-pwd-title" className="text-lg font-bold text-foreground mb-1">
                  Đặt lại mật khẩu
                </h2>
                <p className="text-sm text-muted-foreground mb-5">
                  Tài khoản: <span className="font-semibold text-foreground">{resetPwdModal.name}</span>
                </p>
                <form onSubmit={handleResetPassword} className="space-y-4">
                  <div>
                    <label
                      htmlFor="admin-new-password"
                      className="block text-xs font-semibold text-foreground mb-1.5"
                    >
                      Mật khẩu mới (tối thiểu 6 ký tự)
                    </label>
                    <input
                      id="admin-new-password"
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                      minLength={6}
                      placeholder="Nhập mật khẩu mới..."
                      className="w-full bg-background border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary text-foreground placeholder:text-muted-foreground rounded-xl px-4 py-2.5 outline-none transition-colors text-sm"
                    />
                  </div>
                  {pwdMsg && (
                    <div
                      role="status"
                      aria-live="polite"
                      className={cn(
                        "flex items-center gap-2 p-3 rounded-xl text-sm border",
                        pwdMsg.type === "success"
                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                          : "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25"
                      )}
                    >
                      {pwdMsg.type === "success" ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>{pwdMsg.text}</span>
                    </div>
                  )}
                  <div className="flex gap-2.5 justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => setResetPwdModal(null)}
                      className="px-4 py-2 rounded-xl border border-border bg-secondary text-foreground text-sm font-semibold hover:bg-secondary/80 transition-colors duration-200 cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      disabled={pwdLoading || !newPassword}
                      className="px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-semibold transition-colors duration-200 disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
                    >
                      {pwdLoading && (
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                      )}
                      <span>Xác nhận</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
