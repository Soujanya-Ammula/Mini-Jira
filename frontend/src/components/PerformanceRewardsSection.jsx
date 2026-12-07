import React, { useState, useEffect, useCallback } from 'react';
import {
  FiAward,
  FiPlus,
  FiX,
  FiCheck,
  FiLock,
  FiArrowUpRight,
  FiClock,
  FiAlertCircle,
  FiChevronRight,
} from 'react-icons/fi';
import { performanceService, authService } from '../services/api';

const TIER_BADGE_STYLES = {
  Beginner: 'bg-stone-100 text-stone-700 border-stone-200',
  Bronze: 'bg-orange-50 text-orange-800 border-orange-200',
  Silver: 'bg-slate-100 text-slate-700 border-slate-300',
  Gold: 'bg-amber-50 text-amber-800 border-amber-300',
  Platinum: 'bg-sky-50 text-sky-800 border-sky-200',
  Elite: 'bg-violet-50 text-violet-800 border-violet-200',
  Legend: 'bg-indigo-50 text-indigo-800 border-indigo-200',
};

const TIER_DOT_COLORS = {
  Beginner: 'bg-stone-500',
  Bronze: 'bg-orange-500',
  Silver: 'bg-slate-400',
  Gold: 'bg-amber-500',
  Platinum: 'bg-sky-500',
  Elite: 'bg-violet-500',
  Legend: 'bg-indigo-600',
};

const getInitials = (name) => {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return parts[0][0] ? parts[0][0].toUpperCase() : 'U';
};

function RankChip({ rank }) {
  if (rank === 1) {
    return (
      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-xs font-bold tabular-nums">
        1
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold tabular-nums">
        2
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-orange-100 text-orange-800 border border-orange-200 text-xs font-bold tabular-nums">
        3
      </span>
    );
  }
  return (
    <span className="inline-flex items-center justify-center w-6 h-6 text-xs font-semibold text-slate-500 tabular-nums">
      {rank}
    </span>
  );
}

