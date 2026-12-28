import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { csvCell, downloadCsv, formatIST } from '../lib/format';
import type { AuditLogEntry } from '../types';
import { Badge } from '../components/AdminUi';

export function AuditLogView({ entries }: { entries: AuditLogEntry[] }) {
  const [filter, setFilter] = useState('');

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) =>
      [e.actorEmail, e.action, e.target, e.reason ?? ''].some((v) => v.toLowerCase().includes(q))
    );
  }, [entries, filter]);

  const handleExport = () => {
    const header = ['Timestamp (IST)', 'Actor', 'Action', 'Target', 'Reason', 'Before', 'After']
      .map(csvCell)
      .join(',');
    const rows = filtered.map((e) =>
      [
        formatIST(e.createdAt),
        e.actorEmail,
        e.action,
        e.target,
        e.reason ?? '',
        e.before ? JSON.stringify(e.before) : '',
        e.after ? JSON.stringify(e.after) : ''
      ]
        .map(csvCell)
        .join(',')
    );
    downloadCsv(`saboot_admin_audit_${Date.now()}.csv`, [header, ...rows].join('\r\n'));
  };

  return (
    <div className="admin-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8E2D4]/12 p-4 sm:p-5">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold text-[#F2EFE8]">Immutable Audit Log</h2>
          <p className="text-xs text-[#A9A59B]">
            Append-only timeline of every admin action with before/after JSON diffs (IST).
          </p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter actor, action, target…"
            aria-label="Filter audit log"
            className="min-w-0 flex-1 rounded-xl border border-[#E8E2D4]/15 bg-[#0B0C0E] px-3 py-2 text-xs text-[#F2EFE8] placeholder:text-[#8F8B82] focus:border-[#D4B483] focus:outline-none sm:w-56 sm:flex-none"
          />
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#D4B483]/40 bg-[#D4B483]/12 px-3 py-1.5 text-xs font-semibold text-[#E3C896] hover:bg-[#D4B483]/20"
          >
            <Download className="h-3.5 w-3.5 shrink-0" /> Export CSV
          </button>
        </div>
      </div>

      <div className="divide-y divide-[#E8E2D4]/10">
        {filtered.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-[#8F8B82]">
            No audit log entries match your filter.
          </div>
        ) : (
          filtered.map((entry) => (
          <div key={entry.id} className="space-y-2 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Badge tone="champagne">{entry.action}</Badge>
                <span className="break-all text-xs font-semibold text-[#F2EFE8]">{entry.target}</span>
              </div>
              <span className="mono-tabular font-mono text-[11px] text-[#8F8B82]">
                {formatIST(entry.createdAt)}
              </span>
            </div>
            <div className="break-words text-xs text-[#A9A59B]">
              Actor: <span className="font-mono text-[#F2EFE8]">{entry.actorEmail}</span>
              {entry.reason ? ` · Reason: ${entry.reason}` : ''}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="overflow-x-auto rounded-lg border border-[#D9534A]/20 bg-[#0B0C0E] p-2.5 font-mono text-[11px]">
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#E88A82]">
                  Before
                </div>
                {entry.before ? (
                  Object.entries(entry.before).map(([k, v]) => {
                    const changed = !entry.after || JSON.stringify(entry.after[k]) !== JSON.stringify(v);
                    return (
                      <div
                        key={k}
                        className={changed ? 'rounded bg-[#D9534A]/12 px-1 text-[#E88A82]' : 'px-1 text-[#A9A59B]'}
                      >
                        {k}: {JSON.stringify(v)}
                      </div>
                    );
                  })
                ) : (
                  <span className="text-[#8F8B82]">null</span>
                )}
              </div>
              <div className="overflow-x-auto rounded-lg border border-[#D4B483]/25 bg-[#0B0C0E] p-2.5 font-mono text-[11px]">
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#6CC29A]">
                  After
                </div>
                {entry.after ? (
                  Object.entries(entry.after).map(([k, v]) => {
                    const changed = !entry.before || JSON.stringify(entry.before[k]) !== JSON.stringify(v);
                    return (
                      <div
                        key={k}
                        className={changed ? 'rounded bg-[#4FA37A]/12 px-1 text-[#6CC29A]' : 'px-1 text-[#E3C896]'}
                      >
                        {k}: {JSON.stringify(v)}
                      </div>
                    );
                  })
                ) : (
                  <span className="text-[#8F8B82]">null</span>
                )}
              </div>
            </div>
          </div>
          ))
        )}
      </div>
    </div>
  );
}
