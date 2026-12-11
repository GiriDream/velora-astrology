import React, { useCallback, useEffect, useState } from 'react';
import {
  Users, Shield, ShieldAlert, ShieldCheck, Search, RefreshCw, Phone, Mail,
  Calendar, Layers, MessageSquare, CheckCircle2, Ban, Unlock, Trash2, Eye, X,
  Activity, ChevronLeft, ChevronRight, UserCog, Sparkles,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import ConfirmDialog from './ConfirmDialog';

function fmtDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  } catch {
    return String(iso).slice(0, 10);
  }
}

function fmtDateTime(iso) {
  if (!iso) return 'Never';
  try {
    return new Date(iso).toLocaleString(undefined, {
      year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  } catch {
    return String(iso);
  }
}

function StatCard({ icon: Icon, label, value, sub, tone = 'amber' }) {
  const tones = {
    amber: 'text-amber-300 border-amber-500/30 bg-amber-500/10',
    emerald: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10',
    rose: 'text-rose-300 border-rose-500/30 bg-rose-500/10',
    sky: 'text-sky-300 border-sky-500/30 bg-sky-500/10',
  };
  return (
    <div className="glass-card p-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="text-xs font-medium text-slate-400">{label}</div>
        <div className="font-display text-2xl font-semibold text-slate-100 mt-1">{value}</div>
        {sub && <div className="text-[11px] text-slate-400 mt-1">{sub}</div>}
      </div>
      <span className={`h-9 w-9 rounded-xl border flex items-center justify-center shrink-0 ${tones[tone]}`}>
        <Icon className="w-4 h-4" />
      </span>
    </div>
  );
}

export default function AdminPanel({ currentUser }) {
  const [stats, setStats] = useState(null);
  const [usersData, setUsersData] = useState({ users: [], total: 0, page: 1, limit: 20, totalPages: 1 });
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [selectedUser, setSelectedUser] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [blockTarget, setBlockTarget] = useState(null);
  const [blockReason, setBlockReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(query.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  const loadStats = useCallback(async () => {
    const s = await apiFetch('/admin/stats');
    setStats(s);
  }, []);

  const loadUsers = useCallback(async () => {
    const params = new URLSearchParams({
      q: debouncedQuery,
      status: statusFilter,
      role: roleFilter,
      sort: sortBy,
      page: String(page),
      limit: '20',
    });
    const data = await apiFetch(`/admin/users?${params.toString()}`);
    setUsersData(data);
  }, [debouncedQuery, statusFilter, roleFilter, sortBy, page]);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      await Promise.all([loadStats(), loadUsers()]);
    } catch (err) {
      setError(err.message || 'Could not load admin dashboard.');
    } finally {
      setLoading(false);
    }
  }, [loadStats, loadUsers]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(''), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  async function openUserDetail(u) {
    setDetailLoading(true);
    setError('');
    setSelectedUser({ user: u, profiles: [], activity: null });
    try {
      const detail = await apiFetch(`/admin/users/${u._id}`);
      setSelectedUser(detail);
    } catch (err) {
      setError(err.message || 'Could not load user activity.');
      setSelectedUser(null);
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleToggleBlock(target, shouldBlock, reason = '') {
    setBusyId(target._id);
    setError('');
    try {
      await apiFetch(`/admin/users/${target._id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isBlocked: shouldBlock, reason }),
      });
      setBlockTarget(null);
      setBlockReason('');
      setNotice(`${target.name} has been ${shouldBlock ? 'blocked' : 'unblocked'}.`);
      await refreshAll();
      if (selectedUser?.user?._id === target._id) {
        await openUserDetail(target);
      }
    } catch (err) {
      setError(err.message || 'Failed to update user status.');
    } finally {
      setBusyId('');
    }
  }

  async function handleToggleRole(target) {
    const nextRole = target.role === 'admin' ? 'user' : 'admin';
    setBusyId(target._id);
    setError('');
    try {
      await apiFetch(`/admin/users/${target._id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole }),
      });
      setNotice(`${target.name} is now ${nextRole === 'admin' ? 'an Administrator' : 'a standard User'}.`);
      await refreshAll();
      if (selectedUser?.user?._id === target._id) {
        await openUserDetail(target);
      }
    } catch (err) {
      setError(err.message || 'Failed to update user role.');
    } finally {
      setBusyId('');
    }
  }

  async function handleDeleteUser() {
    if (!deleteTarget) return;
    setBusyId(deleteTarget._id);
    setError('');
    try {
      await apiFetch(`/admin/users/${deleteTarget._id}`, { method: 'DELETE' });
      const deletedName = deleteTarget.name;
      if (selectedUser?.user?._id === deleteTarget._id) setSelectedUser(null);
      setDeleteTarget(null);
      setNotice(`Deleted ${deletedName} and all associated charts and history.`);
      await refreshAll();
    } catch (err) {
      setError(err.message || 'Could not delete user.');
      setDeleteTarget(null);
    } finally {
      setBusyId('');
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-100 flex items-center gap-2">
            <Shield className="w-6 h-6 text-amber-400" /> Velora Astrology Admin Panel
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Manage registered users, contact mobile numbers, chart activity, account status, and platform health.
          </p>
        </div>
        <button
          type="button"
          onClick={refreshAll}
          disabled={loading}
          className="btn-ghost !py-2 !px-3.5 !text-xs"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh data
        </button>
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/40 text-rose-300 text-sm">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/40 text-emerald-300 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {notice}
        </div>
      )}

      {/* Platform Statistics */}
      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            icon={Users}
            label="Total Registered Users"
            value={stats.users.total}
            sub={`${stats.users.verified} verified · ${stats.users.newLast7Days} new (7d) · ${stats.users.admins} admin`}
            tone="amber"
          />
          <StatCard
            icon={Layers}
            label="Kundli Profiles Created"
            value={stats.content.profiles}
            sub={`${stats.content.timelines} prediction timelines`}
            tone="sky"
          />
          <StatCard
            icon={MessageSquare}
            label="AI Chats & Life Audits"
            value={stats.content.chatThreads}
            sub={`${stats.content.feedbacks} audit verdicts${stats.content.accuracyPercent !== null ? ` (${stats.content.accuracyPercent}% match)` : ''}`}
            tone="emerald"
          />
          <StatCard
            icon={stats.users.blocked > 0 ? ShieldAlert : Activity}
            label="Account & Engine Health"
            value={`${stats.users.blocked} Blocked`}
            sub={`Ephemeris: ${stats.system.ephemerisDriver} · Cache hit ${stats.system.performance?.cacheHitRate ?? 0}%`}
            tone={stats.users.blocked > 0 ? 'rose' : 'emerald'}
          />
        </div>
      )}

      {/* Search & Filter Controls */}
      <div className="glass-card p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, email, or mobile number (+91...)"
            aria-label="Search users"
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-cosmos-950/70 border border-slate-700/80 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-400"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          aria-label="Filter by account status"
          className="px-3 py-2 rounded-xl bg-cosmos-950/70 border border-slate-700/80 text-xs text-slate-100"
        >
          <option value="all">Status: All</option>
          <option value="active">Active only</option>
          <option value="blocked">Blocked only</option>
          <option value="verified">Verified only</option>
          <option value="unverified">Unverified only</option>
        </select>

        <select
          value={roleFilter}
          onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }}
          aria-label="Filter by role"
          className="px-3 py-2 rounded-xl bg-cosmos-950/70 border border-slate-700/80 text-xs text-slate-100"
        >
          <option value="all">Role: All</option>
          <option value="user">Users</option>
          <option value="admin">Admins</option>
        </select>

        <select
          value={sortBy}
          onChange={(e) => { setSortBy(e.target.value); setPage(1); }}
          aria-label="Sort users"
          className="px-3 py-2 rounded-xl bg-cosmos-950/70 border border-slate-700/80 text-xs text-slate-100"
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="name">Name (A–Z)</option>
          <option value="profiles">Most profiles</option>
        </select>
      </div>

      {/* Users Table */}
      <div className="glass-card overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
          <span>
            Showing <strong className="text-slate-200">{usersData.users.length}</strong> of{' '}
            <strong className="text-slate-200">{usersData.total}</strong> users
          </span>
          <span>Page {usersData.page} of {usersData.totalPages}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-cosmos-950/70 text-slate-400 border-b border-slate-800/80">
              <tr>
                <th className="px-4 py-3 font-semibold">User</th>
                <th className="px-4 py-3 font-semibold">Mobile Number</th>
                <th className="px-4 py-3 font-semibold">Email</th>
                <th className="px-4 py-3 font-semibold">Registered</th>
                <th className="px-4 py-3 font-semibold text-center">Profiles</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {loading && usersData.users.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Loading user directory...
                  </td>
                </tr>
              ) : usersData.users.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No users match your search or filter criteria.
                  </td>
                </tr>
              ) : (
                usersData.users.map((u) => {
                  const isSelf = String(u._id) === String(currentUser?.id || currentUser?._id);
                  const busy = busyId === u._id;
                  return (
                    <tr key={u._id} className="hover:bg-cosmos-900/40 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-100">{u.name}</span>
                          {u.role === 'admin' && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-[10px] font-semibold text-amber-300">
                              ADMIN
                            </span>
                          )}
                          {isSelf && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-700/60 text-[10px] text-slate-300">
                              You
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 capitalize mt-0.5">
                          {u.gender || 'other'} · Last login: {fmtDate(u.lastLoginAt)}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        {u.phone ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 font-semibold font-mono">
                            <Phone className="w-3 h-3 text-amber-400 shrink-0" />
                            <span>{u.phone}</span>
                          </div>
                        ) : (
                          <span className="text-slate-500 italic">Not set</span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 text-slate-200">
                          <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate max-w-[200px]">{u.email}</span>
                        </div>
                        <div className="mt-1 flex gap-1.5">
                          <span className={`text-[10px] px-1.5 py-0.5 rounded border ${
                            u.verified
                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                              : 'bg-slate-800 border-slate-700 text-slate-400'
                          }`}>
                            {u.emailVerified ? 'Email verified' : u.phoneVerified ? 'Mobile verified' : 'Unverified'}
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3 text-slate-300 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-slate-500" />
                          {fmtDate(u.createdAt)}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-center">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/30 text-sky-300 font-semibold">
                          <Sparkles className="w-3 h-3" /> {u.profileCount}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        {u.isBlocked ? (
                          <span
                            title={u.blockedReason || 'Suspended'}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/40 text-rose-300 font-semibold"
                          >
                            <Ban className="w-3 h-3" /> Blocked
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-semibold">
                            <ShieldCheck className="w-3 h-3" /> Active
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openUserDetail(u)}
                            title="View user profiles & activity"
                            className="px-2 py-1 rounded-lg border border-slate-700/80 bg-cosmos-950/60 text-slate-300 hover:text-amber-300 hover:border-amber-400/50 inline-flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" /> View
                          </button>

                          {!isSelf && (
                            <>
                              {u.isBlocked ? (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleToggleBlock(u, false)}
                                  title="Unblock user"
                                  className="px-2 py-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 inline-flex items-center gap-1 disabled:opacity-50"
                                >
                                  <Unlock className="w-3.5 h-3.5" /> Unblock
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => { setBlockTarget(u); setBlockReason(''); }}
                                  title="Block user"
                                  className="px-2 py-1 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 inline-flex items-center gap-1 disabled:opacity-50"
                                >
                                  <Ban className="w-3.5 h-3.5" /> Block
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleToggleRole(u)}
                                title={u.role === 'admin' ? 'Demote to user' : 'Promote to admin'}
                                className="px-2 py-1 rounded-lg border border-slate-700/80 bg-cosmos-950/60 text-slate-300 hover:text-sky-300 hover:border-sky-400/50 inline-flex items-center gap-1 disabled:opacity-50"
                              >
                                <UserCog className="w-3.5 h-3.5" />
                                {u.role === 'admin' ? 'Demote' : 'Admin'}
                              </button>

                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setDeleteTarget(u)}
                                title="Delete user and all data"
                                className="p-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                                aria-label={`Delete ${u.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {usersData.totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="btn-ghost !py-1.5 !px-3 !text-xs disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Previous
            </button>
            <span className="text-slate-400">Page {usersData.page} of {usersData.totalPages}</span>
            <button
              type="button"
              disabled={page >= usersData.totalPages}
              onClick={() => setPage((p) => Math.min(usersData.totalPages, p + 1))}
              className="btn-ghost !py-1.5 !px-3 !text-xs disabled:opacity-40"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* User Detail & Activity Modal */}
      {selectedUser && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="User details and activity"
        >
          <div className="glass-card w-full max-w-2xl max-h-[88vh] overflow-y-auto p-6 space-y-5 animate-rise">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800/80 pb-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-slate-100 flex items-center gap-2">
                  {selectedUser.user.name}
                  {selectedUser.user.role === 'admin' && (
                    <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-xs text-amber-300">Admin</span>
                  )}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">{selectedUser.user.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                aria-label="Close user details"
                className="p-1.5 rounded-lg border border-slate-700 text-slate-400 hover:text-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30">
                <div className="text-amber-300 font-semibold">Mobile / Contact Number</div>
                <div className="text-sm font-mono font-bold text-slate-100 mt-1">
                  {selectedUser.user.phone || 'Not provided'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-cosmos-950/60 border border-slate-800">
                <div className="text-slate-400">Account Status</div>
                <div className="text-sm font-semibold text-slate-100 mt-1">
                  {selectedUser.user.isBlocked ? `Blocked (${selectedUser.user.blockedReason || 'No reason'})` : 'Active'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-cosmos-950/60 border border-slate-800">
                <div className="text-slate-400">Registered On</div>
                <div className="text-slate-200 mt-1">{fmtDateTime(selectedUser.user.createdAt)}</div>
              </div>
              <div className="p-3 rounded-xl bg-cosmos-950/60 border border-slate-800">
                <div className="text-slate-400">Last Login</div>
                <div className="text-slate-200 mt-1">{fmtDateTime(selectedUser.user.lastLoginAt)}</div>
              </div>
            </div>

            {detailLoading ? (
              <div className="py-6 text-center text-xs text-slate-400">Loading profiles and activity...</div>
            ) : (
              <>
                {selectedUser.activity && (
                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-cosmos-950/60 border border-slate-800">
                      <div className="text-slate-400">Kundli Profiles</div>
                      <div className="text-lg font-bold text-slate-100 mt-0.5">{selectedUser.profiles.length}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-cosmos-950/60 border border-slate-800">
                      <div className="text-slate-400">AI Chat Messages</div>
                      <div className="text-lg font-bold text-slate-100 mt-0.5">{selectedUser.activity.totalChatMessages}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-cosmos-950/60 border border-slate-800">
                      <div className="text-slate-400">Life Audit Answers</div>
                      <div className="text-lg font-bold text-slate-100 mt-0.5">{selectedUser.activity.feedbackCount}</div>
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    Saved Kundli Profiles ({selectedUser.profiles.length})
                  </h3>
                  {selectedUser.profiles.length === 0 ? (
                    <p className="text-xs text-slate-500">This user has not created any birth charts yet.</p>
                  ) : (
                    <ul className="space-y-2">
                      {selectedUser.profiles.map((p) => (
                        <li key={p._id} className="p-3 rounded-xl bg-cosmos-950/60 border border-slate-800 text-xs flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold text-slate-100">
                              {p.name} <span className="text-slate-400 font-normal">({p.label})</span>
                              {p.isPrimary && (
                                <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-500/20 text-[10px] text-amber-300">Primary</span>
                              )}
                            </div>
                            <div className="text-slate-400 mt-0.5">
                              Born {p.dateLocal} at {String(p.timeLocal || '').slice(0, 5)} · {p.placeName}
                            </div>
                          </div>
                          <div className="text-right text-slate-300">
                            <div>{p.lagna || '—'} Lagna · {p.rasi || '—'} Rasi</div>
                            <div className="text-[11px] text-slate-500">Created {fmtDate(p.createdAt)}</div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Block User Reason Modal */}
      {blockTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Block user account"
        >
          <form
            onSubmit={(e) => { e.preventDefault(); handleToggleBlock(blockTarget, true, blockReason); }}
            className="glass-card w-full max-w-md p-6 space-y-4 animate-rise"
          >
            <h3 className="font-display text-lg font-semibold text-slate-100">Block {blockTarget.name}?</h3>
            <p className="text-xs text-slate-400">
              Blocking suspends access immediately, revokes active sessions, and prevents signing in until unblocked.
            </p>
            <div>
              <label htmlFor="block-reason" className="block text-xs font-medium text-slate-300 mb-1.5">
                Reason (optional)
              </label>
              <input
                id="block-reason"
                type="text"
                maxLength={300}
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="e.g. Policy violation or spam activity"
                className="w-full px-3 py-2 rounded-xl bg-cosmos-950/70 border border-slate-700/80 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setBlockTarget(null)} className="btn-ghost !py-2 !px-3.5 !text-xs">
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === blockTarget._id}
                className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold disabled:opacity-50"
              >
                Confirm Block
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete User Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        busy={Boolean(deleteTarget && busyId === deleteTarget._id)}
        title={`Delete ${deleteTarget?.name || 'this user'}?`}
        confirmLabel="Delete user"
        onConfirm={handleDeleteUser}
        onCancel={() => setDeleteTarget(null)}
      >
        <p>
          This permanently deletes <strong className="text-slate-100">{deleteTarget?.name}</strong> ({deleteTarget?.email}
          {deleteTarget?.phone ? `, ${deleteTarget.phone}` : ''}) along with all their Kundli charts, predictions,
          Life Audit answers, and AI chat history.
        </p>
      </ConfirmDialog>
    </div>
  );
}
