import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  CheckCircle2,
  ClipboardList,
  Edit3,
  GitBranch,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import {
  DECISIONS,
  ENVIRONMENTS,
  RELEASE_TYPES,
  deleteRelease,
  fetchDashboardStats,
  fetchReleases,
  getApiErrorMessage,
  updateRelease,
} from '../api/releaseApi';
import StatCard from '../components/StatCard';
import {
  ApprovalBadge,
  DecisionBadge,
  EnvironmentBadge,
  RiskBadge,
  ScanStatusBadge,
} from '../components/StatusBadge';
import EditReleaseModal from '../components/EditReleaseModal';
import ConfirmDialog from '../components/ConfirmDialog';

const INITIAL_FILTERS = {
  search: '',
  environment: 'All',
  releaseType: 'All',
  decision: 'All',
  approved: 'All',
};

export default function Dashboard() {
  const [stats, setStats] = useState({
    totalReleases: 0,
    approvedReleases: 0,
    blockedReleases: 0,
    averageReadinessScore: 0,
  });
  const [releases, setReleases] = useState([]);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editingRelease, setEditingRelease] = useState(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');

  const [deletingRelease, setDeletingRelease] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      setError('');
      const [statsData, releaseList] = await Promise.all([
        fetchDashboardStats(),
        fetchReleases(filters),
      ]);
      setStats(statsData);
      setReleases(releaseList);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load dashboard data.'));
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadDashboard();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadDashboard]);

  const hasActiveFilters =
    filters.search.trim() !== '' ||
    filters.environment !== 'All' ||
    filters.releaseType !== 'All' ||
    filters.decision !== 'All' ||
    filters.approved !== 'All';

  const handleSaveEdit = async (id, payload) => {
    try {
      setEditSaving(true);
      setEditError('');
      await updateRelease(id, payload);
      setEditingRelease(null);
      await loadDashboard();
    } catch (err) {
      setEditError(getApiErrorMessage(err, 'Failed to update release.'));
    } finally {
      setEditSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingRelease) return;
    try {
      setDeleteLoading(true);
      await deleteRelease(deletingRelease._id);
      setDeletingRelease(null);
      await loadDashboard();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to delete release.'));
      setDeletingRelease(null);
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Deployment Readiness Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Combine automated GitHub repository inspection with manual verification before approving releases.
          </p>
        </div>

        <Link
          to="/releases/new"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          <span>New Release Scan</span>
        </Link>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* KPI Metrics */}
      <section aria-label="Release summary metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Releases"
          value={stats.totalReleases}
          subtitle="Tracked across all environments"
          icon={ClipboardList}
          tone="neutral"
        />
        <StatCard
          label="Approved Releases"
          value={stats.approvedReleases}
          subtitle="Read-only & cleared for deploy"
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          label="Blocked Releases"
          value={stats.blockedReleases}
          subtitle="NO-GO due to blockers or scan"
          icon={ShieldAlert}
          tone="danger"
        />
        <StatCard
          label="Avg Readiness Score"
          value={`${stats.averageReadinessScore}%`}
          subtitle="GO requires >= 80% + 0 blockers"
          icon={Activity}
          tone="info"
        />
      </section>

      {/* Search & Filter Bar */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-6 md:items-center">
          <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 focus-within:border-slate-900 md:col-span-2">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              placeholder="Search project, GitHub repo, or version..."
              aria-label="Search releases"
              className="w-full bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by environment"
            value={filters.environment}
            onChange={(e) => setFilters({ ...filters, environment: e.target.value })}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-slate-900 focus:outline-none"
          >
            <option value="All">All Environments</option>
            {ENVIRONMENTS.map((env) => (
              <option key={env} value={env}>
                {env}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by release type"
            value={filters.releaseType}
            onChange={(e) => setFilters({ ...filters, releaseType: e.target.value })}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-slate-900 focus:outline-none"
          >
            <option value="All">All Release Types</option>
            {RELEASE_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by decision"
            value={filters.decision}
            onChange={(e) => setFilters({ ...filters, decision: e.target.value })}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-slate-900 focus:outline-none"
          >
            <option value="All">All Decisions</option>
            {DECISIONS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by approval status"
            value={filters.approved}
            onChange={(e) => setFilters({ ...filters, approved: e.target.value })}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-slate-900 focus:outline-none"
          >
            <option value="All">All Approval States</option>
            <option value="true">Approved Only</option>
            <option value="false">Unapproved Only</option>
          </select>
        </div>

        {hasActiveFilters && (
          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span>Showing {releases.length} matching release(s)</span>
            <button
              type="button"
              onClick={() => setFilters(INITIAL_FILTERS)}
              className="font-medium text-slate-700 underline hover:text-slate-900"
            >
              Clear filters
            </button>
          </div>
        )}
      </section>

      {/* Releases Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Recent Releases</h2>
            <p className="text-xs text-slate-500">
              Select a release to inspect GitHub scan checks, update manual verification, or approve.
            </p>
          </div>
          <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
            {releases.length} {releases.length === 1 ? 'release' : 'releases'}
          </span>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading releases...</div>
        ) : releases.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-900">
              {hasActiveFilters ? 'No releases match your filters.' : 'No releases scanned yet.'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {hasActiveFilters
                ? 'Try clearing or adjusting your search criteria.'
                : 'Submit a public GitHub repository to run automated checks and generate your readiness checklist.'}
            </p>
            {!hasActiveFilters && (
              <Link
                to="/releases/new"
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                <Plus className="h-4 w-4" />
                <span>Scan Repository</span>
              </Link>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Project &amp; Repository</th>
                  <th className="px-4 py-3.5">Type &amp; Env</th>
                  <th className="px-4 py-3.5">Readiness</th>
                  <th className="px-4 py-3.5">Decision &amp; Risk</th>
                  <th className="px-4 py-3.5">Approval</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {releases.map((release) => {
                  const score = release.readinessScore ?? 0;
                  const barColor =
                    release.decision === 'GO'
                      ? 'bg-emerald-500'
                      : release.decision === 'REVIEW'
                      ? 'bg-amber-500'
                      : 'bg-rose-500';

                  const totalChecks =
                    (release.automatedChecks?.length || 0) +
                    (release.manualChecks?.length || 0);
                  const passedChecks =
                    (release.automatedChecks?.filter((c) => c.status === 'Passed').length || 0) +
                    (release.manualChecks?.filter((c) => c.status === 'Passed').length || 0);

                  return (
                    <tr key={release._id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <Link
                            to={`/releases/${release._id}`}
                            className="font-semibold text-slate-900 hover:underline"
                          >
                            {release.projectName}
                          </Link>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
                            {release.version}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono">
                            {release.repoOwner}/{release.repoName}
                          </span>
                          {release.commitSha && (
                            <span className="inline-flex items-center gap-1 rounded bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-600 border border-slate-200">
                              <GitBranch className="h-3 w-3" />
                              {release.commitSha.slice(0, 7)}
                            </span>
                          )}
                          <ScanStatusBadge scanStatus={release.scanStatus} />
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <div className="flex flex-col items-start gap-1.5">
                          <span className="text-xs font-medium text-slate-700">
                            {release.releaseType}
                          </span>
                          <EnvironmentBadge environment={release.environment} />
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <div className="w-36">
                          <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                            <span>{score}%</span>
                            <span className="text-slate-400">
                              {passedChecks}/{totalChecks} passed
                            </span>
                          </div>
                          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{ width: `${Math.min(100, Math.max(0, score))}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <div className="flex flex-col items-start gap-1.5">
                          <DecisionBadge decision={release.decision} />
                          <RiskBadge riskLevel={release.riskLevel} />
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <ApprovalBadge approved={release.approved} />
                      </td>

                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <Link
                            to={`/releases/${release._id}`}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Assess
                          </Link>

                          {!release.approved ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditError('');
                                  setEditingRelease(release);
                                }}
                                title="Edit unapproved release"
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingRelease(release)}
                                title="Delete unapproved release"
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Delete</span>
                              </button>
                            </>
                          ) : (
                            <span
                              title="Approved releases are read-only"
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs text-slate-400"
                            >
                              <Lock className="h-3.5 w-3.5" />
                              <span>Read-only</span>
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <EditReleaseModal
        release={editingRelease}
        saving={editSaving}
        error={editError}
        onClose={() => setEditingRelease(null)}
        onSave={handleSaveEdit}
      />

      <ConfirmDialog
        open={Boolean(deletingRelease)}
        title="Delete Release"
        message={
          deletingRelease
            ? `Are you sure you want to delete "${deletingRelease.projectName}" (${deletingRelease.version})? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Release"
        confirmTone="danger"
        loading={deleteLoading}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingRelease(null)}
      />
    </div>
  );
}
