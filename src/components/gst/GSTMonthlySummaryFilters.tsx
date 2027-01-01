import React from 'react';
import { GSTMonthlySummaryFilter, GSTReturnStatus } from '../../types/gst';
import { User } from '../../types';
import { Search, RotateCcw } from 'lucide-react';

interface GSTMonthlySummaryFiltersProps {
  filters: GSTMonthlySummaryFilter;
  onChange: (next: GSTMonthlySummaryFilter) => void;
  onReset: () => void;
  users: User[];
}

const STATUS_OPTIONS: Array<{ value: GSTReturnStatus | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'FILED', label: 'Filed' },
  { value: 'AMENDED', label: 'Amended' },
  { value: 'NOT_APPLICABLE', label: 'N/A' },
];

export const GSTMonthlySummaryFilters: React.FC<GSTMonthlySummaryFiltersProps> = ({
  filters,
  onChange,
  onReset,
  users,
}) => {
  const activeUsers = users.filter((u) => u.active);

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-3.5 sm:p-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5 items-center">
        {/* Search Client / GSTIN */}
        <div className="relative sm:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => onChange({ ...filters, search: e.target.value })}
            placeholder="Search client name, trade name, or GSTIN..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800"
          />
        </div>

        {/* GSTR-1 */}
        <select
          aria-label="Filter by GSTR-1 status"
          value={filters.gstr1Status}
          onChange={(e) =>
            onChange({ ...filters, gstr1Status: e.target.value as GSTReturnStatus | 'ALL' })
          }
          className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={`g1-${opt.value}`} value={opt.value}>
              GSTR-1: {opt.label}
            </option>
          ))}
        </select>

        {/* GSTR-2B */}
        <select
          aria-label="Filter by GSTR-2B status"
          value={filters.gstr2bStatus}
          onChange={(e) =>
            onChange({ ...filters, gstr2bStatus: e.target.value as GSTReturnStatus | 'ALL' })
          }
          className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={`g2b-${opt.value}`} value={opt.value}>
              GSTR-2B: {opt.label}
            </option>
          ))}
        </select>

        {/* GSTR-3B */}
        <select
          aria-label="Filter by GSTR-3B status"
          value={filters.gstr3bStatus}
          onChange={(e) =>
            onChange({ ...filters, gstr3bStatus: e.target.value as GSTReturnStatus | 'ALL' })
          }
          className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={`g3b-${opt.value}`} value={opt.value}>
              GSTR-3B: {opt.label}
            </option>
          ))}
        </select>

        {/* Employee */}
        <select
          aria-label="Filter by employee"
          value={filters.employeeId}
          onChange={(e) => onChange({ ...filters, employeeId: e.target.value })}
          className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
        >
          <option value="ALL">All Employees</option>
          {activeUsers.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>

        {/* TDS/F7 & Reset */}
        <div className="flex items-center gap-2">
          <select
            aria-label="Filter by TDS or F7"
            value={filters.tdsOrF7}
            onChange={(e) =>
              onChange({ ...filters, tdsOrF7: e.target.value as GSTMonthlySummaryFilter['tdsOrF7'] })
            }
            className="flex-1 px-2.5 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          >
            <option value="ALL">TDS / F7: All</option>
            <option value="TDS">TDS Applicable</option>
            <option value="F7">F7 Applicable</option>
            <option value="BOTH">Both (TDS &amp; F7)</option>
            <option value="NONE">None</option>
          </select>

          <button
            type="button"
            onClick={onReset}
            title="Reset filters"
            className="p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
