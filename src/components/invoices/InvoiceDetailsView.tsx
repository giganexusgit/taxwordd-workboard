import React from 'react';
import { Invoice } from '../../types';
import { useApp } from '../../context/AppContext';
import { formatINR, getEffectiveInvoiceStatus, InvoiceStatusBadge } from './invoiceUtils';
import { openInvoicePrintWindow } from '../../utils/invoicePdf';
import {
  ArrowLeft,
  Edit2,
  Download,
  Printer,
  IndianRupee,
  Ban,
  CalendarClock,
} from 'lucide-react';

interface InvoiceDetailsViewProps {
  invoice: Invoice;
  onBack: () => void;
  onEdit: (invoice: Invoice) => void;
  onRecordPayment: (invoice: Invoice) => void;
  onScheduleFollowUp: (invoice: Invoice) => void;
}

export const InvoiceDetailsView: React.FC<InvoiceDetailsViewProps> = ({
  invoice,
  onBack,
  onEdit,
  onRecordPayment,
  onScheduleFollowUp,
}) => {
  const { invoicePayments, invoiceFollowUps, invoiceSettings, cancelInvoice, showToast } =
    useApp();

  const effStatus = getEffectiveInvoiceStatus(invoice);
  const canEdit = effStatus !== 'CANCELLED';
  const canPay = effStatus !== 'CANCELLED' && invoice.outstandingAmount > 0.01;
  const canCancel = effStatus !== 'CANCELLED' && effStatus !== 'PAID';

  const paymentsForInvoice = invoicePayments.filter((p) => p.invoiceId === invoice.id);
  const followUpsForInvoice = invoiceFollowUps.filter((f) => f.invoiceId === invoice.id);

  const handlePrintOrPdf = (mode: 'print' | 'pdf') => {
    const ok = openInvoicePrintWindow(invoice, invoiceSettings, mode);
    if (!ok) {
      showToast('Pop-up Blocked', 'Please allow pop-ups to print or download PDF.', 'warning');
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All Invoices</span>
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900">{invoice.invoiceNumber}</h2>
              <InvoiceStatusBadge status={effStatus} />
            </div>
            <p className="text-[11px] text-slate-500">
              Issued {invoice.invoiceDate} • Due {invoice.dueDate}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => handlePrintOrPdf('pdf')}
            className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            onClick={() => handlePrintOrPdf('print')}
            className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => onEdit(invoice)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>
          )}
          {canPay && (
            <>
              <button
                type="button"
                onClick={() => onScheduleFollowUp(invoice)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CalendarClock className="w-3.5 h-3.5" />
                <span>Follow-up</span>
              </button>
              <button
                type="button"
                onClick={() => onRecordPayment(invoice)}
                className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <IndianRupee className="w-3.5 h-3.5" />
                <span>Record Payment</span>
              </button>
            </>
          )}
          {canCancel && (
            <button
              type="button"
              onClick={() => cancelInvoice(invoice.id)}
              className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Ban className="w-3.5 h-3.5" />
              <span>Cancel</span>
            </button>
          )}
        </div>
      </div>

      {/* Invoice Document Card */}
      <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-6 text-xs uppercase">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-200/70 space-y-1">
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
              Bill To
            </div>
            <div className="text-sm font-bold text-slate-900">
              {invoice.companyName || invoice.clientName}
            </div>
            {invoice.clientName !== invoice.companyName && (
              <div className="text-slate-600">Contact: {invoice.clientName}</div>
            )}
            {invoice.billingAddress && (
              <div className="text-slate-600">{invoice.billingAddress}</div>
            )}
            {invoice.state && <div className="text-slate-600">State: {invoice.state}</div>}
            {invoice.gstin && (
              <div className="text-slate-700 font-semibold">GSTIN: {invoice.gstin}</div>
            )}
            {(invoice.contactNumber || invoice.email) && (
              <div className="text-slate-500">
                {[invoice.contactNumber, invoice.email].filter(Boolean).join(' • ')}
              </div>
            )}
          </div>

          <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-200/70 space-y-1.5">
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
              Invoice Summary
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Invoice Number</span>
              <span className="font-bold text-slate-900">{invoice.invoiceNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Invoice Date</span>
              <span className="font-medium text-slate-800">{invoice.invoiceDate}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Due Date</span>
              <span className="font-medium text-slate-800">{invoice.dueDate}</span>
            </div>
            {invoice.paymentTerms && (
              <div className="flex justify-between">
                <span className="text-slate-500">Payment Terms</span>
                <span className="font-medium text-slate-800">{invoice.paymentTerms}</span>
              </div>
            )}
            {invoice.placeOfSupply && (
              <div className="flex justify-between">
                <span className="text-slate-500">Place of Supply</span>
                <span className="font-medium text-slate-800">{invoice.placeOfSupply}</span>
              </div>
            )}
            {invoice.referenceNumber && (
              <div className="flex justify-between">
                <span className="text-slate-500">Reference #</span>
                <span className="font-medium text-slate-800">{invoice.referenceNumber}</span>
              </div>
            )}
          </div>
        </div>

        {/* Line Items Table */}
        <div className="rounded-xl border border-slate-200/80 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase">
                  <th className="py-2.5 px-3.5">#</th>
                  <th className="py-2.5 px-3.5">Service & Description</th>
                  <th className="py-2.5 px-3.5 text-center">Qty / Unit</th>
                  <th className="py-2.5 px-3.5 text-right">Rate</th>
                  <th className="py-2.5 px-3.5 text-right">Discount</th>
                  <th className="py-2.5 px-3.5 text-center">Tax %</th>
                  <th className="py-2.5 px-3.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoice.items.map((item, idx) => (
                  <tr key={item.id}>
                    <td className="py-3 px-3.5 text-slate-500">{idx + 1}</td>
                    <td className="py-3 px-3.5">
                      <div className="font-bold text-slate-900">{item.serviceName}</div>
                      {item.subServiceName && (
                        <div className="text-slate-600">{item.subServiceName}</div>
                      )}
                      {item.description && (
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {item.description}
                        </div>
                      )}
                      {idx === 0 &&
                        !invoice.items.some(
                          (it) =>
                            it.subServiceId === 'sub-llp-1' ||
                            (it.subServiceName || '').toLowerCase().includes('form 11')
                        ) && (
                          <div className="mt-2">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                              INCLUDED SUB-SERVICES
                            </div>
                            <ul className="mt-1 ml-4 list-disc text-[11px] text-slate-600 space-y-0.5">
                              <li>
                                <span className="font-semibold text-slate-800">Form 11</span> (Annual Return of LLP)
                              </li>
                              <li>
                                <span className="font-semibold text-slate-800">Form 8</span> (Statement of Account &amp; Solvency)
                              </li>
                              <li>
                                <span className="font-semibold text-slate-800">Director/Designated Partner KYC</span> (DIR-3 KYC)
                              </li>
                            </ul>
                          </div>
                        )}
                    </td>
                    <td className="py-3 px-3.5 text-center text-slate-700 whitespace-nowrap">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="py-3 px-3.5 text-right text-slate-700 whitespace-nowrap">
                      {formatINR(item.rate)}
                    </td>
                    <td className="py-3 px-3.5 text-right text-slate-600 whitespace-nowrap">
                      {item.discount > 0 ? formatINR(item.discount) : '—'}
                    </td>
                    <td className="py-3 px-3.5 text-center text-slate-700 whitespace-nowrap">
                      {item.taxRate}%
                    </td>
                    <td className="py-3 px-3.5 text-right font-bold text-slate-900 whitespace-nowrap">
                      {formatINR(item.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Totals & Notes */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-3 text-xs text-slate-600">
            {invoice.notes && (
              <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-100">
                <div className="font-bold text-slate-700 mb-1">Notes</div>
                <p>{invoice.notes}</p>
              </div>
            )}
            {invoice.termsAndConditions && (
              <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-100">
                <div className="font-bold text-slate-700 mb-1">Terms & Conditions</div>
                <p className="whitespace-pre-line">{invoice.termsAndConditions}</p>
              </div>
            )}
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2 h-fit">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-semibold text-slate-900">{formatINR(invoice.subtotal)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Discount</span>
              <span className="font-semibold text-slate-900">
                -{formatINR(invoice.totalDiscount)}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Total Tax (GST)</span>
              <span className="font-semibold text-slate-900">{formatINR(invoice.totalTax)}</span>
            </div>
            <div className="pt-2 border-t border-slate-200 flex justify-between text-sm font-bold text-slate-900">
              <span>Total Amount</span>
              <span>{formatINR(invoice.totalAmount)}</span>
            </div>
            <div className="flex justify-between text-emerald-700 font-semibold">
              <span>Paid Amount</span>
              <span>{formatINR(invoice.paidAmount)}</span>
            </div>
            <div className="pt-2 border-t border-slate-200 flex justify-between text-sm font-extrabold text-amber-700">
              <span>Outstanding Balance</span>
              <span>{formatINR(invoice.outstandingAmount)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Payment History & Follow-ups for this Invoice */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 font-bold text-sm text-slate-900">
            Payment History ({paymentsForInvoice.length})
          </div>
          {paymentsForInvoice.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              No payments recorded for this invoice.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-100 text-[11px] font-bold text-slate-500 uppercase">
                  <th className="py-2.5 px-3.5">Payment #</th>
                  <th className="py-2.5 px-3.5">Date</th>
                  <th className="py-2.5 px-3.5">Method</th>
                  <th className="py-2.5 px-3.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paymentsForInvoice.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-3.5 font-bold text-slate-800">{p.paymentNumber}</td>
                    <td className="py-2.5 px-3.5 text-slate-600">{p.paymentDate}</td>
                    <td className="py-2.5 px-3.5 text-slate-600">{p.paymentMethod}</td>
                    <td className="py-2.5 px-3.5 text-right font-bold text-emerald-700">
                      {formatINR(p.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 font-bold text-sm text-slate-900">
            Follow-ups ({followUpsForInvoice.length})
          </div>
          {followUpsForInvoice.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              No follow-ups scheduled for this invoice.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {followUpsForInvoice.map((f) => (
                <div key={f.id} className="p-3.5 flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-800">
                      {f.followUpDate} • {f.channel}
                    </div>
                    <p className="text-slate-600 mt-0.5">{f.notes || 'No notes'}</p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      f.status === 'COMPLETED'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {f.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

