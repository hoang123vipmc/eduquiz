"use client";

import React, { useEffect, useState } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Legend,
} from "recharts";
import {
  Target,
  Clock,
  Flame,
  Loader2,
  Trophy,
  BrainCircuit,
  BarChart2,
  TrendingUp,
} from "lucide-react";
import api from "@/lib/axios";

interface TrendPoint {
  date: string;
  accuracy: number;
  time_minutes: number;
  quizzes: number;
}

interface StatsData {
  total_quizzes: number;
  accuracy: number;
  total_time_seconds: number;
  streak_days: number;
  trend?: TrendPoint[];
}

export default function StatisticsPage() {
  const [stats, setStats] = useState<StatsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const { data } = await api.get("/user/stats");
        if (data.success) {
          setStats(data.data);
        }
      } catch (error) {
        console.error("Error fetching stats:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchStats();
  }, []);

  if (loading) {
    return (
      <div
        className="flex flex-col items-center justify-center min-h-[400px] gap-3"
        aria-busy="true"
        role="status"
      >
        <Loader2 className="w-7 h-7 animate-spin text-primary" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">Đang tải dữ liệu thống kê...</p>
      </div>
    );
  }

  if (!stats) return null;

  const kpis = [
    {
      label: "Tổng bài thi",
      value: String(stats.total_quizzes),
      suffix: "bài",
      icon: Trophy,
      iconClass: "bg-primary/10 text-primary border-primary/20",
    },
    {
      label: "Độ chính xác",
      value: `${stats.accuracy}%`,
      suffix: "",
      icon: Target,
      iconClass:
        "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
    },
    {
      label: "Thời gian học",
      value: String(Math.round(stats.total_time_seconds / 60)),
      suffix: "phút",
      icon: Clock,
      iconClass: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20",
    },
    {
      label: "Chuỗi ngày",
      value: String(stats.streak_days),
      suffix: "ngày",
      icon: Flame,
      iconClass:
        "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
    },
  ];

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <header className="flex items-center gap-3.5 pb-4 border-b border-border">
        <span
          className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0"
          aria-hidden="true"
        >
          <BrainCircuit className="w-5 h-5" />
        </span>
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground truncate">
            Thống kê học tập
          </h1>
          <p className="text-muted-foreground text-xs sm:text-sm mt-0.5">
            Phân tích hiệu suất và tiến độ của bạn theo thời gian
          </p>
        </div>
      </header>

      {/* KPI Bento Strip */}
      <section aria-label="Chỉ số tổng quan">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          {kpis.map(({ label, value, suffix, icon: Icon, iconClass }) => (
            <div
              key={label}
              className="bg-card border border-border rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3 transition-colors duration-200 hover:border-primary/30 min-w-0"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-muted-foreground truncate">
                  {label}
                </p>
                <span
                  className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${iconClass}`}
                  aria-hidden="true"
                >
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className="text-2xl sm:text-[26px] font-bold font-mono tabular-nums text-foreground leading-none truncate">
                  {value}
                </span>
                {suffix && (
                  <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
                    {suffix}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Charts */}
      {stats.trend && stats.trend.length > 0 ? (
        <section
          aria-label="Biểu đồ xu hướng học tập"
          className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5"
        >
          {/* Accuracy Trend */}
          <div className="bg-card border border-border rounded-2xl p-4 sm:p-6 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-5 pb-3 border-b border-border/70">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 flex items-center justify-center shrink-0"
                  aria-hidden="true"
                >
                  <TrendingUp className="w-4 h-4" />
                </span>
                <h2 className="text-sm sm:text-base font-bold tracking-tight text-foreground truncate">
                  Biến thiên độ chính xác (7 ngày)
                </h2>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-muted-foreground whitespace-nowrap shrink-0">
                Đơn vị: %
              </span>
            </div>
            <div className="h-[260px] sm:h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={stats.trend}
                  margin={{ top: 10, right: 10, left: -16, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="colorAccuracy" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#059669" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border)"
                    strokeOpacity={0.8}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: "var(--border)" }}
                  />
                  <YAxis
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    domain={[0, 100]}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--card)",
                      borderColor: "var(--border)",
                      borderWidth: "1px",
                      borderStyle: "solid",
                      borderRadius: "12px",
                      color: "var(--foreground)",
                      boxShadow: "var(--shadow-elevated)",
                    }}
                    labelStyle={{
                      color: "var(--foreground)",
                      fontWeight: 600,
                      fontSize: "12px",
                      marginBottom: "4px",
                    }}
                    itemStyle={{
                      color: "#10b981",
                      fontWeight: 600,
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="accuracy"
                    name="Độ chính xác (%)"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#colorAccuracy)"
                    activeDot={{ r: 5, stroke: "var(--card)", strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Time & Activity Bar Chart */}
          <div className="bg-card border border-border rounded-2xl p-4 sm:p-6 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-5 pb-3 border-b border-border/70">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-8 h-8 rounded-lg bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0"
                  aria-hidden="true"
                >
                  <BarChart2 className="w-4 h-4" />
                </span>
                <h2 className="text-sm sm:text-base font-bold tracking-tight text-foreground truncate">
                  Thời gian học tập &amp; Số bài làm
                </h2>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-muted-foreground whitespace-nowrap shrink-0">
                7 ngày gần nhất
              </span>
            </div>
            <div className="h-[260px] sm:h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stats.trend}
                  margin={{ top: 10, right: 10, left: -16, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border)"
                    strokeOpacity={0.8}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: "var(--border)" }}
                  />
                  <YAxis
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--card)",
                      borderColor: "var(--border)",
                      borderWidth: "1px",
                      borderStyle: "solid",
                      borderRadius: "12px",
                      color: "var(--foreground)",
                      boxShadow: "var(--shadow-elevated)",
                    }}
                    labelStyle={{
                      color: "var(--foreground)",
                      fontWeight: 600,
                      fontSize: "12px",
                      marginBottom: "4px",
                    }}
                    itemStyle={{
                      fontSize: "12px",
                      fontWeight: 600,
                    }}
                    cursor={{ fill: "var(--muted)", opacity: 0.45 }}
                  />
                  <Legend
                    iconType="circle"
                    wrapperStyle={{ fontSize: "12px", paddingTop: "14px" }}
                    formatter={(value) => (
                      <span style={{ color: "var(--foreground)" }}>{value}</span>
                    )}
                  />
                  <Bar
                    dataKey="time_minutes"
                    name="Thời gian (Phút)"
                    fill="var(--primary)"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="quizzes"
                    name="Số bài đã làm"
                    fill="#d97706"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>
      ) : (
        <div className="bg-card border border-dashed border-border rounded-2xl p-8 sm:p-12 text-center">
          <div
            className="w-12 h-12 bg-secondary border border-border rounded-lg flex items-center justify-center mx-auto mb-3.5"
            aria-hidden="true"
          >
            <BarChart2 className="w-6 h-6 text-muted-foreground" />
          </div>
          <h2 className="text-base font-bold text-foreground mb-1.5">
            Chưa có đủ dữ liệu thống kê
          </h2>
          <p className="text-muted-foreground text-xs sm:text-sm max-w-md mx-auto">
            Hệ thống cần bạn hoàn thành thêm một số bài thi để có thể vẽ biểu đồ phân tích. Hãy tiếp tục luyện tập nhé!
          </p>
        </div>
      )}
    </div>
  );
}
