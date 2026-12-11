import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { ENVIRONMENTS, RELEASE_TYPES } from '../api/releaseApi';

export default function EditReleaseModal({ release, onClose, onSave, saving, error }) {
  const [form, setForm] = useState({
    projectName: '',
    repoUrl: '',
    version: '',
    description: '',
    releaseType: 'Feature Release',
    environment: 'Staging',
  });

  useEffect(() => {
    if (release) {
      setForm({
        projectName: release.projectName || '',
        repoUrl: release.repoUrl || '',
        version: release.version || '',
        description: release.description || '',
        releaseType: release.releaseType || 'Feature Release',
        environment: release.environment || 'Staging',
      });
    }
  }, [release]);

  if (!release) return null;

  const checklistWillReset =
    form.releaseType !== release.releaseType || form.environment !== release.environment;
  const repoWillRescan = form.repoUrl.trim() !== release.repoUrl;

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(release._id, form);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-release-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <h3 id="edit-release-title" className="text-lg font-semibold text-slate-900">
            Edit Release
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Project Name</label>
              <input
                type="text"
                required
                maxLength={100}
                value={form.projectName}
                onChange={(e) => setForm({ ...form, projectName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">Release Version</label>
              <input
                type="text"
                required
                maxLength={40}
                value={form.version}
                onChange={(e) => setForm({ ...form, version: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Public GitHub Repository URL
            </label>
            <input
              type="url"
              required
              value={form.repoUrl}
              onChange={(e) => setForm({ ...form, repoUrl: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Release Type</label>
              <select
                value={form.releaseType}
                onChange={(e) => setForm({ ...form, releaseType: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              >
                {RELEASE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">Environment</label>
              <select
                value={form.environment}
                onChange={(e) => setForm({ ...form, environment: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              >
                {ENVIRONMENTS.map((env) => (
                  <option key={env} value={env}>
                    {env}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {(checklistWillReset || repoWillRescan) && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              {repoWillRescan && (
                <p>Changing the GitHub repository URL will trigger a fresh automated scan.</p>
              )}
              {checklistWillReset && (
                <p>
                  Changing Release Type or Environment will regenerate the manual checklist and
                  reset manual statuses to Pending.
                </p>
              )}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Release Description
            </label>
            <textarea
              rows={3}
              maxLength={1000}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
