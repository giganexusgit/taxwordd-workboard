import React, { useState, useEffect } from 'react';
import {
  GSTMonthlySummaryRecord,
  GSTAmendmentRecord,
  GSTRemarkRecord,
  GSTAuditLogRecord,
} from '../../types/gst';
import { ReturnStatusPill } from './GSTMonthlySummaryTable';
import { GSTAmendmentHistory } from './GSTAmendmentHistory';
import { GSTRemarkHistory } from './GSTRemarkHistory';
import { GSTAuditHistory } from './GSTAuditHistory';
import { X, Pencil, FileSpreadsheet, History, MessageSquareText, Activity } from 'lucide-react';

interface GSTMonthlySummaryDrawerProps {
  record: GSTMonthlySummaryRecord | null;
  onClose: () => void;
  onEdit: (record: GSTMonthlySummaryRecord) => void;
  amendments: GSTAmendmentRecord[];
  remarks: GSTRemarkRecord[];
  auditLogs: GSTAuditLogRecord[];
  onAddAmendment: (data: {
    returnType: GSTAmendmentRecord['returnType'];
    fieldChanged: string;
    previousValue: string;
    newValue: string;
    reason: string;
  }) => Promise<void>;
  onAddRemark: (data: {
    remark: string;
    category: GSTRemarkRecord['category'];
  }) => Promise<void>;
}

function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount || 0);
}

type DrawerTab = 'OVERVIEW' | 'AMENDMENTS' | 'REMARKS' | 'AUDIT';

export const GSTMonthlySummaryDrawer: React.FC<GSTMonthlySummaryDrawerProps> = ({
  record,
  onClose,
  onEdit,
  amendments,
  remarks,
  auditLogs,
  onAddAmendment,
  onAddRemark,
}) => {
  const [activeTab, setActiveTab] = useState<DrawerTab>('OVERVIEW');

  useEffect(() => {
    setActiveTab('OVERVIEW');
  }, [record?.id]);

  if (!record) return null;

  const tabs: Array<{ id: DrawerTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'OVERVIEW', label: 'Summary', icon: FileSpreadsheet },
    { id: 'AMENDMENTS', label: `Amendments (${amendments.length})`, icon: History },
    { id: 'REMARKS', label: `Remarks (${remarks.length})`, icon: MessageSquareText },
    { id: 'AUDIT', label: `Audit (${auditLogs.length})`, icon: Activity },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-xs flex justify-end">
      <div className="bg-white w-full max-w-2xl h-full shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 bg-slate-50/70">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-bold text-slate-900 truncate">{record.clientName}</h3>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                v{record.version}
              </span>
            </div>
            <p className="text-xs font-mono text-slate-500 mt-0.5">
              {record.gstin} • Period: {record.reportingMonth}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onEdit(record)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-2 border-b border-slate-200 flex items-center gap-1 overflow-x-auto">
          {tabs.map((t) => {
            const Icon = t.icon;
            const isActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'border-blue-600 text-blue-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 text-xs">
          {activeTab === 'OVERVIEW' && (
            <div className="space-y-5">
              {/* Return Status Grid */}
              <div>
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                  Return Filing Status
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/40">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800">GSTR-1</span>
                      <ReturnStatusPill status={record.gstr1Status} />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1.5">
                      Filed: {record.gstr1FiledDate || '—'}
                    </p>
                    {record.gstr1Arn && (
                      <p className="text-[11px] font-mono text-slate-500">ARN: {record.gstr1Arn}</p>
                    )}
                  </div>

                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/40">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800">GSTR-2B</span>
                      <ReturnStatusPill status={record.gstr2bStatus} />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1.5">
                      Reconciled: {record.gstr2bReconciledDate || '—'}
                    </p>
                    <p className="text-[11px] text-slate-600 font-semibold">
                      2B ITC: {formatINR(record.gstr2bItcAmount)}
                    </p>
                  </div>

                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/40">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800">GSTR-2A</span>
                      <ReturnStatusPill status={record.gstr2aStatus} />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1.5">
                      Reviewed: {record.gstr2aReviewedDate || '—'}
                    </p>
                  </div>

                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/40">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800">GSTR-3B</span>
                      <ReturnStatusPill status={record.gstr3bStatus} />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1.5">
                      Filed: {record.gstr3bFiledDate || '—'}
                    </p>
                    {record.gstr3bArn && (
                      <p className="text-[11px] font-mono text-slate-500">ARN: {record.gstr3bArn}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* GSTR-3B Taxable Summary */}
              <div>
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                  GSTR-3B Taxable &amp; Tax Breakdown
                </h4>
                <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-2">
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Sales Taxable (3B)</span>
                    <span className="font-bold text-slate-900">
                      {formatINR(record.gstr3bSummary?.salesTaxable ?? record.taxableValue)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Purchase Taxable (3B)</span>
                    <span className="font-semibold text-slate-800">
                      {formatINR(record.gstr3bSummary?.purchaseTaxable ?? 0)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">CGST</span>
                    <span className="font-semibold text-slate-800">{formatINR(record.cgst)}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">SGST</span>
                    <span className="font-semibold text-slate-800">{formatINR(record.sgst)}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">IGST</span>
                    <span className="font-semibold text-slate-800">{formatINR(record.igst)}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">ITC Claimed</span>
                    <span className="font-semibold text-emerald-700">- {formatINR(record.itcClaimed)}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Late Fees &amp; Interest</span>
                    <span className="font-semibold text-rose-600">
                      {formatINR((record.lateFees || 0) + (record.interest || 0))}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1.5 text-sm">
                    <span className="font-bold text-slate-900">Total Tax Payable (3B)</span>
                    <span className="font-bold text-blue-700">
                      {formatINR(record.gstr3bSummary?.totalTaxPayable ?? record.netTaxPayable)}
                    </span>
                  </div>
                </div>
              </div>

              {/* TDS / F7 & Attribution */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    TDS / F7 Applicability
                  </p>
                  <p className="mt-1.5 text-slate-700">
                    TDS: <strong>{record.tdsApplicable ? `Yes (${formatINR(record.tdsAmount)})` : 'No'}</strong>
                  </p>
                  <p className="mt-1 text-slate-700">
                    F7: <strong>{record.f7Applicable ? 'Yes' : 'No'}</strong>
                    {record.f7Remarks ? ` — ${record.f7Remarks}` : ''}
                  </p>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Employee Attribution
                  </p>
                  <p className="mt-1.5 text-slate-700">
                    Assigned: <strong>{record.assignedEmployeeName}</strong>
                  </p>
                  <p className="mt-1 text-slate-700">
                    Last Updated By: <strong>{record.lastUpdatedByName}</strong>
                  </p>
                </div>
              </div>

              {record.currentRemark && (
                <div className="p-3.5 rounded-xl border border-blue-100 bg-blue-50/40">
                  <p className="text-[11px] font-bold text-blue-700 uppercase tracking-wider">
                    Latest Remark
                  </p>
                  <p className="text-slate-700 mt-1">{record.currentRemark}</p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'AMENDMENTS' && (
            <GSTAmendmentHistory amendments={amendments} onAddAmendment={onAddAmendment} />
          )}

          {activeTab === 'REMARKS' && (
            <GSTRemarkHistory remarks={remarks} onAddRemark={onAddRemark} />
          )}

          {activeTab === 'AUDIT' && <GSTAuditHistory logs={auditLogs} />}
        </div>
      </div>
    </div>
  );
};
