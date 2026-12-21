import React, { useState, useMemo } from 'react';
import { Invoice, InvoiceStatus, PaymentStatus } from '../../types';
import { useApp } from '../../context/AppContext';
import {
  formatINR,
  getEffectiveInvoiceStatus,
  InvoiceStatusBadge,
} from './invoiceUtils';
import { openInvoicePrintWindow } from '../../utils/invoicePdf';
import {
  Search,
  Plus,
  Eye,
  Edit2,
  Download,
  Printer,
  IndianRupee,
  Ban,
  X,
  RotateCcw,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  AlertTriangle,
} from 'lucide-react';

interface AllInvoicesViewProps {
  onCreateInvoice: () => void;
  onViewInvoice: (invoice: Invoice) => void;
  onEditInvoice: (invoice: Invoice) => void;
  onRecordPayment: (invoice: Invoice) => void;
}

type SortField = 'createdAt' | 'invoiceNumber' | 'invoiceDate' | 'dueDate' | 'totalAmount' | 'outstandingAmount';

export const AllInvoicesView: React.FC<AllInvoicesViewProps> = ({
  onCreateInvoice,
  onViewInvoice,
  onEditInvoice,
  onRecordPayment,
}) => {
  const { invoices, projects, invoiceSettings, cancelInvoice, showToast } = useApp();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | InvoiceStatus>('ALL');
  const [paymentFilter, setPaymentFilter] = useState<'ALL' | PaymentStatus>('ALL');
  const [clientFilter, setClientFilter] = useState<string>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [sortField, setSortField] = useState<SortField>('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [cancelTarget, setCancelTarget] = useState<Invoice | null>(null);

  const clientOptions = useMemo(() => {
    const names = new Set<string>();
    projects.forEach((p) => names.add(p.projectName));
    invoices.forEach((inv) => names.add(inv.clientName));
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [projects, invoices]);

  const filtered = useMemo(() => {
    return invoices.filter((inv) => {
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        const matchNum = inv.invoiceNumber.toLowerCase().includes(q);
        const matchClient = inv.clientName.toLowerCase().includes(q);
        const matchCompany = inv.companyName.toLowerCase().includes(q);
        if (!matchNum && !matchClient && !matchCompany) return false;
      }

      const effStatus = getEffectiveInvoiceStatus(inv);
      if (statusFilter !== 'ALL' && effStatus !== statusFilter) return false;
      if (paymentFilter !== 'ALL' && inv.paymentStatus !== paymentFilter) return false;
      if (clientFilter !== 'ALL' && inv.clientName !== clientFilter) return false;
      if (dateFrom && inv.invoiceDate < dateFrom) return false;
      if (dateTo && inv.invoiceDate > dateTo) return false;

      return true;
    });
  }, [invoices, search, statusFilter, paymentFilter, clientFilter, dateFrom, dateTo]);

  const sorted = useMemo(() => {
    const list = [...filtered];
    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'totalAmount' || sortField === 'outstandingAmount') {
        cmp = a[sortField] - b[sortField];
      } else {
        cmp = String(a[sortField] || '').localeCompare(String(b[sortField] || ''));
      }
      if (cmp !== 0) {
        return sortDir === 'asc' ? cmp : -cmp;
      }
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
    return list;
  }, [filtered, sortField, sortDir]);

  const totalItems = sorted.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const validPage = Math.min(currentPage, totalPages);
  const startIndex = (validPage - 1) * pageSize;
  const paginated = sorted.slice(startIndex, startIndex + pageSize);

  const hasFilters =
    search.trim() !== '' ||
    statusFilter !== 'ALL' ||
    paymentFilter !== 'ALL' ||
    clientFilter !== 'ALL' ||
    dateFrom !== '' ||
    dateTo !== '';

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('ALL');
    setPaymentFilter('ALL');
    setClientFilter('ALL');
    setDateFrom('');
    setDateTo('');
    setCurrentPage(1);
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const handlePrintOrPdf = (inv: Invoice, mode: 'print' | 'pdf') => {
    const ok = openInvoicePrintWindow(inv, invoiceSettings, mode);
    if (!ok) {
      showToast('Pop-up Blocked', 'Please allow pop-ups to print or download PDF.', 'warning');
    }
  };

  return (
    <div className="space-y-4">
      {/* Search & Filters Card */}
      <div className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by invoice number or client name..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-9 pr-8 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50/50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-medium text-slate-800 placeholder-slate-400"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCurrentPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
            <button
              type="button"
              onClick={onCreateInvoice}
              className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-semibold text-xs shadow-xs transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Invoice</span>
            </button>
          </div>
        </div>

        {/* Filter Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2 border-t border-slate-100">
          <select
            value={clientFilter}
            onChange={(e) => {
              setClientFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer"
          >
            <option value="ALL">All Clients</option>
            {clientOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'ALL' | InvoiceStatus);
              setCurrentPage(1);
            }}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer"
          >
            <option value="ALL">Invoice Status: All</option>
            <option value="DRAFT">Draft</option>
            <option value="SENT">Pending</option>
            <option value="PARTIAL">Partial</option>
            <option value="PAID">Paid</option>
            <option value="OVERDUE">Overdue</option>
            <option value="CANCELLED">Cancelled</option>
          </select>

          <select
            value={paymentFilter}
            onChange={(e) => {
              setPaymentFilter(e.target.value as 'ALL' | PaymentStatus);
              setCurrentPage(1);
            }}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer"
          >
            <option value="ALL">Payment Status: All</option>
            <option value="UNPAID">Unpaid</option>
            <option value="PARTIAL">Partial</option>
            <option value="PAID">Paid</option>
          </select>

          <input
            type="date"
            title="From Date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setCurrentPage(1);
            }}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />

          <input
            type="date"
            title="To Date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setCurrentPage(1);
            }}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />
        </div>
      </div>

      {/* Table or Empty State */}
      {paginated.length === 0 ? (
        <div className="p-12 rounded-2xl bg-white border border-slate-200/80 text-center flex flex-col items-center justify-center">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mb-3">
            <FileText className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-800 mb-1">No invoices found</h3>
          <p className="text-xs text-slate-500 max-w-sm mb-4">
            {hasFilters
              ? 'No invoices match your active search or filters.'
              : 'Create your first client invoice to start tracking billing and collections.'}
          </p>
          {hasFilters ? (
            <button
              type="button"
              onClick={resetFilters}
              className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors cursor-pointer"
            >
              Reset Filters
            </button>
          ) : (
            <button
              type="button"
              onClick={onCreateInvoice}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create First Invoice</span>
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('invoiceNumber')}
                      className="inline-flex items-center gap-1 hover:text-slate-800 cursor-pointer"
                    >
                      <span>Invoice #</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4">Client / Party</th>
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('invoiceDate')}
                      className="inline-flex items-center gap-1 hover:text-slate-800 cursor-pointer"
                    >
                      <span>Invoice Date</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('dueDate')}
                      className="inline-flex items-center gap-1 hover:text-slate-800 cursor-pointer"
                    >
                      <span>Due Date</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('totalAmount')}
                      className="inline-flex items-center gap-1 hover:text-slate-800 cursor-pointer"
                    >
                      <span>Total</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right">Paid</th>
                  <th className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('outstandingAmount')}
                      className="inline-flex items-center gap-1 hover:text-slate-800 cursor-pointer"
                    >
                      <span>Outstanding</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.map((inv) => {
                  const effStatus = getEffectiveInvoiceStatus(inv);
                  const canEdit = effStatus !== 'CANCELLED';
                  const canPay = effStatus !== 'CANCELLED' && inv.outstandingAmount > 0.01;
                  const canCancel = effStatus !== 'CANCELLED' && effStatus !== 'PAID';

                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-bold text-blue-600 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onViewInvoice(inv)}
                          className="hover:underline cursor-pointer"
                        >
                          {inv.invoiceNumber}
                        </button>
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800 max-w-[180px] truncate">
                        {inv.clientName}
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {inv.invoiceDate}
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {inv.dueDate}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-900 whitespace-nowrap">
                        {formatINR(inv.totalAmount)}
                      </td>
                      <td className="py-3 px-4 text-right font-medium text-emerald-700 whitespace-nowrap">
                        {formatINR(inv.paidAmount)}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-amber-700 whitespace-nowrap">
                        {formatINR(inv.outstandingAmount)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <InvoiceStatusBadge status={effStatus} />
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onViewInvoice(inv)}
                            title="View Details"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => onEditInvoice(inv)}
                              title="Edit Invoice"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handlePrintOrPdf(inv, 'pdf')}
                            title="Download PDF"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePrintOrPdf(inv, 'print')}
                            title="Print Invoice"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {canPay && (
                            <button
                              type="button"
                              onClick={() => onRecordPayment(inv)}
                              title="Record Payment"
                              className="p-1.5 rounded-lg text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
                            >
                              <IndianRupee className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canCancel && (
                            <button
                              type="button"
                              onClick={() => setCancelTarget(inv)}
                              title="Cancel Invoice"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="px-4 py-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <span>Showing</span>
              <span className="font-bold text-slate-900">
                {startIndex + 1}–{Math.min(startIndex + pageSize, totalItems)}
              </span>
              <span>of</span>
              <span className="font-bold text-slate-900">{totalItems}</span>
              <span>invoices</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="ml-2 px-2 py-0.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <option value={10}>10 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
              </select>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={validPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2.5 font-semibold text-slate-700">
                  Page {validPage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={validPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Cancel Invoice Confirmation Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Cancel Invoice</h2>
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200/70 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    Cancel invoice {cancelTarget.invoiceNumber}?
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    This marks the invoice for <strong>{cancelTarget.clientName}</strong> as cancelled and excludes it from revenue totals.
                  </p>
                </div>
              </div>
              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setCancelTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Keep Invoice
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await cancelInvoice(cancelTarget.id);
                    setCancelTarget(null);
                  }}
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold shadow-xs cursor-pointer"
                >
                  Cancel Invoice
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

