import React, { useState, useEffect } from 'react';
import { Outlet, Link, useNavigate, useLocation } from 'react-router-dom';
import {
  FiHome,
  FiFolder,
  FiCheckSquare,
  FiUsers,
  FiLogOut,
  FiChevronDown,
  FiPlus,
  FiBell,
  FiMenu,
  FiX,
  FiClock,
  FiAlertCircle,
  FiBriefcase,
  FiLayers,
  FiBarChart2,
  FiUserCheck,
} from 'react-icons/fi';
import { authService, organizationsService, projectsService, notificationsService } from '../services/api';

export default function DashboardLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState(null);
  const [organizations, setOrganizations] = useState([]);
  const [currentOrg, setCurrentOrg] = useState(null);
  const [currentWorkspace, setCurrentWorkspace] = useState(null);
  const [sidebarProjects, setSidebarProjects] = useState([]);
  const [notifItems, setNotifItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // Menus & popovers
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  // Create Org / Workspace Modals
  const [showCreateOrgModal, setShowCreateOrgModal] = useState(false);
  const [showCreateWsModal, setShowCreateWsModal] = useState(false);
  const [targetOrgForWs, setTargetOrgForWs] = useState(null);
  const [newOrgName, setNewOrgName] = useState('');
  const [newWsName, setNewWsName] = useState('');
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');

  useEffect(() => {
    let active = true;
    const fetchInitialData = async () => {
      try {
        const userData = await authService.getMe();
        if (active) setUser(userData);

        const [orgs, projs, notifData] = await Promise.all([
          organizationsService.getOrganizations().catch(() => []),
          projectsService.getAll().catch(() => []),
          notificationsService.getAll('all', 'all').catch(() => ({ items: [], unread_count: 0 })),
        ]);

        if (!active) return;

        setSidebarProjects(projs || []);
        setNotifItems((notifData?.items || []).slice(0, 8));
        setUnreadCount(notifData?.unread_count || 0);

        if (orgs && orgs.length > 0) {
          setOrganizations(orgs);
          const savedOrgId = localStorage.getItem('flowtrack_current_org_id');
          const matchedOrg = orgs.find((o) => String(o.id) === savedOrgId) || orgs[0];
          setCurrentOrg(matchedOrg);

          if (matchedOrg.workspaces && matchedOrg.workspaces.length > 0) {
            const savedWsId = localStorage.getItem('flowtrack_current_ws_id');
            const matchedWs =
              matchedOrg.workspaces.find((w) => String(w.id) === savedWsId) ||
              matchedOrg.workspaces[0];
            setCurrentWorkspace(matchedWs);
          }
        }
      } catch (err) {
        console.error('Failed to load user or workspace state', err);
        authService.removeToken();
        navigate('/login');
      }
    };

    fetchInitialData();
    return () => {
      active = false;
    };
  }, [navigate, location.pathname]);

  const handleSelectWorkspace = (org, ws) => {
    setCurrentOrg(org);
    setCurrentWorkspace(ws);
    localStorage.setItem('flowtrack_current_org_id', org.id);
    localStorage.setItem('flowtrack_current_ws_id', ws.id);
    setDropdownOpen(false);
  };

  const handleCreateOrg = async (e) => {
    e.preventDefault();
    if (!newOrgName.trim()) return;
    setModalSubmitting(true);
    setModalError('');
    try {
      const created = await organizationsService.createOrganization({ name: newOrgName.trim() });
      const updatedOrgs = await organizationsService.getOrganizations();
      setOrganizations(updatedOrgs);
      const matched = updatedOrgs.find((o) => o.id === created.id) || created;
      setCurrentOrg(matched);
      if (matched.workspaces && matched.workspaces.length > 0) {
        setCurrentWorkspace(matched.workspaces[0]);
        localStorage.setItem('flowtrack_current_ws_id', matched.workspaces[0].id);
      }
      localStorage.setItem('flowtrack_current_org_id', matched.id);
      setNewOrgName('');
      setShowCreateOrgModal(false);
      setDropdownOpen(false);
    } catch (err) {
      setModalError(err.message || 'Failed to create organization');
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleCreateWs = async (e) => {
    e.preventDefault();
    const orgTarget = targetOrgForWs || currentOrg;
    if (!newWsName.trim() || !orgTarget) return;
    setModalSubmitting(true);
    setModalError('');
    try {
      const created = await organizationsService.createWorkspace(orgTarget.id, {
        name: newWsName.trim(),
      });
      const updatedOrgs = await organizationsService.getOrganizations();
      setOrganizations(updatedOrgs);
      const matchedOrg = updatedOrgs.find((o) => o.id === orgTarget.id);
      if (matchedOrg) {
        setCurrentOrg(matchedOrg);
        const matchedWs = matchedOrg.workspaces.find((w) => w.id === created.id) || created;
        setCurrentWorkspace(matchedWs);
        localStorage.setItem('flowtrack_current_org_id', matchedOrg.id);
        localStorage.setItem('flowtrack_current_ws_id', matchedWs.id);
      }
      setNewWsName('');
      setShowCreateWsModal(false);
      setDropdownOpen(false);
    } catch (err) {
      setModalError(err.message || 'Failed to create workspace');
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleLogout = () => {
    authService.removeToken();
    navigate('/login');
  };

  const getInitials = (name) => {
    if (!name) return 'U';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return parts[0][0] ? parts[0][0].toUpperCase() : 'U';
  };

  const menuItems = [
    { name: 'Dashboard', path: '/', icon: <FiHome className="w-4 h-4" /> },
    { name: 'Projects', path: '/projects', icon: <FiFolder className="w-4 h-4" /> },
    { name: 'Issues & Tasks', path: '/tasks', icon: <FiCheckSquare className="w-4 h-4" /> },
    { name: 'My Tasks', path: '/my-tasks', icon: <FiUserCheck className="w-4 h-4" /> },
    { name: 'Reports & Analytics', path: '/reports', icon: <FiBarChart2 className="w-4 h-4" /> },
    { name: 'Notifications', path: '/notifications', icon: <FiBell className="w-4 h-4" />, badge: unreadCount },
    ...(user?.role === 'admin' || user?.role === 'manager'
      ? [{ name: 'Team & Roles', path: '/users', icon: <FiUsers className="w-4 h-4" /> }]
      : []),
  ];

  const refreshNotifications = async () => {
    try {
      const notifData = await notificationsService.getAll('all', 'all');
      setNotifItems((notifData?.items || []).slice(0, 8));
      setUnreadCount(notifData?.unread_count || 0);
    } catch {
      // ignore transient errors
    }
  };

  const handleMarkAllHeaderRead = async () => {
    await notificationsService.markAllRead().catch(() => {});
    await refreshNotifications();
  };

  const handleToggleHeaderNotif = async (e, notif) => {
    e.stopPropagation();
    await notificationsService.setRead(notif.id, !notif.is_read).catch(() => {});
    await refreshNotifications();
  };

  const renderSidebarContent = () => (
    <>
      {/* Brand & Workspace Header */}
      <div className="p-5 border-b border-white/5 relative">
        <div className="flex items-center justify-between">
          <Link to="/" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-sky-400 p-0.5 shadow-md shadow-blue-500/20 flex items-center justify-center">
              <div className="w-full h-full bg-[#081226] rounded-[10px] flex items-center justify-center">
                <svg className="w-5 h-5 text-sky-400" viewBox="0 0 24 24" fill="currentColor">
                  <path
                    d="M4 12l5 5L20 6"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                  <path d="M16 10h4M17 14h3M18 18h2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </div>
            </div>
            <span className="font-extrabold text-lg tracking-tight text-white">Mini Jira</span>
          </Link>

          <button
            onClick={() => setDropdownOpen(!dropdownOpen)}
            className="p-1.5 hover:bg-white/10 rounded-lg text-slate-400 hover:text-white transition cursor-pointer"
            title="Switch Workspace"
          >
            <FiChevronDown className={`w-4 h-4 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {/* Current Workspace Tagline */}
        <div className="mt-2.5 flex items-center justify-between text-xs text-slate-400 px-1">
          <span className="truncate max-w-[170px] font-medium text-slate-300">
            {currentWorkspace?.name || currentOrg?.name || 'Workspace'}
          </span>
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-500/20 text-sky-400 border border-blue-400/20 uppercase">
            Pro
          </span>
        </div>

        {/* Switcher Dropdown */}
        {dropdownOpen && (
          <div className="absolute top-20 left-4 right-4 bg-[#0d1d3d] rounded-2xl shadow-2xl border border-blue-500/30 p-3 z-50">
            <div className="text-[10px] font-bold tracking-wider text-slate-400 uppercase px-2 mb-2 flex items-center justify-between">
              <span>Organizations</span>
              <button
                type="button"
                onClick={() => {
                  setModalError('');
                  setNewOrgName('');
                  setShowCreateOrgModal(true);
                }}
                className="text-sky-400 hover:text-sky-300 font-bold text-xs cursor-pointer"
              >
                + new org
              </button>
            </div>

            <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
              {organizations.map((org) => (
                <div key={org.id} className="border-b border-white/5 pb-1.5 last:border-b-0">
                  <div className="text-xs font-bold text-slate-300 px-2 py-1 flex items-center justify-between gap-2">
                    <span className="truncate flex items-center gap-1.5">
                      <FiBriefcase className="w-3 h-3 text-sky-400 shrink-0" />
                      {org.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setTargetOrgForWs(org);
                        setModalError('');
                        setNewWsName('');
                        setShowCreateWsModal(true);
                      }}
                      className="text-[10px] text-sky-400 hover:underline shrink-0 cursor-pointer"
                    >
                      + ws
                    </button>
                  </div>

                  <div className="pl-2 space-y-0.5 mt-0.5">
                    {org.workspaces?.map((ws) => {
                      const isSelected = currentWorkspace?.id === ws.id;
                      return (
                        <button
                          key={ws.id}
                          type="button"
                          onClick={() => handleSelectWorkspace(org, ws)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between transition cursor-pointer ${
                            isSelected
                              ? 'bg-blue-600 text-white font-bold'
                              : 'text-slate-400 hover:bg-white/5 hover:text-white'
                          }`}
                        >
                          <span className="truncate flex items-center gap-1.5">
                            <FiLayers className="w-3 h-3 shrink-0 opacity-70" />
                            {ws.name}
                          </span>
                          {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white"></span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Primary Navigation */}
      <div className="flex-1 p-4 space-y-6 overflow-y-auto">
        <div>
          <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-3 mb-2">
            Menu
          </div>
          <nav className="space-y-1">
            {menuItems.map((item) => {
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.name}
                  to={item.path}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl transition text-xs font-medium ${
                    isActive
                      ? 'bg-blue-600 text-white font-bold shadow-lg shadow-blue-600/30'
                      : 'text-slate-400 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    {item.icon}
                    <span>{item.name}</span>
                  </span>
                  {item.badge > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                        isActive ? 'bg-white/20 text-white' : 'bg-blue-600 text-white'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Live Workspace Projects Shortcuts */}
        <div>
          <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-3 mb-2 flex items-center justify-between">
            <span>Projects</span>
            <Link
              to="/projects"
              onClick={() => setMobileMenuOpen(false)}
              className="text-sky-400 hover:text-sky-300 text-[10px] font-semibold"
            >
              All
            </Link>
          </div>
          <div className="space-y-1">
            {sidebarProjects.length === 0 ? (
              <div className="px-3.5 py-2 text-[11px] text-slate-500">No projects yet</div>
            ) : (
              sidebarProjects.slice(0, 5).map((proj) => (
                <Link
                  key={proj.id}
                  to={`/tasks?project=${proj.id}`}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl text-xs text-slate-400 hover:bg-white/5 hover:text-white transition"
                >
                  <span className="truncate">{proj.name}</span>
                  <span className="text-[10px] font-bold text-slate-500 shrink-0">{proj.key}</span>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Bottom Tenant Info */}
      <div className="p-4 border-t border-white/5">
        <div className="p-3 bg-[#0d1c3b] rounded-2xl border border-blue-500/20">
          <div className="flex items-center gap-2 text-xs font-bold text-sky-400">
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
            <span>Active Tenant</span>
          </div>
          <p className="text-xs text-white font-semibold mt-1 truncate">
            {currentOrg?.name || 'Mini Jira Platform'}
          </p>
        </div>
      </div>
    </>
  );

  return (
    <div className="flex h-screen bg-[#f1f5f9] text-slate-800 font-sans selection:bg-blue-600 selection:text-white">
      {/* Desktop Deep Blue Sidebar */}
      <aside className="w-64 bg-[#081226] text-white flex-col border-r border-[#0f2142] shadow-2xl relative z-30 shrink-0 hidden md:flex select-none">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="w-64 bg-[#081226] text-white flex flex-col h-full shadow-2xl relative z-10">
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-white rounded-lg"
            >
              <FiX className="w-5 h-5" />
            </button>
            {renderSidebarContent()}
          </div>
          <div
            className="flex-1 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          ></div>
        </div>
      )}

      {/* Main Container */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Header */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 md:px-6 py-3 flex justify-between items-center shadow-xs gap-4">
          {/* Mobile Menu Button & Brand */}
          <div className="flex items-center gap-2.5 md:hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="p-2 rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label="Open menu"
            >
              <FiMenu className="w-5 h-5" />
            </button>
            <span className="text-slate-900 font-bold text-sm">Mini Jira</span>
          </div>

          {/* Active Organization / Workspace Breadcrumb */}
          <div className="hidden md:flex items-center gap-2 text-xs text-slate-500">
            <span className="font-medium text-slate-400">{currentOrg?.name || 'Organization'}</span>
            <span className="text-slate-300">/</span>
            <span className="font-semibold text-slate-800 bg-slate-100 px-2.5 py-1 rounded-lg">
              {currentWorkspace?.name || 'Workspace'}
            </span>
          </div>

          {/* Right Header Controls */}
          <div className="flex items-center gap-3 relative">
            {/* Notification Bell Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  const nextOpen = !notifOpen;
                  setNotifOpen(nextOpen);
                  setProfileOpen(false);
                  if (nextOpen) refreshNotifications();
                }}
                className="relative p-2 rounded-xl text-slate-500 hover:bg-slate-100 transition cursor-pointer"
                title="Notifications"
              >
                <FiBell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-rose-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 top-11 w-80 bg-white rounded-2xl border border-slate-200 shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">
                      Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllHeaderRead}
                        className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {notifItems.length === 0 ? (
                      <div className="p-5 text-center text-xs text-slate-400">
                        You&apos;re all caught up.
                      </div>
                    ) : (
                      notifItems.map((n) => (
                        <div
                          key={n.id}
                          onClick={async () => {
                            if (!n.is_read) {
                              await notificationsService.setRead(n.id, true).catch(() => {});
                              await refreshNotifications();
                            }
                            setNotifOpen(false);
                            navigate(n.link || '/notifications');
                          }}
                          className={`px-4 py-3 hover:bg-slate-50 flex items-start justify-between gap-2 text-xs cursor-pointer ${
                            n.is_read ? 'bg-white' : 'bg-blue-50/35'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-800 truncate flex items-center gap-1.5">
                              {!n.is_read && <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0"></span>}
                              <span className="truncate">{n.title}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">{n.message}</div>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => handleToggleHeaderNotif(e, n)}
                            className="text-[10px] font-semibold text-blue-600 hover:underline shrink-0 cursor-pointer"
                          >
                            {n.is_read ? 'Unread' : 'Read'}
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/70 text-center">
                    <Link
                      to="/notifications"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs font-semibold text-blue-600 hover:underline"
                    >
                      View all notifications
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Pill & Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((prev) => !prev);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 bg-slate-50 hover:bg-slate-100 py-1.5 px-3 rounded-full border border-slate-200/80 transition cursor-pointer"
              >
                <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-xs font-bold text-white shadow-xs">
                  {getInitials(user?.full_name)}
                </div>
                <div className="hidden sm:block text-left pr-1">
                  <span className="text-xs font-bold text-slate-800 block leading-tight">
                    {user ? user.full_name : 'Loading...'}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-400 capitalize block leading-none mt-0.5">
                    {user?.role || 'Member'}
                  </span>
                </div>
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-12 w-60 bg-white rounded-2xl border border-slate-200 shadow-xl p-3 z-50 space-y-2.5">
                  <div className="px-2 py-1 border-b border-slate-100">
                    <div className="text-xs font-bold text-slate-900 truncate">{user?.full_name}</div>
                    <div className="text-[11px] text-slate-500 truncate">{user?.email}</div>
                    <div className="text-[10px] font-semibold text-blue-600 capitalize mt-1">
                      {user?.role} · {currentWorkspace?.name || 'Workspace'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer"
                  >
                    <FiLogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Content Area */}
        <main className="flex-1 overflow-x-hidden overflow-y-auto p-6 md:p-8 bg-[#f8fafc]">
          <Outlet />
        </main>
      </div>

      {/* Modal: Create Organization */}
      {showCreateOrgModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6 relative">
            <button
              type="button"
              onClick={() => setShowCreateOrgModal(false)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              <FiX className="w-4 h-4" />
            </button>
            <h3 className="text-base font-bold text-slate-900 mb-1">Create Organization</h3>
            <p className="text-xs text-slate-500 mb-4">
              Add a new organization with its own default workspace.
            </p>
            {modalError && (
              <div className="mb-3 p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-600">
                {modalError}
              </div>
            )}
            <form onSubmit={handleCreateOrg} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Organization Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Acme Engineering"
                  value={newOrgName}
                  onChange={(e) => setNewOrgName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateOrgModal(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={modalSubmitting}
                  className="px-4 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-xl transition cursor-pointer disabled:opacity-50"
                >
                  {modalSubmitting ? 'Creating...' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create Workspace */}
      {showCreateWsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6 relative">
            <button
              type="button"
              onClick={() => setShowCreateWsModal(false)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              <FiX className="w-4 h-4" />
            </button>
            <h3 className="text-base font-bold text-slate-900 mb-1">
              New Workspace in {(targetOrgForWs || currentOrg)?.name}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Organize teams and projects into separate workspaces.
            </p>
            {modalError && (
              <div className="mb-3 p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-600">
                {modalError}
              </div>
            )}
            <form onSubmit={handleCreateWs} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Workspace Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Mobile Team"
                  value={newWsName}
                  onChange={(e) => setNewWsName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateWsModal(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={modalSubmitting}
                  className="px-4 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-xl transition cursor-pointer disabled:opacity-50"
                >
                  {modalSubmitting ? 'Creating...' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