function TierPill({ level }) {
  const style = TIER_BADGE_STYLES[level] || 'bg-slate-100 text-slate-700 border-slate-200';
  const dot = TIER_DOT_COLORS[level] || 'bg-slate-400';
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-semibold ${style}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${dot}`}></span>
      {level}
    </span>
  );
}

export default function PerformanceRewardsSection() {
  const [data, setData] = useState(null);
  const [me, setMe] = useState(null);
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [activeTab, setActiveTab] = useState('leaderboard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Log activity modal state
  const [awardModalOpen, setAwardModalOpen] = useState(false);
  const [awardUserId, setAwardUserId] = useState('');
  const [awardActivity, setAwardActivity] = useState('complete_task');
  const [awardNote, setAwardNote] = useState('');
  const [awardSubmitting, setAwardSubmitting] = useState(false);
  const [awardError, setAwardError] = useState('');

  const loadPerformance = useCallback(async () => {
    setError('');
    try {
      const [summaryData, meData] = await Promise.all([
        performanceService.getSummary(),
        authService.getMe(),
      ]);
      setData(summaryData);
      setMe(meData);
      if (!awardUserId && summaryData.leaderboard?.length > 0) {
        setAwardUserId(String(summaryData.leaderboard[0].user_id));
      }
    } catch (err) {
      console.error('Failed to load performance data', err);
      setError(err.message || 'Unable to load performance data.');
    } finally {
      setLoading(false);
    }
  }, [awardUserId]);

  useEffect(() => {
    loadPerformance();
  }, [loadPerformance]);

  const isManagerOrAdmin = me?.role === 'admin' || me?.role === 'manager';

  const handleAwardSubmit = async (e) => {
    e.preventDefault();
    if (!awardUserId || !awardActivity) return;
    setAwardSubmitting(true);
    setAwardError('');
    try {
      await performanceService.awardPoints({
        user_id: parseInt(awardUserId, 10),
        activity_type: awardActivity,
        note: awardNote.trim() || null,
      });
      setAwardNote('');
      setAwardModalOpen(false);
      await loadPerformance();
    } catch (err) {
      setAwardError(err.message || 'Could not save activity.');
    } finally {
      setAwardSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-sm text-slate-500">
        Loading performance metrics...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-white p-5 rounded-2xl border border-rose-200 text-rose-600 text-sm">
        {error || 'Performance metrics unavailable.'}
      </div>
    );
  }

  const inspectedUser =
    (selectedUserId && data.leaderboard.find((u) => u.user_id === selectedUserId)) ||
    data.current_user;

  const isViewingSelf = inspectedUser?.user_id === data.current_user?.user_id;
  const summary = inspectedUser?.monthly_summary || {};
  const isMaxLevel = !inspectedUser?.next_level;

  const tabs = [
    { id: 'leaderboard', label: 'Leaderboard', count: data.leaderboard.length },
    { id: 'earn', label: 'Point Rules', count: data.activity_rules.length },
    { id: 'levels', label: 'Reward Tiers', count: data.reward_levels.length },
    { id: 'feed', label: 'Activity Log', count: data.recent_events.length },
  ];

  return (
    <section className="space-y-5">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 tracking-tight">
            Performance &amp; Rewards
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Track points earned from tasks and reviews, tier milestones, and team standings.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!isViewingSelf && (
            <button
              onClick={() => setSelectedUserId(null)}
              className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition cursor-pointer"
            >
              View my stats
            </button>
          )}
          {isManagerOrAdmin && (
            <button
              onClick={() => {
                setAwardUserId(String(inspectedUser?.user_id || data.leaderboard[0]?.user_id || ''));
                setAwardError('');
                setAwardModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition cursor-pointer"
            >
              <FiPlus className="w-3.5 h-3.5" />
              Log Activity
            </button>
          )}
        </div>
      </div>

      {/* Overview Row: Progress Widget + Monthly Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Progress & Next Reward Card */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-full bg-slate-900 text-white flex items-center justify-center text-sm font-bold shrink-0">
                {getInitials(inspectedUser.full_name)}
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-bold text-slate-900">
                    {inspectedUser.full_name}
                  </h3>
                  <TierPill level={inspectedUser.current_level} />
                  <span className="text-xs text-slate-400 font-medium tabular-nums">
                    Rank #{inspectedUser.rank}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 capitalize">
                  {inspectedUser.role} · Current reward: {inspectedUser.current_reward}
                </p>
              </div>
            </div>

            <div className="text-left sm:text-right">
              <div className="text-[11px] font-medium text-slate-500">Current Points</div>
              <div className="text-2xl font-bold text-slate-900 tabular-nums leading-tight mt-0.5">
                {inspectedUser.current_points}
                {!isMaxLevel && (
                  <span className="text-sm font-medium text-slate-400">
                    {' '}/ {inspectedUser.next_target}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600">
                {isMaxLevel
                  ? 'Top tier reached'
                  : `Progress to ${inspectedUser.next_level}`}
              </span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {inspectedUser.progress_percent}%
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-600 rounded-full transition-all duration-500"
                style={{ width: `${inspectedUser.progress_percent}%` }}
              ></div>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="tabular-nums">
                {inspectedUser.current_points} pts earned
              </span>
              {isMaxLevel ? (
                <span className="font-medium text-indigo-700">Legend tier unlocked</span>
              ) : (
                <span className="tabular-nums">
                  {inspectedUser.points_remaining} pts remaining
                </span>
              )}
            </div>
          </div>

          {/* Next Milestone Strip */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <FiAward className="w-3.5 h-3.5 text-blue-600" />
                {isMaxLevel ? 'Unlocked Tier Perks' : `Next Reward · ${inspectedUser.next_level} Level`}
              </div>
              <div className="text-sm font-semibold text-slate-900">
                {inspectedUser.next_reward}
              </div>
              {!isMaxLevel && (
                <p className="text-xs text-slate-500">
                  Earn <span className="font-semibold text-slate-700 tabular-nums">{inspectedUser.points_remaining}</span> more points to reach {inspectedUser.next_target} pts.
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5 sm:justify-end">
              {(inspectedUser.next_perks || []).map((perk, idx) => (
                <span
                  key={idx}
                  className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-medium text-slate-700"
                >
                  {perk}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Monthly Performance Breakdown */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Monthly Summary</h3>
                <p className="text-xs text-slate-500 mt-0.5">{inspectedUser.full_name}</p>
              </div>
              <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg tabular-nums">
                {inspectedUser.current_points} pts
              </span>
            </div>

            <dl className="divide-y divide-slate-100 text-xs mt-1">
              <SummaryRow label="Tasks completed" value={summary.tasks_completed ?? 0} />
              <SummaryRow label="Bug fixes" value={summary.bug_fixes ?? 0} />
              <SummaryRow label="Code reviews" value={summary.code_reviews ?? 0} />
              <SummaryRow label="Documentation" value={summary.documentation ?? 0} />
              <SummaryRow
                label="Early deliveries & high-priority"
                value={(summary.completed_before_deadline ?? 0) + (summary.high_priority_features ?? 0)}
              />
              <SummaryRow
                label="Deadlines missed"
                value={summary.deadlines_missed ?? 0}
                danger={(summary.deadlines_missed ?? 0) > 0}
              />
            </dl>
          </div>

          <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Next milestone</span>
            <span className="font-semibold text-slate-900 tabular-nums">
              {isMaxLevel
                ? 'Legend (300+ pts)'
                : `${inspectedUser.next_level} · ${inspectedUser.points_remaining} pts to go`}
            </span>
          </div>
        </div>
      </div>

      {/* Tabbed Tables Container */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {/* Underline Tabs */}
        <div className="px-6 pt-3 border-b border-slate-200 flex items-center justify-between gap-4 overflow-x-auto">
          <div className="flex items-center gap-6">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`pb-3 text-xs font-semibold border-b-2 transition whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                    isActive
                      ? 'border-blue-600 text-slate-900'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-md tabular-nums ${
                      isActive ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab Content */}
        <div className="p-0">
          {/* Leaderboard */}
          {activeTab === 'leaderboard' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-6 w-16">Rank</th>
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-4 text-right">Points</th>
                    <th className="py-3 px-4">Tier</th>
                    <th className="py-3 px-4">Progress</th>
                    <th className="py-3 px-6 text-right">Next Target</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {data.leaderboard.map((emp) => {
                    const isSelected = emp.user_id === inspectedUser.user_id;
                    const isMe = emp.user_id === data.current_user.user_id;
                    return (
                      <tr
                        key={emp.user_id}
                        onClick={() => setSelectedUserId(emp.user_id)}
                        className={`cursor-pointer transition ${
                          isSelected ? 'bg-blue-50/50' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-3.5 px-6">
                          <RankChip rank={emp.rank} />
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-full bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center text-[10px] font-bold shrink-0">
                              {getInitials(emp.full_name)}
                            </div>
                            <div>
                              <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                                <span>{emp.full_name}</span>
                                {isMe && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-900 text-white">
                                    You
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400 capitalize">{emp.role}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-bold text-slate-900 tabular-nums">
                          {emp.current_points}
                        </td>
                        <td className="py-3.5 px-4">
                          <TierPill level={emp.current_level} />
                        </td>
                        <td className="py-3.5 px-4 min-w-[140px]">
                          <div className="flex items-center gap-2.5">
                            <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-blue-600 rounded-full"
                                style={{ width: `${emp.progress_percent}%` }}
                              ></div>
                            </div>
                            <span className="text-[11px] font-medium text-slate-500 tabular-nums w-8 text-right">
                              {emp.progress_percent}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-6 text-right whitespace-nowrap">
                          {emp.next_level ? (
                            <span className="text-slate-600 inline-flex items-center gap-1 tabular-nums">
                              <span>{emp.next_target} pts</span>
                              <FiChevronRight className="w-3.5 h-3.5 text-slate-400" />
                            </span>
                          ) : (
                            <span className="text-indigo-700 font-semibold">Max tier</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Point Rules */}
          {activeTab === 'earn' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-6">Activity</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-6 text-right">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {data.activity_rules.map((rule) => {
                    const isPositive = rule.points > 0;
                    return (
                      <tr key={rule.key} className="hover:bg-slate-50/70">
                        <td className="py-3 px-6 font-medium text-slate-900">{rule.label}</td>
                        <td className="py-3 px-4 text-slate-500 capitalize">{rule.category}</td>
                        <td className="py-3 px-6 text-right">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-md font-semibold tabular-nums border ${
                              isPositive
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {isPositive ? `+${rule.points}` : rule.points}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Reward Tiers */}
          {activeTab === 'levels' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-6">Points Range</th>
                    <th className="py-3 px-4">Tier</th>
                    <th className="py-3 px-4">Reward</th>
                    <th className="py-3 px-6 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {data.reward_levels.map((tier) => {
                    const isCurrent = tier.level === inspectedUser.current_level;
                    const isUnlocked = inspectedUser.current_points >= tier.min_points;
                    return (
                      <tr
                        key={tier.level}
                        className={isCurrent ? 'bg-blue-50/50' : 'hover:bg-slate-50/70'}
                      >
                        <td className="py-3.5 px-6 font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {tier.range_label}
                        </td>
                        <td className="py-3.5 px-4">
                          <TierPill level={tier.level} />
                        </td>
                        <td className="py-3.5 px-4 text-slate-700 font-medium">{tier.reward}</td>
                        <td className="py-3.5 px-6 text-right whitespace-nowrap">
                          {isCurrent ? (
                            <span className="inline-flex items-center gap-1 text-blue-700 font-semibold">
                              <FiArrowUpRight className="w-3.5 h-3.5" /> Current
                            </span>
                          ) : isUnlocked ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                              <FiCheck className="w-3.5 h-3.5" /> Unlocked
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-slate-400 font-medium">
                              <FiLock className="w-3 h-3" /> Locked
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Activity Log */}
          {activeTab === 'feed' && (
            <div className="divide-y divide-slate-100">
              {data.recent_events.length === 0 ? (
                <div className="py-10 px-6 text-center text-xs text-slate-500">
                  No manual adjustments logged yet. Points are also calculated automatically from completed tasks and reviews.
                </div>
              ) : (
                data.recent_events.map((ev) => {
                  const isPos = ev.points > 0;
                  return (
                    <div
                      key={ev.id}
                      className="py-3.5 px-6 flex items-center justify-between gap-4 hover:bg-slate-50/60 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">
                          {ev.user_name}{' '}
                          <span className="font-normal text-slate-500">· {ev.activity_label}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5 truncate">
                          <FiClock className="w-3 h-3 shrink-0" />
                          <span>{new Date(ev.created_at).toLocaleDateString()}</span>
                          <span>· by {ev.awarded_by_name}</span>
                          {ev.note && <span>· {ev.note}</span>}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-md font-semibold tabular-nums shrink-0 border ${
                          isPos
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        {isPos ? `+${ev.points}` : ev.points}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {/* Log Activity Modal */}
      {awardModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 relative space-y-5">
            <button
              onClick={() => setAwardModalOpen(false)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition cursor-pointer"
            >
              <FiX className="w-4 h-4" />
            </button>

            <div>
              <h3 className="text-base font-bold text-slate-900">Log Performance Activity</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Record an activity to add or deduct points on the team leaderboard.
              </p>
            </div>

            {awardError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-600 text-xs font-medium flex items-center gap-2">
                <FiAlertCircle className="w-4 h-4 shrink-0" />
                <span>{awardError}</span>
              </div>
            )}

            <form onSubmit={handleAwardSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Employee
                </label>
                <select
                  value={awardUserId}
                  onChange={(e) => setAwardUserId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 outline-none"
                  required
                >
                  {data.leaderboard.map((emp) => (
                    <option key={emp.user_id} value={emp.user_id}>
                      {emp.full_name} ({emp.current_points} pts · {emp.current_level})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Activity
                </label>
                <select
                  value={awardActivity}
                  onChange={(e) => setAwardActivity(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 outline-none"
                  required
                >
                  {data.activity_rules.map((rule) => (
                    <option key={rule.key} value={rule.key}>
                      {rule.label} ({rule.points > 0 ? `+${rule.points}` : rule.points} pts)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Note <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Resolved production auth bug before release"
                  value={awardNote}
                  onChange={(e) => setAwardNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAwardModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={awardSubmitting}
                  className="px-4 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-xl transition cursor-pointer disabled:opacity-50"
                >
                  {awardSubmitting ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

function SummaryRow({ label, value, danger = false }) {
  return (
    <div className="py-2.5 flex items-center justify-between">
      <dt className="text-slate-600">{label}</dt>
      <dd className={`font-semibold tabular-nums ${danger ? 'text-rose-600' : 'text-slate-900'}`}>
        {value}
      </dd>
    </div>
  );
}
