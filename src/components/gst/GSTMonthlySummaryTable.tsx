import React from 'react';
import { GSTMonthlySummaryRecord, GSTReturnStatus } from '../../types/gst';
import { Eye, Pencil, Trash2, CalendarDays } from 'lucide-react';

interface GSTMonthlySummaryTableProps {
  records: GSTMonthlySummaryRecord[];
  onSelectRecord: (record: GSTMonthlySummaryRecord) => void;
  onEditRecord: (record: GSTMonthlySummaryRecord) => void;
  onDeleteRecord: (record: GSTMonthlySummaryRecord) => void;
  onAddNew: () => void;
}

function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount || 0);
}

export const ReturnStatusPill: React.FC<{ status: GSTReturnStatus }> = ({ status }) => {
  const styles: Record<GSTReturnStatus, string> = {
    FILED: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    IN_PROGRESS: 'bg-blue-50 text-blue-700 border-blue-200/80',
    PENDING: 'bg-amber-50 text-amber-700 border-amber-200/80',
    AMENDED: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
    NOT_APPLICABLE: 'bg-slate-100 text-slate-500 border-slate-200/80',
  };

  const labels: Record<GSTReturnStatus, string> = {
    FILED: 'Filed',
    IN_PROGRESS: 'In Progress',
    PENDING: 'Pending',
    AMENDED: 'Amended',
    NOT_APPLICABLE: 'N/A',
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
};

export const GSTMonthlySummaryTable: React.FC<GSTMonthlySummaryTableProps> = ({
  records,
  onSelectRecord,
  onEditRecord,
  onDeleteRecord,
  onAddNew,
}) => {
  if (records.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-12 text-center">
        <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center mx-auto mb-3">
          <CalendarDays className="w-6 h-6 text-blue-600" />
        </div>
        <h3 className="text-sm font-bold text-slate-900">No GST Monthly Summaries Found</h3>
        <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
          Add a client-wise monthly GST summary to track GSTR-1, GSTR-2B, GSTR-2A, GSTR-3B, taxes, late fees, and TDS/F7 compliance.
        </p>
        <button
          type="button"
          onClick={onAddNew}
          className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
        >
          Add Monthly Summary
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-3 px-4">Client &amp; GSTIN</th>
              <th className="py-3 px-3">GSTR-1</th>
              <th className="py-3 px-3">GSTR-2B</th>
              <th className="py-3 px-3">GSTR-2A</th>
              <th className="py-3 px-3">GSTR-3B</th>
              <th className="py-3 px-3 text-right">Taxable (3B)</th>
              <th className="py-3 px-3 text-right">CGST / SGST / IGST</th>
              <th className="py-3 px-3 text-right">Late Fees</th>
              <th className="py-3 px-3">TDS / F7</th>
              <th className="py-3 px-3">Updated By</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {records.map((rec) => (
              <tr
                key={rec.id}
                onClick={() => onSelectRecord(rec)}
                className="hover:bg-blue-50/30 transition-colors cursor-pointer"
              >
                <td className="py-3 px-4">
                  <div className="font-semibold text-slate-900">{rec.clientName}</div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="font-mono text-[11px] text-slate-500">{rec.gstin}</span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-semibold">
                      v{rec.version}
                    </span>
                  </div>
                </td>
                <td className="py-3 px-3">
                  <ReturnStatusPill status={rec.gstr1Status} />
                </td>
                <td className="py-3 px-3">
                  <ReturnStatusPill status={rec.gstr2bStatus} />
                </td>
                <td className="py-3 px-3">
                  <ReturnStatusPill status={rec.gstr2aStatus} />
                </td>
                <td className="py-3 px-3">
                  <ReturnStatusPill status={rec.gstr3bStatus} />
                </td>
                <td className="py-3 px-3 text-right font-semibold text-slate-800 whitespace-nowrap">
                  {formatINR(rec.taxableValue)}
                </td>
                <td className="py-3 px-3 text-right whitespace-nowrap">
                  <div className="font-semibold text-slate-900">
                    {formatINR((rec.cgst || 0) + (rec.sgst || 0) + (rec.igst || 0))}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    C:{formatINR(rec.cgst)} • S:{formatINR(rec.sgst)} • I:{formatINR(rec.igst)}
                  </div>
                </td>
                <td className="py-3 px-3 text-right whitespace-nowrap">
                  <span className={rec.lateFees > 0 ? 'font-semibold text-rose-600' : 'text-slate-500'}>
                    {formatINR(rec.lateFees)}
                  </span>
                </td>
                <td className="py-3 px-3">
                  <div className="flex flex-wrap gap-1">
                    {rec.tdsApplicable && (
                      <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-semibold">
                        TDS {rec.tdsAmount > 0 ? formatINR(rec.tdsAmount) : ''}
                      </span>
                    )}
                    {rec.f7Applicable && (
                      <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-semibold">
                        F7
                      </span>
                    )}
                    {!rec.tdsApplicable && !rec.f7Applicable && (
                      <span className="text-slate-400">—</span>
                    )}
                  </div>
                </td>
                <td className="py-3 px-3">
                  <div className="font-medium text-slate-800 truncate max-w-[120px]">
                    {rec.lastUpdatedByName || rec.assignedEmployeeName}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Owner: {rec.assignedEmployeeName}
                  </div>
                </td>
                <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onSelectRecord(rec)}
                      title="View details & history"
                      className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditRecord(rec)}
                      title="Edit summary"
                      className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRecord(rec)}
                      title="Delete summary"
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
