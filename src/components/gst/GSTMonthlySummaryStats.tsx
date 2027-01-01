import React from 'react';
import { GSTMonthlySummaryRecord } from '../../types/gst';
import {
  FileCheck2,
  Building2,
  IndianRupee,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';

interface GSTMonthlySummaryStatsProps {
  records: GSTMonthlySummaryRecord[];
}

function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export const GSTMonthlySummaryStats: React.FC<GSTMonthlySummaryStatsProps> = ({ records }) => {
  const totalClients = records.length;
  const gstr1Filed = records.filter((r) => r.gstr1Status === 'FILED').length;
  const gstr3bFiled = records.filter((r) => r.gstr3bStatus === 'FILED').length;
  const totalTaxLiability = records.reduce(
    (sum, r) => sum + (r.cgst || 0) + (r.sgst || 0) + (r.igst || 0),
    0
  );
  const totalLateFees = records.reduce((sum, r) => sum + (r.lateFees || 0), 0);
  const tdsF7Count = records.filter((r) => r.tdsApplicable || r.f7Applicable).length;

  const cards = [
    {
      label: 'Client Records',
      value: String(totalClients),
      sub: `${records.filter((r) => r.gstr2bStatus === 'FILED').length} GSTR-2B reconciled`,
      icon: Building2,
      iconBg: 'bg-blue-50 text-blue-600 border-blue-100',
    },
    {
      label: 'GSTR-1 Filed',
      value: `${gstr1Filed} / ${totalClients}`,
      sub: totalClients > 0 ? `${Math.round((gstr1Filed / totalClients) * 100)}% completion` : 'No records yet',
      icon: FileCheck2,
      iconBg: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    },
    {
      label: 'GSTR-3B Filed',
      value: `${gstr3bFiled} / ${totalClients}`,
      sub: totalClients > 0 ? `${Math.round((gstr3bFiled / totalClients) * 100)}% completion` : 'No records yet',
      icon: ShieldCheck,
      iconBg: 'bg-indigo-50 text-indigo-600 border-indigo-100',
    },
    {
      label: 'CGST + SGST + IGST',
      value: formatINR(totalTaxLiability),
      sub: `Taxable: ${formatINR(records.reduce((s, r) => s + (r.taxableValue || 0), 0))}`,
      icon: IndianRupee,
      iconBg: 'bg-sky-50 text-sky-600 border-sky-100',
    },
    {
      label: 'Late Fees & TDS/F7',
      value: formatINR(totalLateFees),
      sub: `${tdsF7Count} TDS / F7 applicable`,
      icon: AlertCircle,
      iconBg: totalLateFees > 0 ? 'bg-amber-50 text-amber-600 border-amber-100' : 'bg-slate-50 text-slate-500 border-slate-200',
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
      {cards.map((c) => {
        const Icon = c.icon;
        return (
          <div
            key={c.label}
            className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 flex items-start justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {c.label}
              </p>
              <p className="text-lg sm:text-xl font-bold text-slate-900 mt-1 truncate">
                {c.value}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 truncate">{c.sub}</p>
            </div>
            <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${c.iconBg}`}>
              <Icon className="w-4 h-4" />
            </div>
          </div>
        );
      })}
    </div>
  );
};
