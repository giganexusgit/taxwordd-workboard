import React, { useState } from 'react';
import { Invoice } from '../../types';
import { useApp } from '../../context/AppContext';
import { BentoKpiCard } from '../dashboard/BentoKpiCard';
import { formatINR, getEffectiveInvoiceStatus, InvoiceStatusBadge } from './invoiceUtils';
import {
  FileText,
  Clock,
  AlertTriangle,
  Wallet,
  ArrowRight,
  CalendarClock,
  Plus,
  BarChart3,
  CheckCircle2,
} from 'lucide-react';

export type InvoiceTab =
  | 'dashboard'
  | 'all'
  | 'receivables'
  | 'create'
  | 'details'
  | 'payments'
  | 'followups'
  | 'reports'
  | 'settings';

interface InvoiceDashboardViewProps {
  onNavigateTab: (tab: InvoiceTab) => void;
  onViewInvoice: (invoice: Invoice) => void;
  onCreateInvoice?: () => void;
  onRecordPayment?: () => void;
}

export const InvoiceDashboardView: React.FC<InvoiceDashboardViewProps> = ({
  onNavigateTab,
  onViewInvoice,
  onCreateInvoice,
  onRecordPayment,
}) => {
  const { invoices, invoicePayments, invoiceFollowUps } = useApp();
  const [activityTab, setActivityTab] = useState<'invoices' | 'payments'>('invoices');

  const activeInvoices = invoices.filter((inv) => inv.status !== 'CANCELLED');

  const totalInvoices = invoices.length;
  const paidInvoices = invoices.filter((inv) => getEffectiveInvoiceStatus(inv) === 'PAID').length;
  const overdueList = invoices.filter((inv) => getEffectiveInvoiceStatus(inv) === 'OVERDUE');
  const overdueInvoices = overdueList.length;
  const pendingInvoices = invoices.filter((inv) => {
    const eff = getEffectiveInvoiceStatus(inv);
    return eff === 'SENT' || eff === 'PARTIAL' || eff === 'DRAFT';
  }).length;

  const totalInvoiceAmount = activeInvoices.reduce((sum, inv) => sum + inv.totalAmount, 0);
  const totalAmountReceived = activeInvoices.reduce((sum, inv) => sum + inv.paidAmount, 0);
  const outstandingAmount = activeInvoices.reduce((sum, inv) => sum + inv.outstandingAmount, 0);
  const overdueAmount = overdueList.reduce((sum, inv) => sum + inv.outstandingAmount, 0);

  const collectionRate =
    totalInvoiceAmount > 0 ? Math.round((totalAmountReceived / totalInvoiceAmount) * 100) : 0;

  const recentInvoices = [...invoices]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 6);

  const recentPayments = [...invoicePayments]
    .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 6);

  const upcomingFollowUps = [...invoiceFollowUps]
    .filter((f) => f.status === 'PENDING')
    .sort((a, b) => a.followUpDate.localeCompare(b.followUpDate))
    .slice(0, 4);

  return (
    <div className="space-y-5">
      {/* Unified 4-Card Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <BentoKpiCard
          label="Total Billed"
          value={formatINR(totalInvoiceAmount)}
          subtext={`${totalInvoices} ${totalInvoices === 1 ? 'invoice' : 'invoices'} generated`}
          icon={FileText}
          colorScheme="blue"
          onClick={() => onNavigateTab('all')}
        />
        <BentoKpiCard
          label="Payments Received"
          value={formatINR(totalAmountReceived)}
          subtext={`${paidInvoices} paid in full`}
          trend={totalInvoiceAmount > 0 ? `${collectionRate}%` : undefined}
          icon={Wallet}
          colorScheme="emerald"
          onClick={() => onNavigateTab('payments')}
        />
        <BentoKpiCard
          label="Pending Payments"
          value={formatINR(outstandingAmount)}
          subtext={`${pendingInvoices} awaiting payment`}
          icon={Clock}
          colorScheme="amber"
          onClick={() => onNavigateTab('receivables')}
        />
        <BentoKpiCard
          label="Overdue"
          value={formatINR(overdueAmount)}
          subtext={`${overdueInvoices} ${overdueInvoices === 1 ? 'invoice' : 'invoices'} past due`}
          icon={AlertTriangle}
          colorScheme="rose"
          isUrgent={overdueInvoices > 0}
          onClick={() => onNavigateTab('receivables')}
        />
      </div>

      {/* Main Content: Recent Activity (Left 2/3) + Follow-ups & Quick Actions (Right 1/3) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        {/* Recent Activity Card */}
        <div className="lg:col-span-2 rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100/90">
              <button
                type="button"
                onClick={() => setActivityTab('invoices')}
                className={`px-3 py-1 rounded-lg text-xs transition-all cursor-pointer ${
                  activityTab === 'invoices'
                    ? 'font-bold bg-white text-slate-900 shadow-xs'
                    : 'font-semibold text-slate-600 hover:text-slate-900'
                }`}
              >
                Recent Invoices
              </button>
              <button
                type="button"
                onClick={() => setActivityTab('payments')}
                className={`px-3 py-1 rounded-lg text-xs transition-all cursor-pointer ${
                  activityTab === 'payments'
                    ? 'font-bold bg-white text-slate-900 shadow-xs'
                    : 'font-semibold text-slate-600 hover:text-slate-900'
                }`}
              >
                Recent Payments
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNavigateTab(activityTab === 'invoices' ? 'all' : 'payments')}
              className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            {activityTab === 'invoices' ? (
              recentInvoices.length === 0 ? (
                <div className="py-12 px-6 text-center">
                  <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-center mx-auto text-slate-400 mb-3">
                    <FileText className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-semibold text-slate-700">No invoices yet</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Create your first invoice to start tracking billing and payments.
                  </p>
                  {onCreateInvoice && (
                    <button
                      type="button"
                      onClick={onCreateInvoice}
                      className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Create Invoice</span>
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {/* Mobile Card List */}
                  <div className="md:hidden divide-y divide-slate-100">
                    {recentInvoices.map((inv) => (
                      <div
                        key={inv.id}
                        onClick={() => onViewInvoice(inv)}
                        className="p-3.5 hover:bg-slate-50/80 transition-colors cursor-pointer space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-blue-600">{inv.invoiceNumber}</span>
                          <InvoiceStatusBadge status={getEffectiveInvoiceStatus(inv)} />
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800 truncate">
                            {inv.clientName}
                          </span>
                          <span className="text-xs font-bold text-slate-900 whitespace-nowrap">
                            {formatINR(inv.totalAmount)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400">Due {inv.dueDate}</p>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Table */}
                  <table className="hidden md:table w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/70 border-b border-slate-100 text-[11px] font-bold text-slate-500 uppercase">
                      <th className="py-2.5 px-4">Invoice #</th>
                      <th className="py-2.5 px-4">Client</th>
                      <th className="py-2.5 px-4">Due Date</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                      <th className="py-2.5 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentInvoices.map((inv) => (
                      <tr
                        key={inv.id}
                        onClick={() => onViewInvoice(inv)}
                        className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4 font-bold text-blue-600 whitespace-nowrap">
                          {inv.invoiceNumber}
                        </td>
                        <td className="py-3 px-4 text-slate-700 font-medium truncate max-w-[200px]">
                          {inv.clientName}
                        </td>
                        <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                          {inv.dueDate}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-slate-900 whitespace-nowrap">
                          {formatINR(inv.totalAmount)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <InvoiceStatusBadge status={getEffectiveInvoiceStatus(inv)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </>
              )
            ) : recentPayments.length === 0 ? (
              <div className="py-12 px-6 text-center">
                <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-center mx-auto text-slate-400 mb-3">
                  <Wallet className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-slate-700">No payments recorded</p>
                <p className="text-xs text-slate-400 mt-1">
                  Recorded client payments will appear here.
                </p>
                {onRecordPayment && (
                  <button
                    type="button"
                    onClick={onRecordPayment}
                    className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    <span>Record Payment</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Mobile Card List */}
                <div className="md:hidden divide-y divide-slate-100">
                  {recentPayments.map((pay) => (
                    <div key={pay.id} className="p-3.5 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-800">{pay.paymentNumber}</span>
                        <span className="text-xs font-bold text-emerald-700">
                          {formatINR(pay.amount)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span className="truncate font-medium text-slate-700">{pay.clientName}</span>
                        <span className="whitespace-nowrap">{pay.paymentDate}</span>
                      </div>
                      <p className="text-[11px] font-semibold text-blue-600">{pay.invoiceNumber}</p>
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <table className="hidden md:table w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-100 text-[11px] font-bold text-slate-500 uppercase">
                    <th className="py-2.5 px-4">Payment ID</th>
                    <th className="py-2.5 px-4">Client</th>
                    <th className="py-2.5 px-4">Invoice #</th>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentPayments.map((pay) => (
                    <tr key={pay.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-800 whitespace-nowrap">
                        {pay.paymentNumber}
                      </td>
                      <td className="py-3 px-4 text-slate-700 font-medium truncate max-w-[180px]">
                        {pay.clientName}
                      </td>
                      <td className="py-3 px-4 text-blue-600 font-semibold whitespace-nowrap">
                        {pay.invoiceNumber}
                      </td>
                      <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                        {pay.paymentDate}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-emerald-700 whitespace-nowrap">
                        {formatINR(pay.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </>
            )}
          </div>
        </div>

        {/* Right Column: Upcoming Follow-ups + Quick Actions */}
        <div className="space-y-4">
          {/* Upcoming Follow-ups */}
          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-amber-600" />
                <h3 className="text-sm font-bold text-slate-900">Upcoming Follow-ups</h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('followups')}
                className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer"
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {upcomingFollowUps.length === 0 ? (
              <div className="py-7 px-4 text-center">
                <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto mb-2 opacity-80" />
                <p className="text-xs font-semibold text-slate-600">All caught up</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  No pending payment follow-ups scheduled.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {upcomingFollowUps.map((fu) => (
                  <div
                    key={fu.id}
                    onClick={() => onNavigateTab('followups')}
                    className="px-4 py-3 hover:bg-slate-50/80 transition-colors cursor-pointer flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800 truncate">
                        {fu.clientName}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        <span className="font-semibold text-blue-600">{fu.invoiceNumber}</span>
                        {' · '}
                        <span>{fu.followUpDate}</span>
                      </p>
                    </div>
                    <span className="text-xs font-bold text-amber-700 whitespace-nowrap">
                      {formatINR(fu.outstandingAmount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Quick Actions */}
          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs p-4 space-y-2.5">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Quick Actions
            </h3>
            <div className="space-y-1.5">
              {onCreateInvoice && (
                <button
                  type="button"
                  onClick={onCreateInvoice}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl border border-slate-200/70 hover:border-blue-300 hover:bg-blue-50/40 transition-all text-left cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                      <Plus className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-800">Create New Invoice</p>
                      <p className="text-[11px] text-slate-500">Bill a client or task</p>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-blue-600 transition-colors" />
                </button>
              )}

              {onRecordPayment && (
                <button
                  type="button"
                  onClick={onRecordPayment}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl border border-slate-200/70 hover:border-emerald-300 hover:bg-emerald-50/40 transition-all text-left cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                      <Wallet className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-800">Record Payment</p>
                      <p className="text-[11px] text-slate-500">Log a client payment</p>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-emerald-600 transition-colors" />
                </button>
              )}

              <button
                type="button"
                onClick={() => onNavigateTab('reports')}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl border border-slate-200/70 hover:border-slate-300 hover:bg-slate-50 transition-all text-left cursor-pointer group"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
                    <BarChart3 className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-800">View Reports</p>
                    <p className="text-[11px] text-slate-500">Revenue & aging summary</p>
                  </div>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-700 transition-colors" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
