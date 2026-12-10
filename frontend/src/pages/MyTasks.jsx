import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FiCheckSquare,
  FiClock,
  FiCheckCircle,
  FiAlertCircle,
  FiCalendar,
  FiExternalLink,
} from 'react-icons/fi';
import { tasksService, projectsService, authService } from '../services/api';

const PRIORITY_STYLES = {
  high: 'bg-rose-50 text-rose-700 border-rose-200',
  medium: 'bg-amber-50 text-amber-700 border-amber-200',
  low: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

function getDeadlineBadge(deadlineStr, status) {
  if (!deadlineStr) return null;
  const d = new Date(deadlineStr);
  const now = new Date();
  d.setHours(23, 59, 59, 999);
  const dateText = new Date(deadlineStr).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  if (status === 'done') {
    return {
      label: `Done · ${dateText}`,
      isOverdue: false,
      className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  if (d < now) {
    return {
      label: `Overdue · ${dateText}`,
      isOverdue: true,
      className: 'bg-rose-50 text-rose-700 border-rose-200',
    };
  }
  const diffHours = (d - now) / (1000 * 60 * 60);
  if (diffHours <= 48) {
    return {
      label: `Due soon · ${dateText}`,
      isOverdue: false,
      className: 'bg-amber-50 text-amber-700 border-amber-200',
    };
  }
  return {
    label: dateText,
    isOverdue: false,
    className: 'bg-slate-50 text-slate-600 border-slate-200',
  };
}

export default function MyTasks() {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [projectFilter, setProjectFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [updatingId, setUpdatingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setError('');
    try {
      const [me, myTasks, projs] = await Promise.all([
        authService.getMe(),
        tasksService.getMyTasks(statusFilter, projectFilter || null),
        projectsService.getAll().catch(() => []),
      ]);
      setCurrentUser(me);
      setTasks(myTasks || []);
      setProjects(projs || []);
    } catch (err) {
      setError(err.message || 'Failed to load assigned tasks.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, projectFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const isManager = currentUser?.role === 'manager';

  const handleStatusChange = async (taskId, newStatus) => {
    setUpdatingId(taskId);
    setError('');
    try {
      await tasksService.update(taskId, { status: newStatus });
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to update task status.');
    } finally {
      setUpdatingId(null);
    }
  };

  const projectMap = Object.fromEntries(projects.map((p) => [p.id, p]));

  const visibleTasks =
    priorityFilter === 'all'
      ? tasks
      : tasks.filter((t) => t.priority === priorityFilter);

  const now = new Date();
  const todoCount = tasks.filter((t) => t.status === 'todo').length;
  const inProgressCount = tasks.filter((t) => t.status === 'in_progress').length;
  const doneCount = tasks.filter((t) => t.status === 'done').length;
  const overdueCount = tasks.filter(
    (t) => t.status !== 'done' && t.deadline && new Date(t.deadline) < now
  ).length;

  const statusTabs = [
    { id: 'all', label: 'All' },
    { id: 'todo', label: 'To Do' },
    { id: 'in_progress', label: 'In Progress' },
    { id: 'done', label: 'Completed' },
  ];

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Tasks</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            View tasks assigned to you, update progress, and track deadlines.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-600 text-xs font-medium">
          {error}
        </div>
      )}

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KpiBox label="To Do" value={todoCount} icon={<FiCheckSquare className="w-4 h-4 text-slate-600" />} iconBg="bg-slate-100" />
        <KpiBox label="In Progress" value={inProgressCount} icon={<FiClock className="w-4 h-4 text-blue-600" />} iconBg="bg-blue-50" />
        <KpiBox label="Completed" value={doneCount} icon={<FiCheckCircle className="w-4 h-4 text-emerald-600" />} iconBg="bg-emerald-50" />
        <KpiBox label="Overdue" value={overdueCount} icon={<FiAlertCircle className="w-4 h-4 text-rose-600" />} iconBg="bg-rose-50" danger={overdueCount > 0} />
      </div>

      {/* Filters & Tasks Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {/* Filter Bar */}
        <div className="px-6 py-3.5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-5">
            {statusTabs.map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`pb-1.5 text-xs font-semibold border-b-2 transition cursor-pointer ${
                    active
                      ? 'border-blue-600 text-slate-900'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.key}] {p.name}
                </option>
              ))}
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="all">All Priorities</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
        </div>

        {/* Table */}
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500">Loading your tasks...</div>
        ) : visibleTasks.length === 0 ? (
          <div className="p-12 text-center space-y-1.5">
            <div className="text-sm font-semibold text-slate-800">No assigned tasks found</div>
            <p className="text-xs text-slate-500">
              Tasks assigned to you will appear here. Try adjusting the status or project filter.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-6">Task</th>
                  <th className="py-3 px-4">Project</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Deadline</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-6 text-right">Board</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleTasks.map((t) => {
                  const proj = projectMap[t.project_id];
                  const issueKey = `${proj?.key || 'PRJ'}-${t.id}`;
                  const deadlineBadge = getDeadlineBadge(t.deadline, t.status);
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3.5 px-6">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-bold text-slate-400 shrink-0">{issueKey}</span>
                          <span className="font-semibold text-slate-900">{t.title}</span>
                        </div>
                        {t.description && (
                          <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">{t.description}</p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[11px]">
                          {proj ? proj.name : `Project #${t.project_id}`}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold capitalize ${PRIORITY_STYLES[t.priority] || PRIORITY_STYLES.medium}`}>
                          {t.priority}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {deadlineBadge ? (
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${deadlineBadge.className}`}>
                            {deadlineBadge.isOverdue ? <FiAlertCircle className="w-3 h-3" /> : <FiCalendar className="w-3 h-3" />}
                            {deadlineBadge.label}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <select
                          value={t.status}
                          disabled={isManager || updatingId === t.id}
                          onChange={(e) => handleStatusChange(t.id, e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed"
                        >
                          <option value="todo">To Do</option>
                          <option value="in_progress">In Progress</option>
                          <option value="done">Completed</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => navigate(`/tasks?project=${t.project_id}&highlight=${t.id}`)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-[11px] font-semibold transition cursor-pointer"
                        >
                          <span>Open</span>
                          <FiExternalLink className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function KpiBox({ label, value, icon, iconBg, danger = false }) {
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
