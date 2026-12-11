import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Bot, CheckSquare, GitBranch, ScanSearch } from 'lucide-react';
import {
  ENVIRONMENTS,
  RELEASE_TYPES,
  createAndScanRelease,
  fetchChecklistPreview,
  getApiErrorMessage,
} from '../api/releaseApi';

export default function CreateRelease() {
  const navigate = useNavigate();

  const [form, setForm] = useState({
    projectName: '',
    repoUrl: '',
    version: '',
    description: '',
    releaseType: 'Feature Release',
    environment: 'Staging',
  });

  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadPreview() {
      try {
        setPreviewLoading(true);
        const data = await fetchChecklistPreview(form.releaseType, form.environment);
        if (active) setPreview(data);
      } catch {
        if (active) setPreview(null);
      } finally {
        if (active) setPreviewLoading(false);
      }
    }
    loadPreview();
    return () => {
      active = false;
    };
  }, [form.releaseType, form.environment]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      setError('');
      const created = await createAndScanRelease(form);
      navigate(`/releases/${created._id}`);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to scan repository and create release.'));
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Dashboard</span>
        </Link>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
          Scan Repository &amp; Create Release
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Submit a public GitHub repository. DeployGuard will inspect the default branch via the GitHub REST API and generate your manual verification checklist.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7"
        >
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="projectName" className="block text-sm font-medium text-slate-700">
                Project Name <span className="text-rose-600">*</span>
              </label>
              <input
                id="projectName"
                type="text"
                required
                maxLength={100}
                placeholder="e.g. Payments Gateway"
                value={form.projectName}
                onChange={(e) => setForm({ ...form, projectName: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="version" className="block text-sm font-medium text-slate-700">
                Release Version <span className="text-rose-600">*</span>
              </label>
              <input
                id="version"
                type="text"
                required
                maxLength={40}
                placeholder="e.g. v2.1.0"
                value={form.version}
                onChange={(e) => setForm({ ...form, version: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="repoUrl" className="block text-sm font-medium text-slate-700">
              Public GitHub Repository URL <span className="text-rose-600">*</span>
            </label>
            <div className="mt-1.5 flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 focus-within:border-slate-900">
              <GitBranch className="h-4 w-4 shrink-0 text-slate-400" />
              <input
                id="repoUrl"
                type="url"
                required
                placeholder="https://github.com/owner/repository"
                value={form.repoUrl}
                onChange={(e) => setForm({ ...form, repoUrl: e.target.value })}
                className="w-full bg-white font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Must be a public GitHub repository URL (e.g., https://github.com/expressjs/express).
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="releaseType" className="block text-sm font-medium text-slate-700">
                Release Type <span className="text-rose-600">*</span>
              </label>
              <select
                id="releaseType"
                value={form.releaseType}
                onChange={(e) => setForm({ ...form, releaseType: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                {RELEASE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="environment" className="block text-sm font-medium text-slate-700">
                Target Environment <span className="text-rose-600">*</span>
              </label>
              <select
                id="environment"
                value={form.environment}
                onChange={(e) => setForm({ ...form, environment: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                {ENVIRONMENTS.map((env) => (
                  <option key={env} value={env}>
                    {env}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="description" className="block text-sm font-medium text-slate-700">
              Release Description
            </label>
            <textarea
              id="description"
              rows={4}
              maxLength={1000}
              placeholder="Summarize release scope, key changes, or migration notes..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <Link
              to="/"
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <ScanSearch className="h-4 w-4" />
              <span>{submitting ? 'Scanning Repository...' : 'Scan Repository'}</span>
            </button>
          </div>
        </form>

        {/* Live Preview of Automated + Manual Checks */}
        <aside className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
          <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Readiness Assessment Plan
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                <span className="font-medium text-slate-700">{form.releaseType}</span> &bull;{' '}
                <span className="font-medium text-slate-700">{form.environment}</span>
              </p>
            </div>
            {preview && (
              <div className="text-right text-xs text-slate-500">
                <div className="font-semibold text-slate-800">{preview.totalChecks} checks</div>
                <div>{preview.totalWeight} total pts</div>
              </div>
            )}
          </div>

          {previewLoading ? (
            <p className="py-8 text-center text-sm text-slate-500">Loading readiness plan...</p>
          ) : preview ? (
            <div className="space-y-5">
              <div>
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <Bot className="h-3.5 w-3.5" />
                  <span>Automated GitHub Checks ({preview.automatedChecks.length})</span>
                </h3>
                <ul className="mt-2 space-y-1.5">
                  {preview.automatedChecks.map((item) => (
                    <li
                      key={item.key}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs"
                    >
                      <span className="font-medium text-slate-800">{item.name}</span>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                            item.critical
                              ? 'border border-rose-200 bg-rose-50 text-rose-700'
                              : 'border border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          {item.critical ? 'Critical' : 'Optional'}
                        </span>
                        <span className="font-mono text-slate-500">w:{item.weight}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <CheckSquare className="h-3.5 w-3.5" />
                  <span>Manual Developer Checks ({preview.manualChecks.length})</span>
                </h3>
                <ul className="mt-2 space-y-1.5">
                  {preview.manualChecks.map((item) => (
                    <li
                      key={item.key}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs"
                    >
                      <span className="font-medium text-slate-800">{item.name}</span>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                            item.critical
                              ? 'border border-rose-200 bg-rose-50 text-rose-700'
                              : 'border border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          {item.critical ? 'Critical' : 'Optional'}
                        </span>
                        <span className="font-mono text-slate-500">w:{item.weight}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <p className="py-6 text-sm text-slate-500">
              Automated and manual checks will be generated upon scan.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
