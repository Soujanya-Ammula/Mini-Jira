import React, { useState, useEffect } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import { FiFolder, FiCheckSquare, FiCheckCircle, FiUsers } from 'react-icons/fi';
import { dashboardService, authService } from '../services/api';
import PerformanceRewardsSection from '../components/PerformanceRewardsSection';

const CustomTooltip = ({ active, payload }) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <div className="bg-white px-3.5 py-2.5 rounded-xl border border-slate-200 shadow-lg text-xs space-y-1">
        <div className="font-semibold text-slate-900 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: data.color }}></span>
          {data.name}
        </div>
        <div className="text-slate-500 tabular-nums">
          <span className="font-semibold text-slate-900">{data.value}</span> tasks ({data.percentage}%)
        </div>
      </div>
    );
  }
  return null;
};

export default function Dashboard() {
  const [stats, setStats] = useState({
    total_projects: 0,
    active_tasks: 0,
    team_size: 0,
    todo_tasks: 0,
    in_progress_tasks: 0,
    done_tasks: 0,
  });
  const [userName, setUserName] = useState('');
  const [chartType, setChartType] = useState('both');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function loadDashboard() {
      try {
        const [statsData, meData] = await Promise.all([
          dashboardService.getStats(),
          authService.getMe().catch(() => null),
        ]);
        setStats(statsData);
        if (meData?.full_name) {
          setUserName(meData.full_name.split(' ')[0]);
        }
      } catch (err) {
        console.error('Failed to load dashboard statistics', err);
        setError('Could not load workspace statistics.');
      } finally {
        setLoading(false);
      }
    }
    loadDashboard();
  }, []);

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  };

  const todayLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  const totalTasks = stats.todo_tasks + stats.in_progress_tasks + stats.done_tasks;
  const getPercentage = (value) => {
    if (totalTasks === 0) return 0;
    return Math.round((value / totalTasks) * 100);
  };

  const completionRate = getPercentage(stats.done_tasks);

  const chartData = [
    { name: 'To Do', value: stats.todo_tasks, color: '#94a3b8', percentage: getPercentage(stats.todo_tasks) },
    { name: 'In Progress', value: stats.in_progress_tasks, color: '#2563eb', percentage: getPercentage(stats.in_progress_tasks) },
    { name: 'Done', value: stats.done_tasks, color: '#10b981', percentage: getPercentage(stats.done_tasks) },
  ];

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-1">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {getGreeting()}{userName ? `, ${userName}` : ''}
          </h1>
          <p className="text-xs text-slate-500 mt-1">{todayLabel}</p>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-600 text-xs font-medium">
          {error}
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Total Projects"
          value={loading ? '—' : stats.total_projects}
          icon={<FiFolder className="w-4 h-4 text-blue-600" />}
          iconBg="bg-blue-50"
        />
        <KpiCard
          label="Active Tasks"
          value={loading ? '—' : stats.active_tasks}
          icon={<FiCheckSquare className="w-4 h-4 text-amber-600" />}
          iconBg="bg-amber-50"
        />
        <KpiCard
          label="Team Members"
          value={loading ? '—' : stats.team_size}
          icon={<FiUsers className="w-4 h-4 text-indigo-600" />}
          iconBg="bg-indigo-50"
        />
        <KpiCard
          label="Completion Rate"
          value={loading ? '—' : `${completionRate}%`}
          icon={<FiCheckCircle className="w-4 h-4 text-emerald-600" />}
          iconBg="bg-emerald-50"
        />
      </div>

      {/* Task Distribution Card */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-5">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Task Status Distribution</h2>
            <p className="text-xs text-slate-500 mt-0.5">Current task volume across workflow stages</p>
          </div>

          {totalTasks > 0 && (
            <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg text-xs font-medium text-slate-600">
              {[
                { id: 'both', label: 'Split' },
                { id: 'donut', label: 'Donut' },
                { id: 'bar', label: 'Bar' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setChartType(opt.id)}
                  className={`px-3 py-1.5 rounded-md transition cursor-pointer ${
                    chartType === opt.id
                      ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                      : 'hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {loading ? (
          <div className="text-slate-500 text-xs py-8 text-center">Loading chart data...</div>
        ) : totalTasks === 0 ? (
          <div className="text-slate-500 text-xs py-10 text-center border border-dashed border-slate-200 rounded-xl">
            No tasks in this workspace yet. Create tasks in Issues &amp; Tasks to see distribution metrics.
          </div>
        ) : (
          <div className="space-y-5">
            <div className={`grid gap-5 ${chartType === 'both' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'}`}>
              {(chartType === 'donut' || chartType === 'both') && (
                <div className="bg-slate-50/70 p-5 rounded-xl border border-slate-200/70 flex flex-col items-center justify-center relative">
                  <span className="text-[11px] font-semibold text-slate-500 mb-2 self-start">
                    Share by status
                  </span>
                  <div className="w-full h-56 relative flex items-center justify-center">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Tooltip content={<CustomTooltip />} />
                        <Pie
                          data={chartData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={86}
                          paddingAngle={3}
                          cornerRadius={4}
                        >
                          {chartData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} stroke="#ffffff" strokeWidth={2} />
                          ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <span className="text-2xl font-bold text-slate-900 tabular-nums leading-none">
                        {totalTasks}
                      </span>
                      <span className="text-[11px] font-medium text-slate-400 mt-1">Tasks</span>
                    </div>
                  </div>
                </div>
              )}

              {(chartType === 'bar' || chartType === 'both') && (
                <div className="bg-slate-50/70 p-5 rounded-xl border border-slate-200/70 flex flex-col">
                  <span className="text-[11px] font-semibold text-slate-500 mb-2">
                    Count by status
                  </span>
                  <div className="w-full h-56 pt-2">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData} margin={{ top: 8, right: 12, left: -24, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                        <XAxis
                          dataKey="name"
                          tick={{ fill: '#64748b', fontSize: 11, fontWeight: 500 }}
                          axisLine={{ stroke: '#e2e8f0' }}
                          tickLine={false}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fill: '#94a3b8', fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(37, 99, 235, 0.04)' }} />
                        <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={44}>
                          {chartData.map((entry, index) => (
                            <Cell key={`bar-${index}`} fill={entry.color} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {chartData.map((item) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between px-4 py-3 bg-slate-50/80 rounded-xl border border-slate-200/70 text-xs"
                >
                  <span className="font-medium text-slate-700 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }}></span>
                    {item.name}
                  </span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {item.value}{' '}
                    <span className="text-slate-400 font-normal">({item.percentage}%)</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Employee Performance & Rewards */}
      <PerformanceRewardsSection />
    </div>
  );
}

function KpiCard({ label, value, icon, iconBg }) {
  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 flex items-center justify-between">
      <div>
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{value}</p>
      </div>
      <div className={`w-10 h-10 rounded-xl ${iconBg} flex items-center justify-center`}>
        {icon}
      </div>
    </div>
  );
}
