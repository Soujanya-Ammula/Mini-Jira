import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FiBell,
  FiCheckSquare,
  FiRefreshCw,
  FiClock,
  FiFolder,
  FiCheck,
  FiCircle,
  FiTrash2,
  FiExternalLink,
  FiCheckCircle,
} from 'react-icons/fi';
import { notificationsService } from '../services/api';

const TYPE_META = {
  task_assigned: {
    label: 'Task Assignment',
    icon: <FiCheckSquare className="w-4 h-4 text-blue-600" />,
    iconBg: 'bg-blue-50 border-blue-200/70',
  },
  status_update: {
    label: 'Status Update',
    icon: <FiRefreshCw className="w-4 h-4 text-emerald-600" />,
    iconBg: 'bg-emerald-50 border-emerald-200/70',
  },
  deadline_approaching: {
    label: 'Deadline',
    icon: <FiClock className="w-4 h-4 text-amber-600" />,
    iconBg: 'bg-amber-50 border-amber-200/70',
  },
  project_activity: {
    label: 'Project Activity',
    icon: <FiFolder className="w-4 h-4 text-indigo-600" />,
    iconBg: 'bg-indigo-50 border-indigo-200/70',
  },
};

export default function Notifications() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [statusFilter, setStatusFilter] = useState('all'); // all, unread, read
  const [typeFilter, setTypeFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadNotifications = useCallback(async () => {
    setError('');
    try {
      const data = await notificationsService.getAll(statusFilter, typeFilter);
      setItems(data.items || []);
      setUnreadCount(data.unread_count || 0);
      setTotalCount(data.total_count || 0);
    } catch (err) {
      setError(err.message || 'Failed to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, typeFilter]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleToggleRead = async (notif) => {
    try {
      await notificationsService.setRead(notif.id, !notif.is_read);
      await loadNotifications();
    } catch (err) {
      setError(err.message || 'Failed to update notification.');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationsService.markAllRead();
      await loadNotifications();
    } catch (err) {
      setError(err.message || 'Failed to mark all as read.');
    }
  };

  const handleDelete = async (id) => {
    try {
      await notificationsService.delete(id);
      await loadNotifications();
    } catch (err) {
      setError(err.message || 'Failed to delete notification.');
    }
  };

  const handleOpenLink = async (notif) => {
    if (!notif.is_read) {
      await notificationsService.setRead(notif.id, true).catch(() => {});
    }
    if (notif.link) {
      navigate(notif.link);
    }
  };

  const statusTabs = [
    { id: 'all', label: 'All', count: totalCount },
    { id: 'unread', label: 'Unread', count: unreadCount },
    { id: 'read', label: 'Read', count: Math.max(totalCount - unreadCount, 0) },
  ];

  const typePills = [
    { id: 'all', label: 'All Types' },
    { id: 'task_assigned', label: 'Task Assignments' },
    { id: 'status_update', label: 'Status Updates' },
    { id: 'deadline_approaching', label: 'Deadlines' },
    { id: 'project_activity', label: 'Project Activity' },
  ];

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Notifications</h1>
          {unreadCount > 0 && (
            <span className="px-2.5 py-0.5 rounded-full bg-blue-600 text-white text-xs font-semibold tabular-nums">
              {unreadCount} unread
            </span>
          )}
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={handleMarkAllRead}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition cursor-pointer"
          >
            <FiCheckCircle className="w-3.5 h-3.5 text-blue-600" />
            <span>Mark all as read</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-600 text-xs font-medium">
          {error}
        </div>
      )}

      {/* Main Card */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {/* Status Tabs + Type Filter */}
        <div className="px-6 pt-3 pb-3 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-6">
            {statusTabs.map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`pb-2 text-xs font-semibold border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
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

          <div className="flex flex-wrap items-center gap-1.5">
            {typePills.map((pill) => {
              const active = typeFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setTypeFilter(pill.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Notification List */}
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500">Loading notifications...</div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <FiBell className="w-5 h-5" />
            </div>
            <div className="text-sm font-semibold text-slate-800">No notifications</div>
            <p className="text-xs text-slate-500">
              Alerts for task assignments, status changes, approaching deadlines, and project activities will appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((n) => {
              const meta = TYPE_META[n.type] || {
                label: 'Activity',
                icon: <FiBell className="w-4 h-4 text-slate-500" />,
                iconBg: 'bg-slate-100 border-slate-200',
              };
              return (
                <div
                  key={n.id}
                  className={`px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition ${
                    n.is_read ? 'bg-white hover:bg-slate-50/60' : 'bg-blue-50/35 hover:bg-blue-50/55'
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${meta.iconBg}`}
                    >
                      {meta.icon}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        {!n.is_read && (
                          <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" title="Unread"></span>
                        )}
                        <span className="text-xs font-bold text-slate-900">{n.title}</span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold">
                          {meta.label}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{n.message}</p>
                      <div className="text-[11px] text-slate-400">
                        {new Date(n.created_at).toLocaleString()}
                      </div>
                    </div>
                  </div>

                  {/* Actions: Open, Mark Read/Unread, Delete */}
                  <div className="flex items-center gap-1.5 shrink-0 sm:pl-4">
                    {n.link && (
                      <button
                        type="button"
                        onClick={() => handleOpenLink(n)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-[11px] font-semibold transition cursor-pointer"
                        title="Open related item"
                      >
                        <span>Open</span>
                        <FiExternalLink className="w-3 h-3" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleToggleRead(n)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold transition cursor-pointer"
                      title={n.is_read ? 'Mark as unread' : 'Mark as read'}
                    >
                      {n.is_read ? (
                        <>
                          <FiCircle className="w-3 h-3 text-blue-600" />
                          <span>Mark unread</span>
                        </>
                      ) : (
                        <>
                          <FiCheck className="w-3 h-3 text-emerald-600" />
                          <span>Mark read</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(n.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                      title="Delete notification"
                    >
                      <FiTrash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
