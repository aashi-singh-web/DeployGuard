import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertOctagon,
  ArrowLeft,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  GitCommit,
  Lightbulb,
  Lock,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  approveRelease,
  fetchReleaseById,
  getApiErrorMessage,
  rescanRepository,
  updateManualCheck,
} from '../api/releaseApi';
import {
  ApprovalBadge,
  CheckStatusBadge,
  DecisionBadge,
  EnvironmentBadge,
  RiskBadge,
  ScanStatusBadge,
} from '../components/StatusBadge';
import ConfirmDialog from '../components/ConfirmDialog';

const MANUAL_STATUS_OPTIONS = ['Passed', 'Failed', 'Pending'];

export default function ReleaseAssessment() {
  const { id } = useParams();

  const [release, setRelease] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [rescanning, setRescanning] = useState(false);
  const [updatingItemId, setUpdatingItemId] = useState(null);
  const [noteDrafts, setNoteDrafts] = useState({});

  const [confirmApproveOpen, setConfirmApproveOpen] = useState(false);
  const [approving, setApproving] = useState(false);

  const syncNoteDrafts = (releaseData) => {
    const drafts = {};
    for (const check of releaseData?.manualChecks || []) {
      drafts[check._id] = check.notes || '';
    }
    setNoteDrafts(drafts);
  };

  const loadRelease = useCallback(async () => {
    try {
      setError('');
      const data = await fetchReleaseById(id);
      setRelease(data);
      syncNoteDrafts(data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load release assessment.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadRelease();
  }, [loadRelease]);

  const handleRescan = async () => {
    if (!release || release.approved) return;
    try {
      setRescanning(true);
      setError('');
      setNotice('');
      const response = await rescanRepository(release._id);
      setRelease(response.data);
      syncNoteDrafts(response.data);
      if (response.manualChecksReset) {
        setNotice(response.message);
      } else if (response.message) {
        setNotice(response.message);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to rescan repository.'));
    } finally {
      setRescanning(false);
    }
  };

  const handleManualStatusChange = async (itemId, nextStatus) => {
    if (!release || release.approved) return;
    try {
      setUpdatingItemId(itemId);
      setError('');
      const updated = await updateManualCheck(release._id, itemId, {
        status: nextStatus,
        notes: noteDrafts[itemId] ?? '',
      });
      setRelease(updated);
      syncNoteDrafts(updated);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to update manual check status.'));
    } finally {
      setUpdatingItemId(null);
    }
  };

  const handleSaveNotes = async (itemId) => {
    if (!release || release.approved) return;
    try {
      setUpdatingItemId(itemId);
      setError('');
      const updated = await updateManualCheck(release._id, itemId, {
        notes: noteDrafts[itemId] ?? '',
      });
      setRelease(updated);
      syncNoteDrafts(updated);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to save verification notes.'));
    } finally {
      setUpdatingItemId(null);
    }
  };

  const handleApproveRelease = async () => {
    if (!release) return;
    try {
      setApproving(true);
      setError('');
      const approved = await approveRelease(release._id);
      setRelease(approved);
      setConfirmApproveOpen(false);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to approve release.'));
      setConfirmApproveOpen(false);
    } finally {
      setApproving(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
        Loading release readiness assessment...
      </div>
    );
  }

  if (!release) {
    return (
      <div className="space-y-4">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Dashboard</span>
        </Link>
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
          {error || 'Release not found.'}
        </div>
      </div>
    );
  }

  const assessment = release.assessment || {};
  const criticalBlockers = assessment.criticalBlockers || [];
  const recommendations = assessment.recommendations || [];
  const canApprove = Boolean(assessment.canApprove);

  const scoreBarColor =
    release.decision === 'GO'
      ? 'bg-emerald-500'
      : release.decision === 'REVIEW'
      ? 'bg-amber-500'
      : 'bg-rose-500';

  return (
    <div className="space-y-6">
      {/* Navigation + Release Header */}
      <div>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Dashboard</span>
        </Link>

        <div className="mt-3 flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                {release.projectName}
              </h1>
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-800">
                {release.version}
              </span>
              <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700">
                {release.releaseType}
              </span>
              <EnvironmentBadge environment={release.environment} />
              <ApprovalBadge approved={release.approved} />
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <a
                href={release.repoUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-mono text-slate-700 underline hover:text-slate-900"
              >
                <span>
                  {release.repoOwner}/{release.repoName}
                </span>
                <ExternalLink className="h-3 w-3" />
              </a>
              <ScanStatusBadge scanStatus={release.scanStatus} />
              {release.defaultBranch && (
                <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-slate-700">
                  branch: {release.defaultBranch}
                </span>
              )}
              {release.commitSha && (
                <span
                  title={release.commitSha}
                  className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 font-mono text-slate-700"
                >
                  <GitCommit className="h-3.5 w-3.5" />
                  <span>{release.commitSha.slice(0, 7)}</span>
                </span>
              )}
              {release.scannedAt && (
                <span className="text-slate-500">
                  Scanned: {new Date(release.scannedAt).toLocaleString()}
                </span>
              )}
            </div>

            {release.description && (
              <p className="max-w-3xl text-sm leading-relaxed text-slate-600">
                {release.description}
              </p>
            )}

            {release.approved && release.approvedAt && (
              <p className="text-xs font-medium text-emerald-700">
                Approved for deployment on {new Date(release.approvedAt).toLocaleString()} (Read-only internal decision; does not trigger automated deployment).
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-col items-start gap-2.5 lg:items-end">
            {release.approved ? (
              <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
                <Lock className="h-4 w-4" />
                <span>Approved &amp; Read-Only</span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={rescanning}
                  onClick={handleRescan}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>{rescanning ? 'Rescanning...' : 'Rescan Repository'}</span>
                </button>

                <button
                  type="button"
                  disabled={!canApprove}
                  onClick={() => setConfirmApproveOpen(true)}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>Approve Release</span>
                </button>
              </div>
            )}

            {!release.approved && !canApprove && assessment.approvalBlockReason && (
              <p className="max-w-sm text-xs text-slate-500 lg:text-right">
                {assessment.approvalBlockReason}
              </p>
            )}
          </div>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {notice}
        </div>
      )}

      {release.scanError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <strong>Repository Scan Issue:</strong> {release.scanError}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Assessment Summary Row */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Readiness Score
            </span>
            <span className="font-mono text-xs text-slate-500">
              {assessment.passedWeight || 0} / {assessment.totalWeight || 0} pts
            </span>
          </div>
          <p className="mt-2 text-3xl font-semibold text-slate-900">
            {release.readinessScore}%
          </p>
          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${scoreBarColor}`}
              style={{ width: `${Math.min(100, Math.max(0, release.readinessScore))}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-500">Minimum 80% required for GO decision</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Deployment Decision &amp; Risk
          </span>
          <div className="mt-3 flex items-center gap-2.5">
            <DecisionBadge decision={release.decision} />
            <RiskBadge riskLevel={release.riskLevel} />
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-500">
            {release.decision === 'GO'
              ? 'Successful scan, zero critical blockers, and >= 80% readiness.'
              : release.decision === 'REVIEW'
              ? 'All critical checks passed, but readiness score is below 80%.'
              : 'Blocked due to critical blockers or missing successful repository scan.'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Critical Blockers
          </span>
          <p className="mt-2 text-3xl font-semibold text-slate-900">
            {criticalBlockers.length}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            {criticalBlockers.length === 0
              ? 'Zero critical blockers remaining.'
              : `${criticalBlockers.length} critical check(s) Failed, Pending, or Unavailable.`}
          </p>
        </div>
      </section>

      {/* Critical Blockers Panel */}
      {criticalBlockers.length > 0 && (
        <section className="rounded-xl border border-rose-200 bg-rose-50/70 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-rose-900">
            <AlertOctagon className="h-4 w-4 text-rose-600" />
            <span>Critical Blockers ({criticalBlockers.length})</span>
          </h2>
          <ul className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {criticalBlockers.map((blocker) => (
              <li
                key={blocker.id || blocker.key}
                className="rounded-lg border border-rose-200 bg-white px-3.5 py-2.5 text-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                      {blocker.source}
                    </span>
                    <span className="font-medium text-slate-900">{blocker.name}</span>
                  </div>
                  <CheckStatusBadge status={blocker.status} />
                </div>
                <p className="mt-1 text-xs text-slate-600">{blocker.recommendation}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Automated GitHub Checks (Read-Only) */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-1 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Bot className="h-4 w-4 text-slate-700" />
              <span>Automated Repository Inspection</span>
            </h2>
            <p className="text-xs text-slate-500">
              Verified via GitHub REST API against default branch. Results are read-only; push fixes and click Rescan Repository to update.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600">
            <Lock className="h-3 w-3" />
            Read-only
          </span>
        </div>

        <ul className="divide-y divide-slate-200">
          {(release.automatedChecks || []).map((check) => (
            <li key={check._id || check.key} className="p-5">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">{check.name}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                        check.critical
                          ? 'border border-rose-200 bg-rose-50 text-rose-700'
                          : 'border border-slate-200 bg-slate-50 text-slate-600'
                      }`}
                    >
                      {check.critical ? 'Critical' : 'Optional'}
                    </span>
                    <span className="font-mono text-xs text-slate-400">w:{check.weight}</span>
                  </div>
                  <p className="text-xs text-slate-600">{check.reason}</p>
                  {check.status !== 'Passed' && (
                    <p className="text-xs text-amber-800">
                      <strong>Recommendation:</strong> {check.recommendation}
                    </p>
                  )}
                </div>

                <div className="shrink-0">
                  <CheckStatusBadge status={check.status} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Manual Checks + Actionable Recommendations */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-7">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <ClipboardCheck className="h-4 w-4 text-slate-700" />
              <span>Manual Developer Verification</span>
            </h2>
            <p className="text-xs text-slate-500">
              {release.approved
                ? 'Manual verification records are locked because this release is approved.'
                : 'Perform each check independently, select Passed/Failed/Pending, and record optional verification notes.'}
            </p>
          </div>

          <ul className="divide-y divide-slate-200">
            {(release.manualChecks || []).map((item) => {
              const isUpdating = updatingItemId === item._id;
              const draftNote = noteDrafts[item._id] ?? '';
              const noteChanged = draftNote.trim() !== (item.notes || '').trim();

              return (
                <li key={item._id} className="space-y-3 p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">{item.name}</span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                            item.critical
                              ? 'border border-rose-200 bg-rose-50 text-rose-700'
                              : 'border border-slate-200 bg-slate-50 text-slate-600'
                          }`}
                        >
                          {item.critical ? 'Critical' : 'Optional'}
                        </span>
                        <CheckStatusBadge status={item.status} />
                        <span className="font-mono text-xs text-slate-400">w:{item.weight}</span>
                      </div>
                      <p className="text-xs text-slate-600">
                        <strong>Purpose:</strong> {item.purpose}
                      </p>
                      <p className="text-xs text-slate-600">
                        <strong>How to verify:</strong> {item.instructions}
                      </p>
                    </div>

                    <div
                      className="inline-flex shrink-0 rounded-lg border border-slate-200 bg-slate-50 p-0.5"
                      role="group"
                      aria-label={`Set verification status for ${item.name}`}
                    >
                      {MANUAL_STATUS_OPTIONS.map((statusOption) => {
                        const active = item.status === statusOption;
                        let activeClass = 'bg-white text-slate-900 shadow-sm';
                        if (active && statusOption === 'Passed') {
                          activeClass = 'bg-emerald-600 text-white shadow-sm';
                        } else if (active && statusOption === 'Failed') {
                          activeClass = 'bg-rose-600 text-white shadow-sm';
                        } else if (active && statusOption === 'Pending') {
                          activeClass = 'bg-amber-500 text-white shadow-sm';
                        }

                        return (
                          <button
                            key={statusOption}
                            type="button"
                            disabled={release.approved || isUpdating}
                            onClick={() => handleManualStatusChange(item._id, statusOption)}
                            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-60 ${
                              active
                                ? activeClass
                                : 'text-slate-600 hover:bg-white hover:text-slate-900'
                            }`}
                          >
                            {statusOption === 'Passed' && <CheckCircle2 className="h-3.5 w-3.5" />}
                            {statusOption === 'Failed' && <XCircle className="h-3.5 w-3.5" />}
                            {statusOption === 'Pending' && <Clock className="h-3.5 w-3.5" />}
                            <span>{statusOption}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Verification Notes */}
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      maxLength={500}
                      disabled={release.approved || isUpdating}
                      value={draftNote}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({ ...prev, [item._id]: e.target.value }))
                      }
                      placeholder='Optional verification note (e.g. "All 24 test cases passed.")'
                      aria-label={`Verification notes for ${item.name}`}
                      className="w-full rounded-lg border border-slate-300 bg-slate-50/50 px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none disabled:opacity-60"
                    />
                    {!release.approved && (
                      <button
                        type="button"
                        disabled={!noteChanged || isUpdating}
                        onClick={() => handleSaveNotes(item._id)}
                        className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Save Note
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Actionable Recommendations */}
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-5">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Lightbulb className="h-4 w-4 text-amber-500" />
              <span>Actionable Recommendations</span>
            </h2>
            <p className="text-xs text-slate-500">
              Prioritized remediation steps across automated and manual checks.
            </p>
          </div>

          <div className="p-5">
            {recommendations.length === 0 ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                All automated and manual checks have passed. Release is eligible for approval.
              </div>
            ) : (
              <ul className="space-y-3">
                {recommendations.map((rec) => (
                  <li
                    key={rec.id || rec.key}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-600 border border-slate-200">
                          {rec.source}
                        </span>
                        <span className="text-sm font-medium text-slate-900">{rec.name}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {rec.critical && (
                          <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700">
                            Critical
                          </span>
                        )}
                        <CheckStatusBadge status={rec.status} />
                      </div>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {rec.recommendation}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={confirmApproveOpen}
        title="Approve & Lock Release"
        message={`Approving "${release.projectName}" (${release.version}) confirms deployment readiness (${release.readinessScore}%). This records an internal readiness decision (it does not trigger deployment) and makes the release permanently read-only.`}
        confirmLabel="Approve Release"
        confirmTone="success"
        loading={approving}
        onConfirm={handleApproveRelease}
        onCancel={() => setConfirmApproveOpen(false)}
      />
    </div>
  );
}
