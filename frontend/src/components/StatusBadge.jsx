import { Lock } from 'lucide-react';

export function DecisionBadge({ decision }) {
  const styles = {
    GO: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    REVIEW: 'border-amber-200 bg-amber-50 text-amber-800',
    'NO-GO': 'border-rose-200 bg-rose-50 text-rose-800',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        styles[decision] || 'border-slate-200 bg-slate-100 text-slate-700'
      }`}
    >
      {decision}
    </span>
  );
}

export function RiskBadge({ riskLevel }) {
  const styles = {
    Low: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    Medium: 'border-amber-200 bg-amber-50 text-amber-700',
    High: 'border-rose-200 bg-rose-50 text-rose-700',
  };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${
        styles[riskLevel] || 'border-slate-200 bg-slate-50 text-slate-700'
      }`}
    >
      {riskLevel} Risk
    </span>
  );
}

export function ApprovalBadge({ approved }) {
  if (approved) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
        <Lock className="h-3 w-3" />
        <span>Approved</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
      Unapproved
    </span>
  );
}

export function CheckStatusBadge({ status }) {
  const styles = {
    Passed: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    Failed: 'border-rose-200 bg-rose-50 text-rose-800',
    Pending: 'border-amber-200 bg-amber-50 text-amber-800',
    Unavailable: 'border-slate-300 bg-slate-100 text-slate-700',
  };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${
        styles[status] || styles.Pending
      }`}
    >
      {status}
    </span>
  );
}

export function ScanStatusBadge({ scanStatus }) {
  const styles = {
    Success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    Failed: 'border-rose-200 bg-rose-50 text-rose-800',
    Unavailable: 'border-amber-200 bg-amber-50 text-amber-800',
  };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${
        styles[scanStatus] || styles.Unavailable
      }`}
    >
      Scan: {scanStatus}
    </span>
  );
}

export function EnvironmentBadge({ environment }) {
  const styles = {
    Production: 'border-purple-200 bg-purple-50 text-purple-800',
    Staging: 'border-sky-200 bg-sky-50 text-sky-800',
    Development: 'border-slate-200 bg-slate-100 text-slate-700',
  };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${
        styles[environment] || styles.Development
      }`}
    >
      {environment}
    </span>
  );
}
