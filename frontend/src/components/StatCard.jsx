export default function StatCard({ label, value, subtitle, icon: Icon, tone = 'indigo' }) {
  const iconTone = {
    indigo: 'bg-indigo-500/15 text-indigo-300',
    emerald: 'bg-emerald-500/15 text-emerald-300',
    rose: 'bg-rose-500/15 text-rose-300',
    amber: 'bg-amber-500/15 text-amber-300',
  };

  return (
    <article className="rounded-xl border border-white/10 bg-navy-800 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{label}</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-white">{value}</p>
          {subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}
        </div>
        {Icon && (
          <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${iconTone[tone]}`}>
            <Icon className="h-5 w-5" />
          </span>
        )}
      </div>
    </article>
  );
}
