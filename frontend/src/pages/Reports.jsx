import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  FiFolder,
  FiCheckCircle,
  FiClock,
  FiAlertCircle,
  FiTrendingUp,
  FiDownload,
} from 'react-icons/fi';
import { reportsService, projectsService } from '../services/api';

const PRIORITY_STYLES = {
  high: 'bg-rose-50 text-rose-700 border-rose-200',
  medium: 'bg-amber-50 text-amber-700 border-amber-200',
  low: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export default function Reports() {
  const navigate = useNavigate();
  const [analytics, setAnalytics] = useState(null);
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [donutMode, setDonutMode] = useState('status'); // 'status' | 'priority'
  const [activeReportTab, setActiveReportTab] = useState('projects'); // projects, developers, overdue, pending
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async (projId) => {
    setLoading(true);
    setError('');
    try {
      const data = await reportsService.getAnalytics(projId || null);
      setAnalytics(data);
    } catch (err) {
      setError(err.message || 'Failed to load analytics report.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    projectsService
      .getAll()
      .then((list) => setProjects(list || []))
      .catch(() => {});
    loadAnalytics('');
  }, [loadAnalytics]);

  const handleProjectFilter = (e) => {
    const val = e.target.value;
    setSelectedProjectId(val);
    loadAnalytics(val);
  };

  const handleExportCsv = () => {
    if (!analytics) return;
    const rows = [
      ['Section', 'Key / Role', 'Name', 'Total / Assigned', 'Completed', 'Pending', 'Overdue', 'Completion %', 'Points'],
      ...analytics.project_progress.map((p) => [
        'Project',
        p.key,
        p.name,
        p.total_tasks,
        p.completed_tasks,
        p.pending_tasks,
        p.overdue_tasks,
        `${p.completion_rate}%`,
        '',
      ]),
      ...analytics.developer_performance.map((d) => [
        'Developer',
        d.role,
        d.full_name,
        d.assigned_tasks,
        d.completed_tasks,
        d.pending_tasks,
        d.overdue_tasks,
        `${d.completion_rate}%`,
        d.points,
      ]),
    ];

    const csv = rows
      .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mini-jira-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const summary = analytics?.summary || {
    total_projects: 0,
    total_tasks: 0,
    completed_tasks: 0,
    pending_tasks: 0,
    overdue_tasks: 0,
    completion_rate: 0,
  };

  const donutData =
    donutMode === 'status'
      ? analytics?.status_distribution || []
      : analytics?.priority_distribution || [];

  const reportTabs = [
    { id: 'projects', label: 'Project Progress', count: analytics?.project_progress?.length || 0 },
    { id: 'developers', label: 'Developer Performance', count: analytics?.developer_performance?.length || 0 },
    { id: 'overdue', label: 'Overdue Tasks', count: analytics?.overdue_tasks_list?.length || 0 },
    { id: 'pending', label: 'Pending Tasks', count: analytics?.pending_tasks_list?.length || 0 },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Reports &amp; Analytics</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Project progress, task completion rates, overdue items, and developer performance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedProjectId}
            onChange={handleProjectFilter}
            className="px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none"
          >
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                [{p.key}] {p.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!analytics}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition cursor-pointer disabled:opacity-50"
          >
            <FiDownload className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-600 text-xs font-medium">
          {error}
        </div>
      )}

      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard
          label="Projects"
          value={loading ? '—' : summary.total_projects}
          icon={<FiFolder className="w-4 h-4 text-blue-600" />}
          iconBg="bg-blue-50"
        />
        <StatCard
          label="Completion Rate"
          value={loading ? '—' : `${summary.completion_rate}%`}
          icon={<FiTrendingUp className="w-4 h-4 text-indigo-600" />}
          iconBg="bg-indigo-50"
        />
        <StatCard
          label="Completed Tasks"
          value={loading ? '—' : summary.completed_tasks}
          icon={<FiCheckCircle className="w-4 h-4 text-emerald-600" />}
          iconBg="bg-emerald-50"
        />
        <StatCard
          label="Pending Tasks"
          value={loading ? '—' : summary.pending_tasks}
          icon={<FiClock className="w-4 h-4 text-amber-600" />}
          iconBg="bg-amber-50"
        />
        <StatCard
          label="Overdue Tasks"
          value={loading ? '—' : summary.overdue_tasks}
          icon={<FiAlertCircle className="w-4 h-4 text-rose-600" />}
          iconBg="bg-rose-50"
          danger={summary.overdue_tasks > 0}
        />
      </div>

      {/* Charts Row 1: Project Progress + Task Completion/Priority Donut */}
      {!loading && analytics && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Project Progress Bar Chart */}
            <div className="lg:col-span-7 bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Project Progress Breakdown</h2>
                <p className="text-xs text-slate-500 mt-0.5">Completed, pending, and overdue tasks per project</p>
              </div>
              {analytics.project_progress.length === 0 ? (
                <div className="h-60 flex items-center justify-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                  No project data available.
                </div>
              ) : (
                <div className="w-full h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={analytics.project_progress}
                      margin={{ top: 8, right: 12, left: -20, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                      <XAxis
                        dataKey="key"
                        tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }}
                        axisLine={{ stroke: '#e2e8f0' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: '#94a3b8', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar dataKey="completed_tasks" name="Completed" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={32} />
                      <Bar dataKey="pending_tasks" name="Pending" fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={32} />
                      <Bar dataKey="overdue_tasks" name="Overdue" fill="#ef4444" radius={[4, 4, 0, 0]} maxBarSize={32} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Task Completion & Priority Donut */}
            <div className="lg:col-span-5 bg-white p-6 rounded-2xl border border-slate-200 space-y-4 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Task Distribution</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {donutMode === 'status' ? 'Completion status share' : 'Priority breakdown'}
                  </p>
                </div>
                <div className="inline-flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setDonutMode('status')}
                    className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                      donutMode === 'status' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    Status
                  </button>
                  <button
                    type="button"
                    onClick={() => setDonutMode('priority')}
                    className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                      donutMode === 'priority' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    Priority
                  </button>
                </div>
              </div>

              {summary.total_tasks === 0 ? (
                <div className="h-52 flex items-center justify-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                  No tasks recorded yet.
                </div>
              ) : (
                <>
                  <div className="w-full h-52 relative flex items-center justify-center">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Tooltip />
                        <Pie
                          data={donutData}
                          dataKey="count"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={56}
                          outerRadius={82}
                          paddingAngle={3}
                          cornerRadius={4}
                        >
                          {donutData.map((entry, idx) => (
                            <Cell key={idx} fill={entry.color} stroke="#ffffff" strokeWidth={2} />
                          ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <span className="text-2xl font-bold text-slate-900 tabular-nums leading-none">
                        {summary.total_tasks}
                      </span>
                      <span className="text-[11px] text-slate-400 mt-1">Total Tasks</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1">
                    {donutData.map((item) => (
                      <div key={item.name} className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200/70 text-center">
                        <div className="text-[10px] font-medium text-slate-500 flex items-center justify-center gap-1">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }}></span>
                          {item.name}
                        </div>
                        <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">{item.count}</div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Charts Row 2: Developer Performance Chart */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Developer Performance</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Completed vs. pending tasks across active team members
              </p>
            </div>
            {analytics.developer_performance.length === 0 ? (
              <div className="h-56 flex items-center justify-center text-xs text-slate-400">
                No team members found.
              </div>
            ) : (
              <div className="w-full h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.developer_performance}
                    margin={{ top: 8, right: 12, left: -20, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis
                      dataKey="full_name"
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
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="completed_tasks" name="Completed" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={32} />
                    <Bar dataKey="pending_tasks" name="Pending" fill="#f59e0b" radius={[4, 4, 0, 0]} maxBarSize={32} />
                    <Bar dataKey="overdue_tasks" name="Overdue" fill="#ef4444" radius={[4, 4, 0, 0]} maxBarSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Detailed Report Tables */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 pt-3 border-b border-slate-200 flex items-center gap-6 overflow-x-auto">
              {reportTabs.map((tab) => {
                const active = activeReportTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveReportTab(tab.id)}
                    className={`pb-3 text-xs font-semibold border-b-2 transition whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                      active
                        ? 'border-blue-600 text-slate-900'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-md tabular-nums ${
                        active ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Project Progress Table */}
            {activeReportTab === 'projects' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-6">ID</th>
                      <th className="py-3 px-4">Project</th>
                      <th className="py-3 px-4 text-right">Completed</th>
                      <th className="py-3 px-4 text-right">Pending</th>
                      <th className="py-3 px-4 text-right">Overdue</th>
                      <th className="py-3 px-6">Progress</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {analytics.project_progress.map((p) => (
                      <tr
                        key={p.project_id}
                        onClick={() => navigate(`/tasks?project=${p.project_id}`)}
                        className="hover:bg-slate-50 cursor-pointer transition"
                      >
                        <td className="py-3.5 px-6 font-bold text-blue-600 whitespace-nowrap">{p.key}</td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-900">{p.name}</div>
                          <div className="text-[11px] text-slate-400">{p.category}</div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-semibold text-emerald-600 tabular-nums">{p.completed_tasks}</td>
                        <td className="py-3.5 px-4 text-right font-semibold text-slate-700 tabular-nums">{p.pending_tasks}</td>
                        <td className={`py-3.5 px-4 text-right font-semibold tabular-nums ${p.overdue_tasks > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                          {p.overdue_tasks}
                        </td>
                        <td className="py-3.5 px-6 min-w-[160px]">
                          <div className="flex items-center gap-2.5">
                            <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div className="h-full bg-blue-600 rounded-full" style={{ width: `${p.completion_rate}%` }}></div>
                            </div>
                            <span className="text-[11px] font-semibold text-slate-700 tabular-nums w-9 text-right">
                              {p.completion_rate}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Developer Performance Table */}
            {activeReportTab === 'developers' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-6">Developer</th>
                      <th className="py-3 px-4 text-right">Assigned</th>
                      <th className="py-3 px-4 text-right">Completed</th>
                      <th className="py-3 px-4 text-right">Pending</th>
                      <th className="py-3 px-4 text-right">Overdue</th>
                      <th className="py-3 px-4 text-right">Rate</th>
                      <th className="py-3 px-6 text-right">Score / Tier</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {analytics.developer_performance.map((d) => (
                      <tr key={d.user_id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-6">
                          <div className="font-semibold text-slate-900">{d.full_name}</div>
                          <div className="text-[11px] text-slate-400 capitalize">{d.role}</div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-semibold text-slate-700 tabular-nums">{d.assigned_tasks}</td>
                        <td className="py-3.5 px-4 text-right font-semibold text-emerald-600 tabular-nums">{d.completed_tasks}</td>
                        <td className="py-3.5 px-4 text-right font-semibold text-amber-600 tabular-nums">{d.pending_tasks}</td>
                        <td className={`py-3.5 px-4 text-right font-semibold tabular-nums ${d.overdue_tasks > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                          {d.overdue_tasks}
                        </td>
                        <td className="py-3.5 px-4 text-right font-semibold text-slate-800 tabular-nums">{d.completion_rate}%</td>
                        <td className="py-3.5 px-6 text-right whitespace-nowrap tabular-nums">
                          <span className="font-bold text-slate-900">{d.points} pts</span>
                          <span className="ml-2 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-semibold">
                            {d.level}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Overdue Tasks Table */}
            {activeReportTab === 'overdue' && (
              <TaskReportTable
                tasks={analytics.overdue_tasks_list}
                emptyMessage="No overdue tasks. Everything is on schedule."
                showDaysOverdue
                onSelect={(t) => navigate(`/tasks?project=${t.project_id}&highlight=${t.id}`)}
              />
            )}

            {/* Pending Tasks Table */}
            {activeReportTab === 'pending' && (
              <TaskReportTable
                tasks={analytics.pending_tasks_list}
                emptyMessage="No pending tasks remaining."
                onSelect={(t) => navigate(`/tasks?project=${t.project_id}&highlight=${t.id}`)}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}

function StatCard({ label, value, icon, iconBg, danger = false }) {
  return (
    <div className={`bg-white p-5 rounded-2xl border flex items-center justify-between ${danger ? 'border-rose-200' : 'border-slate-200'}`}>
      <div>
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <p className={`text-2xl font-bold tabular-nums mt-1 ${danger ? 'text-rose-600' : 'text-slate-900'}`}>
          {value}
        </p>
      </div>
      <div className={`w-9 h-9 rounded-xl ${iconBg} flex items-center justify-center shrink-0`}>
        {icon}
      </div>
    </div>
  );
}

function TaskReportTable({ tasks, emptyMessage, showDaysOverdue = false, onSelect }) {
  if (!tasks || tasks.length === 0) {
    return <div className="p-10 text-center text-xs text-slate-500">{emptyMessage}</div>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse text-xs">
        <thead>
          <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <th className="py-3 px-6">Key</th>
            <th className="py-3 px-4">Task</th>
            <th className="py-3 px-4">Project</th>
            <th className="py-3 px-4">Assignee</th>
            <th className="py-3 px-4">Priority</th>
            <th className="py-3 px-6 text-right">{showDaysOverdue ? 'Overdue' : 'Deadline'}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {tasks.map((t) => (
            <tr key={t.id} onClick={() => onSelect(t)} className="hover:bg-slate-50 cursor-pointer transition">
              <td className="py-3.5 px-6 font-bold text-slate-500 whitespace-nowrap">{t.issue_key}</td>
              <td className="py-3.5 px-4 font-semibold text-slate-900">{t.title}</td>
              <td className="py-3.5 px-4 text-slate-600">{t.project_name}</td>
              <td className="py-3.5 px-4 text-slate-600">{t.assignee_name}</td>
              <td className="py-3.5 px-4">
                <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold capitalize ${PRIORITY_STYLES[t.priority] || PRIORITY_STYLES.medium}`}>
                  {t.priority}
                </span>
              </td>
              <td className="py-3.5 px-6 text-right whitespace-nowrap tabular-nums">
                {showDaysOverdue ? (
                  <span className="font-semibold text-rose-600">{t.days_overdue}d overdue</span>
                ) : t.deadline ? (
                  <span className={t.is_overdue ? 'font-semibold text-rose-600' : 'text-slate-600'}>
                    {new Date(t.deadline).toLocaleDateString()}
                  </span>
                ) : (
                  <span className="text-slate-400">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
