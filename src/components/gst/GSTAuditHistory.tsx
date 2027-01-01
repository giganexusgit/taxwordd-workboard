import React from 'react';
import { GSTAuditLogRecord } from '../../types/gst';
import { Activity } from 'lucide-react';

interface GSTAuditHistoryProps {
  logs: GSTAuditLogRecord[];
}

export const GSTAuditHistory: React.FC<GSTAuditHistoryProps> = ({ logs }) => {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Activity className="w-4 h-4 text-blue-600" />
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
          Activity &amp; Audit Logs ({logs.length})
        </h4>
      </div>

      {logs.length === 0 ? (
        <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
          No audit events recorded yet.
        </div>
      ) : (
        <div className="space-y-2">
          {logs.map((log) => (
            <div
              key={log.id}
              className="p-3 rounded-xl border border-slate-200/80 bg-white text-xs flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px] font-bold">
                    {log.action}
                  </span>
                  <span className="font-semibold text-slate-800">{log.performedByName}</span>
                  {log.performedByRole && (
                    <span className="text-[10px] text-slate-400">({log.performedByRole})</span>
                  )}
                </div>
                <p className="text-slate-600 mt-1">{log.details}</p>
              </div>
              <span className="text-[10px] text-slate-400 shrink-0 whitespace-nowrap">
                {new Date(log.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
