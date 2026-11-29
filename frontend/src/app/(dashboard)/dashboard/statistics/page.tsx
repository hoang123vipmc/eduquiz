"use client";

import React, { useEffect, useState } from "react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Legend } from 'recharts';
import { Target, Clock, Flame, Loader2, Trophy, BrainCircuit, BarChart2 } from "lucide-react";
import api from "@/lib/axios";

export default function StatisticsPage() {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const { data } = await api.get('/user/stats');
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
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Đang tải dữ liệu thống kê...</p>
      </div>
    );
  }

  if (!stats) return null;

  return (
    <div className="space-y-6 pb-12">
      <div className="flex items-center gap-3.5 pb-4 border-b border-border">
        <div className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
          <BrainCircuit className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">Thống kê học tập</h1>
          <p className="text-muted-foreground text-xs sm:text-sm mt-0.5">Phân tích hiệu suất và tiến độ của bạn theo thời gian</p>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-card border border-border rounded-xl p-4 sm:p-5 shadow-2xs flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-muted-foreground">Tổng bài thi</p>
            <h4 className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-foreground">{stats.total_quizzes}</h4>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 sm:p-5 shadow-2xs flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
            <Target className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-muted-foreground">Độ chính xác</p>
            <h4 className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-foreground">{stats.accuracy}%</h4>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 sm:p-5 shadow-2xs flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-secondary border border-border flex items-center justify-center text-foreground shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-muted-foreground">Thời gian học</p>
            <h4 className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-foreground">{Math.round(stats.total_time_seconds / 60)} phút</h4>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 sm:p-5 shadow-2xs flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-muted-foreground">Chuỗi ngày</p>
            <h4 className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-foreground">{stats.streak_days} ngày</h4>
          </div>
        </div>
      </div>

      {/* Charts */}
      {stats.trend && stats.trend.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
          {/* Accuracy Trend */}
          <div className="bg-card border border-border rounded-xl p-4 sm:p-6 shadow-2xs">
            <h3 className="text-base font-semibold tracking-tight text-foreground mb-4 sm:mb-6">Biến thiên độ chính xác (7 ngày)</h3>
            <div className="h-[260px] sm:h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats.trend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorAccuracy" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#059669" stopOpacity={0.25}/>
                      <stop offset="95%" stopColor="#059669" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-border opacity-60" vertical={false} />
                  <XAxis dataKey="date" stroke="currentColor" className="text-muted-foreground text-xs" tickLine={false} axisLine={false} />
                  <YAxis stroke="currentColor" className="text-muted-foreground text-xs" tickLine={false} axisLine={false} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: 'var(--card)', borderColor: 'var(--border)', borderRadius: '10px', color: 'var(--foreground)' }}
                    itemStyle={{ color: '#059669', fontWeight: '600' }}
                  />
                  <Area type="monotone" dataKey="accuracy" name="Độ chính xác (%)" stroke="#059669" strokeWidth={2.5} fillOpacity={1} fill="url(#colorAccuracy)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Time & Activity Bar Chart */}
          <div className="bg-card border border-border rounded-xl p-4 sm:p-6 shadow-2xs">
            <h3 className="text-base font-semibold tracking-tight text-foreground mb-4 sm:mb-6">Thời gian học tập (Phút)</h3>
            <div className="h-[260px] sm:h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.trend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-border opacity-60" vertical={false} />
                  <XAxis dataKey="date" stroke="currentColor" className="text-muted-foreground text-xs" tickLine={false} axisLine={false} />
                  <YAxis stroke="currentColor" className="text-muted-foreground text-xs" tickLine={false} axisLine={false} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: 'var(--card)', borderColor: 'var(--border)', borderRadius: '10px', color: 'var(--foreground)' }}
                    cursor={{ fill: 'var(--muted)', opacity: 0.4 }}
                  />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '16px' }} />
                  <Bar dataKey="time_minutes" name="Thời gian (Phút)" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="quizzes" name="Số bài đã làm" fill="#d97706" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-card border border-dashed border-border rounded-xl p-8 sm:p-12 text-center shadow-2xs">
          <div className="w-12 h-12 bg-secondary border border-border rounded-lg flex items-center justify-center mx-auto mb-3.5">
            <BarChart2 className="w-6 h-6 text-muted-foreground" />
          </div>
          <h3 className="text-base font-semibold text-foreground mb-1.5">Chưa có đủ dữ liệu thống kê</h3>
          <p className="text-muted-foreground text-xs sm:text-sm max-w-md mx-auto">
            Hệ thống cần bạn hoàn thành thêm một số bài thi để có thể vẽ biểu đồ phân tích. Hãy tiếp tục luyện tập nhé!
          </p>
        </div>
      )}
    </div>
  );
}
