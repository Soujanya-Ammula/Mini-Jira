import React, { useState, useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  FiPlus,
  FiCalendar,
  FiClock,
  FiX,
  FiArrowLeft,
  FiArrowRight,
  FiLayers,
  FiCheckCircle,
  FiTrash2,
  FiAlertCircle,
  FiSearch,
  FiMail,
  FiSend,
} from 'react-icons/fi';
import { tasksService, projectsService, usersService, authService, alertsService } from '../services/api';
import HighlightText from '../components/HighlightText';

const PRIORITY_WEIGHT = { high: 0, medium: 1, low: 2 };

export default function Tasks() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [users, setUsers] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [highlightedTaskId, setHighlightedTaskId] = useState(null);
  const searchBoxRef = useRef(null);
  const taskRefs = useRef({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('board'); // overview, board, timeline

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formProjectId, setFormProjectId] = useState('');
  const [formAssigneeId, setFormAssigneeId] = useState('');
  const [formPriority, setFormPriority] = useState('medium');
  const [formStatus, setFormStatus] = useState('todo');
  const [formDeadline, setFormDeadline] = useState('');
  const [formError, setFormError] = useState('');
  const [formSubmitting, setFormSubmitting] = useState(false);

  // 24h Deadline Alert Mail State (Managers / Admins)
  const [alertsModalOpen, setAlertsModalOpen] = useState(false);
  const [alertsTab, setAlertsTab] = useState('due'); // 'due' | 'history'
  const [dueSoonTasks, setDueSoonTasks] = useState([]);
  const [alertHistory, setAlertHistory] = useState([]);
  const [alertBusyId, setAlertBusyId] = useState(null);
  const [alertBanner, setAlertBanner] = useState('');

  const projectParam = searchParams.get('project');
  const highlightParam = searchParams.get('highlight');

  useEffect(() => {
    initPage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (highlightParam && tasks.length > 0) {
      const idNum = parseInt(highlightParam, 10);
      if (!Number.isNaN(idNum)) {
        setHighlightedTaskId(idNum);
        setTimeout(() => {
          taskRefs.current[idNum]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 120);
      }
    }
  }, [highlightParam, tasks]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (projectParam && projects.length > 0) {
      const matched = projects.find((p) => String(p.id) === String(projectParam));
      if (matched && String(matched.id) !== String(selectedProjectId)) {
        setSelectedProjectId(String(matched.id));
        setLoading(true);
        fetchTasks(matched.id);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectParam, projects]);

  const initPage = async () => {
    setLoading(true);
    setError('');
    try {
      const me = await authService.getMe();
      setCurrentUser(me);

      const projs = await projectsService.getAll();
      setProjects(projs);

      const roster = await usersService.getAll().catch(() => []);
      setUsers(roster);

      if (me?.role === 'admin' || me?.role === 'manager') {
        const dueList = await alertsService.getDueSoon().catch(() => []);
        setDueSoonTasks(dueList);
      }

      if (projs.length > 0) {
        const initialProj =
          (projectParam && projs.find((p) => String(p.id) === String(projectParam))) ||
          projs[0];
        setSelectedProjectId(String(initialProj.id));
        await fetchTasks(initialProj.id);
      } else {
        setLoading(false);
      }
    } catch (err) {
      console.error(err);
      setError(err.message || 'Failed to initialize tasks board');
      setLoading(false);
    }
  };

  const fetchTasks = async (projId) => {
    try {
      const data = await tasksService.getAll(projId);
      setTasks(data);
    } catch (err) {
      console.error(err);
      setError(err.message || 'Failed to retrieve tasks');
    } finally {
      setLoading(false);
    }
  };

  const handleProjectChange = (e) => {
    const id = e.target.value;
    setSelectedProjectId(id);
    setSearchParams({ project: id });
    setLoading(true);
    fetchTasks(id);
  };

  const isManagerOrAdmin = currentUser?.role === 'admin' || currentUser?.role === 'manager';
  const isManager = currentUser?.role === 'manager';

  const loadAlertsData = async () => {
    try {
      const [dueList, historyList] = await Promise.all([
        alertsService.getDueSoon(),
        alertsService.getHistory(),
      ]);
      setDueSoonTasks(dueList);
      setAlertHistory(historyList);
    } catch (err) {
      setError(err.message || 'Failed to load deadline alerts');
    }
  };

  const handleOpenAlertsModal = async () => {
    setAlertBanner('');
    setAlertsModalOpen(true);
    await loadAlertsData();
  };

  const handleSendSingleAlert = async (taskId) => {
    setAlertBusyId(taskId);
    setAlertBanner('');
    try {
      const res = await alertsService.sendForTask(taskId);
      setAlertBanner(res.message || 'Deadline alert email sent.');
      await loadAlertsData();
    } catch (err) {
      setAlertBanner(err.message || 'Failed to send alert email.');
    } finally {
      setAlertBusyId(null);
    }
  };

  const handleSendAllAlerts = async () => {
    setAlertBusyId('all');
    setAlertBanner('');
    try {
      const res = await alertsService.sendAllDueSoon();
      setAlertBanner(res.detail || 'Batch deadline alerts processed.');
      await loadAlertsData();
    } catch (err) {
      setAlertBanner(err.message || 'Failed to send batch alerts.');
    } finally {
      setAlertBusyId(null);
    }
  };

  const handleOpenAddModal = (defaultStatus = 'todo') => {
    if (!selectedProjectId) return;
    setEditingTask(null);
    setFormTitle('');
    setFormDescription('');
    setFormProjectId(selectedProjectId);
    setFormAssigneeId('');
    setFormPriority('medium');
    setFormStatus(isManager ? 'todo' : defaultStatus);
    setFormDeadline('');
    setFormError('');
    setModalOpen(true);
  };

  const handleOpenEditModal = (task) => {
    setEditingTask(task);
    setFormTitle(task.title);
    setFormDescription(task.description || '');
    setFormProjectId(String(task.project_id));
    setFormAssigneeId(task.assignee_id ? String(task.assignee_id) : '');
    setFormPriority(task.priority);
    setFormStatus(task.status);
    setFormDeadline(task.deadline ? task.deadline.slice(0, 10) : '');
    setFormError('');
    setModalOpen(true);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormSubmitting(true);

    try {
      const payload = {
        title: formTitle,
        description: formDescription,
        project_id: parseInt(formProjectId, 10),
        priority: formPriority,
      };

      // Only managers and admins can assign/reassign tasks to specific developers
      if (isManagerOrAdmin) {
        payload.assignee_id = formAssigneeId ? parseInt(formAssigneeId, 10) : editingTask ? 0 : null;
      }

      // Managers always create tasks in 'todo' and cannot change status on edit
      if (!editingTask) {
        payload.status = isManager ? 'todo' : formStatus;
      } else if (!isManager) {
        payload.status = formStatus;
      }

      // Only include deadline for managers/admins so developers never get 403 when editing tasks
      if (isManagerOrAdmin) {
        payload.deadline = formDeadline ? new Date(formDeadline).toISOString() : null;
      }

      if (editingTask) {
        await tasksService.update(editingTask.id, payload);
      } else {
        await tasksService.create(payload);
      }

      setModalOpen(false);
      await fetchTasks(selectedProjectId);
    } catch (err) {
      setFormError(err.message || 'Failed to save task');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleDeleteTask = async () => {
    if (!editingTask) return;
    if (!window.confirm(`Delete task "${editingTask.title}" permanently?`)) return;
    setFormSubmitting(true);
    setFormError('');
    try {
      await tasksService.delete(editingTask.id);
      setModalOpen(false);
      await fetchTasks(selectedProjectId);
    } catch (err) {
      setFormError(err.message || 'Failed to delete task');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleMoveStatus = async (task, newStatus) => {
    try {
      await tasksService.update(task.id, { status: newStatus });
      fetchTasks(selectedProjectId);
    } catch (err) {
      setError(err.message || 'Failed to update status');
    }
  };

  const selectedProject = projects.find((p) => String(p.id) === String(selectedProjectId));

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredTasks = tasks.filter((t) => {
    if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
    if (!normalizedQuery) return true;
    const issueKey = `${selectedProject?.key || 'PRJ'}-${t.id}`.toLowerCase();
    return (
      t.title.toLowerCase().includes(normalizedQuery) ||
      (t.description && t.description.toLowerCase().includes(normalizedQuery)) ||
      issueKey.includes(normalizedQuery) ||
      String(t.id).includes(normalizedQuery) ||
      (t.assignee && t.assignee.full_name.toLowerCase().includes(normalizedQuery))
    );
  });

  const recommendedTasks = normalizedQuery ? filteredTasks.slice(0, 5) : [];
  const recommendedProjects = normalizedQuery
    ? projects
        .filter(
          (p) =>
            p.name.toLowerCase().includes(normalizedQuery) ||
            (p.key && p.key.toLowerCase().includes(normalizedQuery))
        )
        .slice(0, 4)
    : [];

  const handleSelectTaskRec = (t) => {
    setSearchQuery(t.title);
    setSearchFocused(false);
    setHighlightedTaskId(t.id);
    setSearchParams({ project: String(selectedProjectId), highlight: String(t.id) });
    setTimeout(() => {
      taskRefs.current[t.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  };

  const handleSelectProjectRec = (p) => {
    setSearchFocused(false);
    setSearchQuery('');
    setHighlightedTaskId(null);
    setSelectedProjectId(String(p.id));
    setSearchParams({ project: String(p.id) });
    setLoading(true);
    fetchTasks(p.id);
  };

  const getColumnTasks = (status) =>
    filteredTasks
      .filter((t) => t.status === status)
      .sort((a, b) => (PRIORITY_WEIGHT[a.priority] ?? 1) - (PRIORITY_WEIGHT[b.priority] ?? 1));

  const getInitials = (name) => {
    if (!name) return 'U';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return parts[0][0] ? parts[0][0].toUpperCase() : 'U';
  };

  const doneCount = tasks.filter((t) => t.status === 'done').length;
  const inProgressCount = tasks.filter((t) => t.status === 'in_progress').length;
  const todoCount = tasks.filter((t) => t.status === 'todo').length;
  const completionPct = tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : 0;

  const timelineSorted = [...filteredTasks].sort((a, b) => {
    if (a.deadline && b.deadline) return new Date(a.deadline) - new Date(b.deadline);
    if (a.deadline) return -1;
    if (b.deadline) return 1;
    return b.id - a.id;
  });

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              {selectedProject ? selectedProject.name : 'Issues & Tasks'}
            </h1>
            {users.length > 0 && (
              <div className="flex items-center -space-x-2">
                {users.slice(0, 4).map((u) => (
                  <div
                    key={u.id}
                    className="w-7 h-7 rounded-full bg-slate-200 border-2 border-white flex items-center justify-center text-[10px] font-bold text-slate-700 shadow-xs"
                    title={u.full_name}
                  >
                    {getInitials(u.full_name)}
                  </div>
                ))}
                <span className="text-xs text-slate-500 font-semibold pl-3">
                  {users.length} members
                </span>
              </div>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {selectedProject?.description || 'Track issues, priorities, deadlines, and progress across columns.'}
          </p>
        </div>

        {/* Action Controls */}
        {projects.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedProjectId}
              onChange={handleProjectChange}
              className="px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 shadow-xs outline-none"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.key}] {p.name}
                </option>
              ))}
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 shadow-xs outline-none"
              aria-label="Filter by priority"
            >
              <option value="all">All Priorities</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>

            {isManagerOrAdmin && (
              <button
                type="button"
                onClick={handleOpenAlertsModal}
                className="flex items-center gap-2 px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold rounded-xl transition cursor-pointer"
                title="Send 24-hour deadline reminder emails to developers"
              >
                <FiMail className="w-3.5 h-3.5" />
                <span>24h Alerts</span>
                {dueSoonTasks.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-600 text-white text-[10px] font-extrabold tabular-nums">
                    {dueSoonTasks.length}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => handleOpenAddModal('todo')}
              className="flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition shadow-sm cursor-pointer"
            >
              <FiPlus className="w-3.5 h-3.5" />
              <span>Create Task</span>
            </button>
          </div>
        )}
      </div>

      {/* Search Bar with Live Recommendations */}
      {projects.length > 0 && (
        <div ref={searchBoxRef} className="relative max-w-md">
          <div className="flex items-center gap-2.5 bg-white border border-slate-200 focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10 px-3.5 py-2.5 rounded-2xl shadow-2xs transition">
            <FiSearch className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchFocused(true);
                if (!e.target.value.trim()) setHighlightedTaskId(null);
              }}
              placeholder="Search tasks or projects by name or ID..."
              className="w-full bg-transparent outline-none text-xs text-slate-800 placeholder-slate-400 font-medium"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setHighlightedTaskId(null);
                  setSearchParams(selectedProjectId ? { project: String(selectedProjectId) } : {});
                }}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
                title="Clear search"
              >
                <FiX className="w-4 h-4" />
              </button>
            )}
          </div>

          {searchFocused && normalizedQuery && (
            <div className="absolute left-0 right-0 top-12 bg-white rounded-2xl border border-slate-200 shadow-xl p-2 z-40 max-h-72 overflow-y-auto space-y-2">
              {recommendedTasks.length === 0 && recommendedProjects.length === 0 ? (
                <div className="p-3 text-center text-xs text-slate-400">
                  No tasks or projects found matching &ldquo;{searchQuery}&rdquo;
                </div>
              ) : (
                <>
                  {recommendedTasks.length > 0 && (
                    <div>
                      <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Tasks in {selectedProject?.key}
                      </div>
                      {recommendedTasks.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => handleSelectTaskRec(t)}
                          className="w-full text-left px-3 py-2 rounded-xl hover:bg-blue-50/70 flex items-center justify-between gap-2 text-xs transition cursor-pointer"
                        >
                          <span className="font-semibold text-slate-900 truncate">
                            <HighlightText text={t.title} query={searchQuery} />
                          </span>
                          <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded shrink-0">
                            <HighlightText text={`${selectedProject?.key}-${t.id}`} query={searchQuery} />
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {recommendedProjects.length > 0 && (
                    <div>
                      <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Switch Project
                      </div>
                      {recommendedProjects.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleSelectProjectRec(p)}
                          className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-50 flex items-center justify-between gap-2 text-xs transition cursor-pointer"
                        >
                          <span className="font-medium text-slate-800 truncate">
                            <HighlightText text={p.name} query={searchQuery} />
                          </span>
                          <span className="text-[10px] font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">
                            <HighlightText text={p.key} query={searchQuery} />
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Tab Navigation: Overview, Board, Timeline */}
      {projects.length > 0 && (
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-6 text-xs font-bold text-slate-500">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`flex items-center gap-2 pb-1 transition cursor-pointer ${
                activeTab === 'overview'
                  ? 'text-blue-600 border-b-2 border-blue-600 font-extrabold'
                  : 'hover:text-slate-800'
              }`}
            >
              <FiLayers className="w-3.5 h-3.5" />
              Overview
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('board')}
              className={`flex items-center gap-2 pb-1 transition cursor-pointer ${
                activeTab === 'board'
                  ? 'text-blue-600 border-b-2 border-blue-600 font-extrabold'
                  : 'hover:text-slate-800'
              }`}
            >
              <FiCheckCircle className="w-3.5 h-3.5" />
              Board
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('timeline')}
              className={`flex items-center gap-2 pb-1 transition cursor-pointer ${
                activeTab === 'timeline'
                  ? 'text-blue-600 border-b-2 border-blue-600 font-extrabold'
                  : 'hover:text-slate-800'
              }`}
            >
              <FiClock className="w-3.5 h-3.5" />
              Timeline
            </button>
          </div>

          <div className="text-xs text-slate-500 font-medium hidden sm:block tabular-nums">
            {doneCount}/{tasks.length} completed ({completionPct}%)
          </div>
        </div>
      )}

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-600 text-xs font-semibold">
          {error}
        </div>
      )}

      {loading ? (
        <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center text-xs text-slate-500">
          Loading tasks...
        </div>
      ) : projects.length === 0 ? (
        <div className="flex flex-col items-center justify-center min-h-[280px] border-2 border-dashed border-slate-200 bg-white rounded-3xl p-8 text-center space-y-3">
          <h3 className="text-lg font-bold text-slate-900">No Projects Yet</h3>
          <p className="text-slate-500 text-xs max-w-sm">
            Create a project first before adding tasks to the board.
          </p>
          <Link
            to="/projects"
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition"
          >
            Go to Projects
          </Link>
        </div>
      ) : activeTab === 'overview' ? (
        /* OVERVIEW TAB */
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200">
              <div className="text-xs text-slate-500 font-medium">Total Tasks</div>
              <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{tasks.length}</div>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200">
              <div className="text-xs text-slate-500 font-medium">Todo</div>
              <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{todoCount}</div>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200">
              <div className="text-xs text-slate-500 font-medium">On Progress</div>
              <div className="text-2xl font-bold text-blue-600 mt-1 tabular-nums">{inProgressCount}</div>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200">
              <div className="text-xs text-slate-500 font-medium">Completed</div>
              <div className="text-2xl font-bold text-emerald-600 mt-1 tabular-nums">{doneCount}</div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">All Tasks ({filteredTasks.length})</h3>
              <span className="text-xs text-slate-500">Click any row to edit</span>
            </div>
            {filteredTasks.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">No tasks match the current filter.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-6">Key</th>
                      <th className="py-3 px-4">Title</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Priority</th>
                      <th className="py-3 px-4">Assignee</th>
                      <th className="py-3 px-6 text-right">Deadline</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTasks.map((t) => (
                      <tr
                        key={t.id}
                        onClick={() => handleOpenEditModal(t)}
                        className="hover:bg-slate-50 cursor-pointer transition"
                      >
                        <td className="py-3.5 px-6 font-semibold text-slate-500 whitespace-nowrap">
                          {selectedProject?.key}-{t.id}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-slate-900">{t.title}</td>
                        <td className="py-3.5 px-4 capitalize text-slate-600">{t.status.replace('_', ' ')}</td>
                        <td className="py-3.5 px-4">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold capitalize border ${getPriorityStyle(t.priority)}`}>
                            {t.priority}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">
                          {t.assignee ? t.assignee.full_name : 'Unassigned'}
                        </td>
                        <td className="py-3.5 px-6 text-right text-slate-500 whitespace-nowrap">
                          {t.deadline ? new Date(t.deadline).toLocaleDateString() : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : activeTab === 'timeline' ? (
        /* TIMELINE TAB */
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Task Schedule &amp; Deadlines</h3>
            <span className="text-xs text-slate-500">Sorted chronologically by deadline</span>
          </div>
          {timelineSorted.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">No tasks to schedule yet.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {timelineSorted.map((t) => {
                const deadlineBadge = getDeadlineBadge(t.deadline, t.status);
                return (
                  <div
                    key={t.id}
                    onClick={() => handleOpenEditModal(t)}
                    className="px-6 py-4 hover:bg-slate-50/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer transition"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-bold text-slate-400">
                          {selectedProject?.key}-{t.id}
                        </span>
                        <span className="text-xs font-bold text-slate-900">{t.title}</span>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold capitalize border ${getPriorityStyle(t.priority)}`}>
                          {t.priority}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-2">
                        <span className="capitalize">{t.status.replace('_', ' ')}</span>
                        <span>·</span>
                        <span>{t.assignee ? t.assignee.full_name : 'Unassigned'}</span>
                      </div>
                    </div>

                    <div className="shrink-0">
                      {deadlineBadge ? (
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${deadlineBadge.className}`}>
                          {deadlineBadge.isOverdue ? <FiAlertCircle className="w-3 h-3" /> : <FiCalendar className="w-3 h-3" />}
                          {deadlineBadge.label}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">No deadline set</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* BOARD TAB: 3-Column Kanban Board */
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
          {/* TODO COLUMN */}
          <KanbanColumn
            title="Todo"
            dotClass="bg-rose-500"
            tasks={getColumnTasks('todo')}
            projectKey={selectedProject?.key}
            searchQuery={searchQuery}
            highlightedTaskId={highlightedTaskId}
            taskRefs={taskRefs}
            onAdd={() => handleOpenAddModal('todo')}
            onEdit={handleOpenEditModal}
            onSendAlert={isManagerOrAdmin ? handleSendSingleAlert : null}
            onMoveRight={isManager ? null : (t) => handleMoveStatus(t, 'in_progress')}
            getInitials={getInitials}
          />

          {/* ON PROGRESS COLUMN */}
          <KanbanColumn
            title="On Progress"
            dotClass="bg-amber-400"
            tasks={getColumnTasks('in_progress')}
            projectKey={selectedProject?.key}
            searchQuery={searchQuery}
            highlightedTaskId={highlightedTaskId}
            taskRefs={taskRefs}
            onAdd={isManager ? null : () => handleOpenAddModal('in_progress')}
            onEdit={handleOpenEditModal}
            onSendAlert={isManagerOrAdmin ? handleSendSingleAlert : null}
            onMoveLeft={isManager ? null : (t) => handleMoveStatus(t, 'todo')}
            onMoveRight={isManager ? null : (t) => handleMoveStatus(t, 'done')}
            getInitials={getInitials}
          />

          {/* COMPLETED COLUMN */}
          <KanbanColumn
            title="Completed"
            dotClass="bg-emerald-500"
            tasks={getColumnTasks('done')}
            projectKey={selectedProject?.key}
            searchQuery={searchQuery}
            highlightedTaskId={highlightedTaskId}
            taskRefs={taskRefs}
            onAdd={isManager ? null : () => handleOpenAddModal('done')}
            onEdit={handleOpenEditModal}
            onMoveLeft={isManager ? null : (t) => handleMoveStatus(t, 'in_progress')}
            getInitials={getInitials}
          />
        </div>
      )}

      {/* 24-Hour Deadline Alert Mail Modal */}
      {alertsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl border border-slate-200 shadow-2xl p-6 md:p-7 relative space-y-5 max-h-[85vh] flex flex-col">
            <button
              type="button"
              onClick={() => setAlertsModalOpen(false)}
              className="absolute top-5 right-5 p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition cursor-pointer"
            >
              <FiX className="w-5 h-5" />
            </button>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pr-8">
              <div>
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <FiMail className="w-4 h-4 text-amber-600" />
                  <span>24-Hour Deadline Alert Mail</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Send submission reminders to developers whose task deadlines are within 24 hours.
                </p>
              </div>
              {dueSoonTasks.length > 0 && alertsTab === 'due' && (
                <button
                  type="button"
                  onClick={handleSendAllAlerts}
                  disabled={alertBusyId === 'all'}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <FiSend className="w-3.5 h-3.5" />
                  <span>{alertBusyId === 'all' ? 'Sending...' : 'Send All Pending'}</span>
                </button>
              )}
            </div>

            {alertBanner && (
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-blue-700 text-xs font-medium">
                {alertBanner}
              </div>
            )}

            <div className="flex items-center gap-4 border-b border-slate-200 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setAlertsTab('due')}
                className={`pb-2.5 border-b-2 transition cursor-pointer ${
                  alertsTab === 'due'
                    ? 'border-blue-600 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Due Within 24h ({dueSoonTasks.length})
              </button>
              <button
                type="button"
                onClick={() => setAlertsTab('history')}
                className={`pb-2.5 border-b-2 transition cursor-pointer ${
                  alertsTab === 'history'
                    ? 'border-blue-600 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Sent History ({alertHistory.length})
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {alertsTab === 'due' ? (
                dueSoonTasks.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500">
                    No incomplete assigned tasks are due within the next 24 hours.
                  </div>
                ) : (
                  dueSoonTasks.map((item) => (
                    <div key={item.task_id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[11px] font-bold text-slate-400">{item.issue_key}</span>
                          <span className="text-xs font-bold text-slate-900 truncate">{item.title}</span>
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${item.is_overdue ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}`}>
                            {item.is_overdue
                              ? `Overdue (${Math.abs(item.hours_remaining)}h ago)`
                              : `${item.hours_remaining}h left`}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Developer: <strong className="text-slate-700">{item.assignee_name}</strong> ({item.assignee_email})
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSendSingleAlert(item.task_id)}
                        disabled={alertBusyId === item.task_id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        <FiSend className="w-3 h-3" />
                        <span>
                          {alertBusyId === item.task_id
                            ? 'Sending...'
                            : item.alert_sent_recently
                              ? 'Resend Alert'
                              : 'Send Alert Mail'}
                        </span>
                      </button>
                    </div>
                  ))
                )
              ) : alertHistory.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  No deadline alert emails have been sent yet.
                </div>
              ) : (
                alertHistory.map((log) => (
                  <div key={log.id} className="py-3.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{log.subject}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        To: <strong className="text-slate-700">{log.recipient_name}</strong> ({log.recipient_email}) · By {log.sent_by_name} ·{' '}
                        {new Date(log.created_at).toLocaleString()}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 border ${
                        log.delivery_status === 'sent_smtp'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : log.delivery_status === 'failed'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-blue-50 text-blue-700 border-blue-200'
                      }`}
                    >
                      {log.delivery_status === 'sent_smtp' ? 'SMTP Sent' : log.delivery_status === 'failed' ? 'Failed' : 'Logged'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Task Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl border border-slate-200 shadow-2xl p-7 relative space-y-6">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="absolute top-5 right-5 p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition cursor-pointer"
            >
              <FiX className="w-5 h-5" />
            </button>

            <div>
              <h2 className="text-xl font-bold text-slate-900">
                {editingTask ? 'Edit Task' : 'Create Task'}
              </h2>
              <p className="text-slate-500 text-xs mt-1">
                Configure task title, priority, status, assignee, and deadline.
              </p>
            </div>

            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-600 text-xs font-semibold">
                {formError}
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Task Title
                </label>
                <input
                  type="text"
                  placeholder="e.g. Implement OAuth token refresh"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Description
                </label>
                <textarea
                  placeholder="Summarize requirements and acceptance criteria..."
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  rows={3}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Priority
                  </label>
                  <select
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold outline-none bg-white"
                  >
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Status {isManager && <span className="text-[10px] font-normal text-slate-400">(Developers only)</span>}
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value)}
                    disabled={isManager}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold outline-none bg-white disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed"
                  >
                    <option value="todo">Todo</option>
                    <option value="in_progress">On Progress</option>
                    <option value="done">Completed</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Assign Developer {!isManagerOrAdmin && <span className="text-[10px] font-normal text-slate-400">(Managers only)</span>}
                  </label>
                  <select
                    value={formAssigneeId}
                    onChange={(e) => setFormAssigneeId(e.target.value)}
                    disabled={!isManagerOrAdmin}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold outline-none bg-white disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed"
                  >
                    <option value="">Unassigned</option>
                    {(users.filter((u) => u.role === 'developer').length > 0
                      ? users.filter((u) => u.role === 'developer')
                      : users
                    ).map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name} ({u.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Deadline {!isManagerOrAdmin && <span className="text-[10px] font-normal text-slate-400">(Managers only)</span>}
                  </label>
                  <input
                    type="date"
                    value={formDeadline}
                    onChange={(e) => setFormDeadline(e.target.value)}
                    disabled={!isManagerOrAdmin}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold outline-none bg-white disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <div>
                  {editingTask && isManagerOrAdmin && (
                    <button
                      type="button"
                      onClick={handleDeleteTask}
                      disabled={formSubmitting}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer disabled:opacity-50"
                    >
                      <FiTrash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={formSubmitting}
                    className="px-5 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-md shadow-blue-500/20 transition cursor-pointer disabled:opacity-50"
                  >
                    {formSubmitting ? 'Saving...' : 'Save Task'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function getPriorityStyle(priority) {
  switch (priority) {
    case 'high':
      return 'bg-rose-50 text-rose-600 border-rose-200';
    case 'medium':
      return 'bg-amber-50 text-amber-600 border-amber-200';
    case 'low':
    default:
      return 'bg-emerald-50 text-emerald-600 border-emerald-200';
  }
}

function getDeadlineBadge(deadlineStr, status) {
  if (!deadlineStr) return null;
  const d = new Date(deadlineStr);
  const now = new Date();
  d.setHours(23, 59, 59, 999);

  const labelDate = new Date(deadlineStr).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });

  if (status === 'done') {
    return {
      label: `Done · ${labelDate}`,
      isOverdue: false,
      className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  if (d < now) {
    return {
      label: `Overdue · ${labelDate}`,
      isOverdue: true,
      className: 'bg-rose-50 text-rose-700 border-rose-200',
    };
  }
  const diffHours = (d - now) / (1000 * 60 * 60);
  if (diffHours <= 48) {
    return {
      label: `Due soon · ${labelDate}`,
      isOverdue: false,
      className: 'bg-amber-50 text-amber-700 border-amber-200',
    };
  }
  return {
    label: `Due ${labelDate}`,
    isOverdue: false,
    className: 'bg-slate-50 text-slate-600 border-slate-200',
  };
}

function KanbanColumn({ title, dotClass, tasks, projectKey, searchQuery, highlightedTaskId, taskRefs, onAdd, onEdit, onSendAlert, onMoveLeft, onMoveRight, getInitials }) {
  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center px-1">
        <div className="flex items-center gap-2">
          <span className={`w-2.5 h-2.5 rounded-full ${dotClass}`}></span>
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          <span className="text-xs font-semibold text-slate-400 tabular-nums">({tasks.length})</span>
        </div>
        {onAdd && (
          <button
            type="button"
            onClick={onAdd}
            className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-md transition cursor-pointer"
            title={`Add task to ${title}`}
          >
            <FiPlus />
          </button>
        )}
      </div>

      <div className="space-y-3.5 min-h-[260px]">
        {tasks.map((t) => (
          <TaskCardItem
            key={t.id}
            task={t}
            projectKey={projectKey}
            searchQuery={searchQuery}
            isHighlighted={highlightedTaskId === t.id}
            cardRef={(el) => { taskRefs.current[t.id] = el; }}
            onEdit={onEdit}
            onSendAlert={onSendAlert ? () => onSendAlert(t.id) : null}
            onMoveLeft={onMoveLeft ? () => onMoveLeft(t) : null}
            onMoveRight={onMoveRight ? () => onMoveRight(t) : null}
            getInitials={getInitials}
          />
        ))}
      </div>

      {onAdd && (
        <button
          type="button"
          onClick={onAdd}
          className="w-full py-2.5 bg-white hover:bg-slate-50 border border-dashed border-slate-300 rounded-2xl text-xs font-bold text-slate-600 flex items-center justify-center gap-2 transition cursor-pointer shadow-xs"
        >
          <FiPlus className="w-3.5 h-3.5" />
          <span>Add Task</span>
        </button>
      )}
    </div>
  );
}

function TaskCardItem({ task, projectKey, searchQuery, isHighlighted, cardRef, onEdit, onSendAlert, onMoveLeft, onMoveRight, getInitials }) {
  const completionPercentage = task.status === 'done' ? 100 : task.status === 'in_progress' ? 65 : 0;
  const deadlineBadge = getDeadlineBadge(task.deadline, task.status);

  return (
    <div
      ref={cardRef}
      onClick={() => onEdit(task)}
      className={`p-5 rounded-2xl border cursor-pointer transition-all space-y-3 group ${
        isHighlighted
          ? 'bg-blue-50/40 border-blue-500 ring-2 ring-blue-500/30 shadow-lg'
          : 'bg-white border-slate-200/80 hover:border-blue-400 shadow-[0_2px_12px_rgba(0,0,0,0.03)] hover:shadow-md'
      }`}
    >
      {/* Priority Badge & Issue Key */}
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-1.5">
          <span className={`px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold capitalize border ${getPriorityStyle(task.priority)}`}>
            {task.priority}
          </span>
          {isHighlighted && (
            <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[9px] font-bold">
              Found
            </span>
          )}
        </div>
        <span className="text-[10px] font-bold text-slate-400">
          <HighlightText text={`${projectKey}-${task.id}`} query={searchQuery} />
        </span>
      </div>

      {/* Title & Description */}
      <div>
        <h4 className="text-xs font-bold text-slate-900 group-hover:text-blue-600 transition line-clamp-1">
          <HighlightText text={task.title} query={searchQuery} />
        </h4>
        <p className="text-[11px] text-slate-400 mt-1 line-clamp-2 leading-relaxed">
          {task.description || 'No description provided.'}
        </p>
      </div>

      {/* Progress Bar */}
      <div className="space-y-1.5 pt-1">
        <div className="flex justify-between items-center text-[10px] font-bold text-slate-400">
          <span className="capitalize">{task.status.replace('_', ' ')}</span>
          <span className="text-slate-700 tabular-nums">{completionPercentage}% completed</span>
        </div>
        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              task.status === 'done'
                ? 'bg-emerald-500'
                : task.status === 'in_progress'
                  ? 'bg-blue-600'
                  : 'bg-slate-300'
            }`}
            style={{ width: `${completionPercentage}%` }}
          ></div>
        </div>
      </div>

      {/* Deadline badge when present */}
      {deadlineBadge && (
        <div>
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${deadlineBadge.className}`}>
            {deadlineBadge.isOverdue ? <FiAlertCircle className="w-3 h-3" /> : <FiCalendar className="w-3 h-3" />}
            {deadlineBadge.label}
          </span>
        </div>
      )}

      {/* Bottom Row: Assignee & Status Move Controls */}
      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="w-6 h-6 rounded-full bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center font-bold text-[9px] shrink-0">
            {task.assignee ? getInitials(task.assignee.full_name) : '?'}
          </div>
          <span className="text-[11px] font-medium text-slate-600 truncate max-w-[110px]">
            {task.assignee ? task.assignee.full_name : 'Unassigned'}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
          {onSendAlert && task.assignee && task.deadline && task.status !== 'done' && (
            <button
              type="button"
              onClick={onSendAlert}
              className="p-1.5 hover:bg-amber-50 rounded-lg text-amber-600 hover:text-amber-700 cursor-pointer"
              title="Send 24h Deadline Alert Email"
            >
              <FiMail className="w-3.5 h-3.5" />
            </button>
          )}
          {onMoveLeft && (
            <button
              type="button"
              onClick={onMoveLeft}
              className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-800 cursor-pointer"
              title="Move Back"
            >
              <FiArrowLeft className="w-3.5 h-3.5" />
            </button>
          )}
          {onMoveRight && (
            <button
              type="button"
              onClick={onMoveRight}
              className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-800 cursor-pointer"
              title="Move Forward"
            >
              <FiArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
