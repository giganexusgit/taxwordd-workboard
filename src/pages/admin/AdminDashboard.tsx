import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Invoice } from '../../types';
import {
  formatINR,
  getEffectiveInvoiceStatus,
  InvoiceStatusBadge,
} from '../../components/invoices/invoiceUtils';
import { getLocalDateString } from '../../utils/dateUtils';
import {
  FileText,
  IndianRupee,
  Clock,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  AlertCircle,
  ArrowUpRight,
  ArrowRight,
  Mail,
  MessageCircle,
  ChevronRight,
  Users,
  History,
  Plus,
  RefreshCw,
} from 'lucide-react';

function getDaysBetween(fromDateStr: string, toDateStr: string): number {
  const from = new Date(`${fromDateStr}T00:00:00`).getTime();
  const to = new Date(`${toDateStr}T00:00:00`).getTime();
  if (Number.isNaN(from) || Number.isNaN(to)) return 0;
  return Math.floor((to - from) / (1000 * 60 * 60 * 24));
}

function formatWhatsAppPhone(raw?: string): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
}

function inferActivityBadge(action: string): string {
  const lower = action.toLowerCase();
  if (lower.includes('payment')) return 'Payment received';
  if (lower.includes('cancel')) return 'Invoice cancelled';
  if (lower.includes('service') && lower.includes('update')) return 'Service information updated';
  if (lower.includes('update') || lower.includes('edit')) return 'Invoice details updated';
  if (lower.includes('create') || lower.includes('generat')) return 'New invoice created';
  return 'Account update';
}

function formatReadableActivityText(action: string): string {
  switch (action) {
    case 'INVOICE_CREATED':
      return 'New invoice created';
    case 'INVOICE_UPDATED':
      return 'Invoice details updated';
    case 'SERVICE_UPDATED':
      return 'Service information updated';
    case 'PAYMENT_RECORDED':
      return 'Payment received';
    case 'INVOICE_CANCELLED':
      return 'Invoice cancelled';
    default:
      return action;
  }
}

export const AdminDashboard: React.FC = () => {
  const {
    invoices = [],
    invoicePayments = [],
    invoiceFollowUps = [],
    projects = [],
    activities = [],
    dbStatus,
    refreshDbStatus,
    navigateTo,
    showToast,
  } = useApp();

  const [activityTab, setActivityTab] = useState<'invoices' | 'payments'>('invoices');
  const [retrying, setRetrying] = useState(false);

  const todayStr = getLocalDateString();
  const currentMonthLabel = new Date().toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  });

  // 1. Core Financial Metrics (derived strictly from non-cancelled invoices)
  const activeInvoices = useMemo(
    () => invoices.filter((inv) => inv.status !== 'CANCELLED'),
    [invoices]
  );

  const draftInvoices = useMemo(
    () => invoices.filter((inv) => inv.status === 'DRAFT'),
    [invoices]
  );

  const overdueInvoices = useMemo(
    () => invoices.filter((inv) => getEffectiveInvoiceStatus(inv) === 'OVERDUE'),
    [invoices]
  );

  const awaitingPaymentInvoices = useMemo(
    () =>
      activeInvoices.filter(
        (inv) => inv.status !== 'DRAFT' && inv.outstandingAmount > 0
      ),
    [activeInvoices]
  );

  const paidInFullCount = useMemo(
    () => activeInvoices.filter((inv) => getEffectiveInvoiceStatus(inv) === 'PAID').length,
    [activeInvoices]
  );

  const totalBilled = useMemo(
    () => activeInvoices.reduce((sum, inv) => sum + inv.totalAmount, 0),
    [activeInvoices]
  );

  const totalCollected = useMemo(
    () => activeInvoices.reduce((sum, inv) => sum + inv.paidAmount, 0),
    [activeInvoices]
  );

  const totalOutstanding = useMemo(
    () => activeInvoices.reduce((sum, inv) => sum + inv.outstandingAmount, 0),
    [activeInvoices]
  );

  const overdueAmount = useMemo(
    () => overdueInvoices.reduce((sum, inv) => sum + inv.outstandingAmount, 0),
    [overdueInvoices]
  );

  const collectionRate =
    totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0;

  // 2. Invoice Aging & Collection Velocity
  const agingBuckets = useMemo(() => {
    let current = 0;
    let days31to60 = 0;
    let days61to90 = 0;
    let days90plus = 0;

    for (const inv of awaitingPaymentInvoices) {
      const daysPastDue = inv.dueDate ? getDaysBetween(inv.dueDate, todayStr) : 0;
      if (daysPastDue <= 30) {
        current += inv.outstandingAmount;
      } else if (daysPastDue <= 60) {
        days31to60 += inv.outstandingAmount;
      } else if (daysPastDue <= 90) {
        days61to90 += inv.outstandingAmount;
      } else {
        days90plus += inv.outstandingAmount;
      }
    }

    const total = current + days31to60 + days61to90 + days90plus;
    const pct = (val: number) =>
      total > 0 ? Number(((val / total) * 100).toFixed(1)) : 0;

    return [
      {
        label: 'Current (0–30 days)',
        amount: current,
        percent: pct(current),
        isOverdue: false,
      },
      {
        label: '31–60 days',
        amount: days31to60,
        percent: pct(days31to60),
        isOverdue: true,
      },
      {
        label: '61–90 days',
        amount: days61to90,
        percent: pct(days61to90),
        isOverdue: true,
      },
      {
        label: '90+ days',
        amount: days90plus,
        percent: pct(days90plus),
        isOverdue: true,
      },
    ];
  }, [awaitingPaymentInvoices, todayStr]);

  const onTimeCollectionRate = useMemo(() => {
    const paidList = activeInvoices.filter(
      (inv) => getEffectiveInvoiceStatus(inv) === 'PAID'
    );
    if (paidList.length === 0) return 0;

    let onTimeCount = 0;
    for (const inv of paidList) {
      const invPayments = invoicePayments.filter((p) => p.invoiceId === inv.id);
      if (invPayments.length === 0) {
        onTimeCount += 1;
        continue;
      }
      const latestPaymentDate = invPayments.reduce(
        (max, p) => (p.paymentDate > max ? p.paymentDate : max),
        ''
      );
      if (!inv.dueDate || !latestPaymentDate || latestPaymentDate <= inv.dueDate) {
        onTimeCount += 1;
      }
    }
    return Math.round((onTimeCount / paidList.length) * 100);
  }, [activeInvoices, invoicePayments]);

  const pendingFollowUps = useMemo(
    () => invoiceFollowUps.filter((f) => f.status === 'PENDING'),
    [invoiceFollowUps]
  );

  const pendingReminderClientsCount = useMemo(() => {
    const clients = new Set<string>();
    pendingFollowUps.forEach((f) => {
      if (f.clientName) clients.add(f.clientName.toLowerCase());
    });
    overdueInvoices.forEach((inv) => {
      if (inv.clientName) clients.add(inv.clientName.toLowerCase());
    });
    return clients.size;
  }, [pendingFollowUps, overdueInvoices]);

  // 3. Invoices Requiring Attention
  const attentionInvoices = useMemo(() => {
    return [...awaitingPaymentInvoices]
      .map((inv) => ({
        invoice: inv,
        daysOverdue: inv.dueDate ? Math.max(0, getDaysBetween(inv.dueDate, todayStr)) : 0,
        isOverdue: getEffectiveInvoiceStatus(inv) === 'OVERDUE',
      }))
      .sort((a, b) => {
        if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
        if (b.daysOverdue !== a.daysOverdue) return b.daysOverdue - a.daysOverdue;
        return b.invoice.outstandingAmount - a.invoice.outstandingAmount;
      })
      .slice(0, 2);
  }, [awaitingPaymentInvoices, todayStr]);

  // 4. Recent Invoices & Payments
  const recentInvoices = useMemo(
    () =>
      [...invoices]
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
        .slice(0, 6),
    [invoices]
  );

  const recentPayments = useMemo(
    () =>
      [...invoicePayments]
        .sort(
          (a, b) =>
            String(b.paymentDate || '').localeCompare(String(a.paymentDate || '')) ||
            String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
        )
        .slice(0, 6),
    [invoicePayments]
  );

  // 5. Client-wise Outstanding Receivables
  const clientReceivables = useMemo(() => {
    const map = new Map<
      string,
      {
        clientName: string;
        outstanding: number;
        overdueCount: number;
        pendingCount: number;
      }
    >();

    for (const inv of activeInvoices) {
      if (inv.status === 'DRAFT') continue;
      const key = inv.clientName.trim();
      const existing = map.get(key) || {
        clientName: key,
        outstanding: 0,
        overdueCount: 0,
        pendingCount: 0,
      };
      existing.outstanding += inv.outstandingAmount;
      if (inv.outstandingAmount > 0) {
        if (getEffectiveInvoiceStatus(inv) === 'OVERDUE') {
          existing.overdueCount += 1;
        } else {
          existing.pendingCount += 1;
        }
      }
      map.set(key, existing);
    }

    // Include active parties with ₹0.00 outstanding so active client list is informative
    for (const proj of projects) {
      if (proj.status !== 'ACTIVE') continue;
      const key = proj.projectName.trim();
      if (!map.has(key)) {
        map.set(key, {
          clientName: key,
          outstanding: 0,
          overdueCount: 0,
          pendingCount: 0,
        });
      }
    }

    return Array.from(map.values())
      .sort((a, b) => {
        if (b.outstanding !== a.outstanding) return b.outstanding - a.outstanding;
        if (b.overdueCount !== a.overdueCount) return b.overdueCount - a.overdueCount;
        return a.clientName.localeCompare(b.clientName);
      })
      .slice(0, 5);
  }, [activeInvoices, projects]);

  // 6. Recent Billing & Invoice Activity
  const billingActivities = useMemo(() => {
    const invoiceLogs = activities.filter(
      (a) =>
        a.taskId === 'SYSTEM' ||
        a.taskTitle === 'Invoice Management' ||
        /invoice|payment|tw-inv/i.test(a.action || '') ||
        /invoice|payment|tw-inv/i.test(a.taskTitle || '')
    );
    return (invoiceLogs.length > 0 ? invoiceLogs : activities).slice(0, 5);
  }, [activities]);

  const handleWhatsAppReminder = (inv: Invoice) => {
    const party = projects.find(
      (p) =>
        p.id === inv.projectId ||
        p.projectName.toLowerCase() === inv.clientName.toLowerCase()
    );
    const phone = formatWhatsAppPhone(
      inv.whatsappNumber || party?.whatsappNumber || inv.contactNumber || party?.contactNumber
    );
    if (!phone) {
      showToast(
        'No WhatsApp Number Saved',
        `Add a contact or WhatsApp number for "${inv.clientName}" to send a direct reminder.`,
        'warning'
      );
      navigateTo('/admin/invoices', { invoiceTab: 'followups' });
      return;
    }
    const msg = `Hello ${inv.clientName}, gentle reminder for Invoice ${inv.invoiceNumber} with an outstanding balance of ${formatINR(inv.outstandingAmount)} (Due: ${inv.dueDate}). Thank you.`;
    window.open(
      `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const handleRetrySync = async () => {
    setRetrying(true);
    await refreshDbStatus();
    setRetrying(false);
  };

  return (
    <div id="admin-dashboard-view" className="space-y-5 pb-16">
      {/* Error / Offline State Banner when DB is disconnected and no cached data */}
      {dbStatus === 'DISCONNECTED' && invoices.length === 0 && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-3 text-xs text-rose-800">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Unable to connect to the backend database. Showing local data if available.</span>
          </div>
          <button
            type="button"
            onClick={handleRetrySync}
            disabled={retrying}
            className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
            <span>{retrying ? 'Retrying...' : 'Retry'}</span>
          </button>
        </div>
      )}

      {/* Loading Skeleton when checking initial sync with no cached invoices */}
      {dbStatus === 'CHECKING' && invoices.length === 0 ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-32 rounded-2xl bg-white border border-slate-200/80 p-4 animate-pulse flex flex-col justify-between"
            >
              <div className="w-8 h-8 rounded-xl bg-slate-100" />
              <div className="space-y-2">
                <div className="h-5 w-24 rounded bg-slate-100" />
                <div className="h-3 w-20 rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* 1. Four Financial Summary Cards in One Horizontal Row */
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Card 1: Total Billed */}
          <div
            onClick={() => navigateTo('/admin/invoices', { invoiceTab: 'all' })}
            className="group p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs hover:shadow-md hover:border-blue-300 transition-all cursor-pointer flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <span className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center">
                <FileText className="w-4 h-4" />
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-blue-600 transition-colors" />
            </div>
            <div className="mt-3">
              <p className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight tabular-nums truncate">
                {formatINR(totalBilled)}
              </p>
              <p className="text-xs font-bold text-slate-700 mt-1">Total Billed</p>
              <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                {activeInvoices.length} {activeInvoices.length === 1 ? 'invoice' : 'invoices'} generated
              </p>
            </div>
          </div>

          {/* Card 2: Collected */}
          <div
            onClick={() => navigateTo('/admin/invoices', { invoiceTab: 'payments' })}
            className="group p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs hover:shadow-md hover:border-emerald-300 transition-all cursor-pointer flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <span className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center">
                <IndianRupee className="w-4 h-4" />
              </span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[10px] font-bold">
                {collectionRate}%
              </span>
            </div>
            <div className="mt-3">
              <p className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight tabular-nums truncate">
                {formatINR(totalCollected)}
              </p>
              <p className="text-xs font-bold text-slate-700 mt-1">Payments Received</p>
              <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                {paidInFullCount} paid in full
              </p>
            </div>
          </div>

          {/* Card 3: Outstanding / Receivables */}
          <div
            onClick={() => navigateTo('/admin/invoices', { invoiceTab: 'receivables' })}
            className="group p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs hover:shadow-md hover:border-amber-300 transition-all cursor-pointer flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <span className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-amber-600 transition-colors" />
            </div>
            <div className="mt-3">
              <p className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight tabular-nums truncate">
                {formatINR(totalOutstanding)}
              </p>
              <p className="text-xs font-bold text-slate-700 mt-1 truncate">
                Pending Payments
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                {awaitingPaymentInvoices.length} awaiting payment
              </p>
            </div>
          </div>

          {/* Card 4: Overdue Invoices */}
          <div
            onClick={() => navigateTo('/admin/invoices', { invoiceTab: 'receivables' })}
            className="group p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs hover:shadow-md hover:border-rose-300 transition-all cursor-pointer flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <span className="w-8 h-8 rounded-xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center">
                <AlertTriangle className="w-4 h-4" />
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-rose-600 transition-colors" />
            </div>
            <div className="mt-3">
              <p className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight tabular-nums truncate">
                {formatINR(overdueAmount)}
              </p>
              <p className="text-xs font-bold text-slate-700 mt-1">Overdue Invoices</p>
              <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                {overdueInvoices.length} {overdueInvoices.length === 1 ? 'invoice' : 'invoices'} past due
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 2. Middle Row: Invoice Aging & Collection Velocity + Invoices Requiring Attention */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Left: Invoice Aging & Collection Velocity */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Track Your Payments
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Payment timeline and collection progress for {currentMonthLabel}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="text-lg font-extrabold text-slate-900 tabular-nums">
                  {collectionRate}%
                </span>
                <span className="ml-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Received
                </span>
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              {agingBuckets.map((bucket) => (
                <div
                  key={bucket.label}
                  className="p-2.5 rounded-xl bg-slate-50/70 border border-slate-100"
                >
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-slate-700">{bucket.label}</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {formatINR(bucket.amount)}{' '}
                      <span
                        className={`font-semibold ${
                          bucket.isOverdue && bucket.amount > 0
                            ? 'text-rose-600'
                            : 'text-slate-400'
                        }`}
                      >
                        ({bucket.percent}%
                        {bucket.isOverdue && bucket.amount > 0 ? ' Overdue' : ''})
                      </span>
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-200/70 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        bucket.amount === 0
                          ? 'bg-slate-200'
                          : bucket.isOverdue
                          ? 'bg-rose-500'
                          : 'bg-blue-500'
                      }`}
                      style={{ width: `${bucket.percent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Bottom 3 mini summary boxes */}
          <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-3 gap-2.5">
            <div className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-100">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Payments Collected on Time
              </p>
              <p className="text-sm font-extrabold text-slate-900 mt-1 tabular-nums">
                {onTimeCollectionRate}%
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-100">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Clients to Follow Up
              </p>
              <p className="text-sm font-extrabold text-slate-900 mt-1 tabular-nums">
                {pendingReminderClientsCount}{' '}
                {pendingReminderClientsCount === 1 ? 'client' : 'clients'}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-100">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Under Review
              </p>
              <p className="text-sm font-extrabold text-slate-900 mt-1 tabular-nums">
                {draftInvoices.length}
              </p>
            </div>
          </div>
        </div>

        {/* Right: Invoices Requiring Attention */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertCircle className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Invoices That Need Your Attention
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Unpaid, past-due, and priority follow-ups at a glance
                  </p>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0 ${
                  overdueInvoices.length > 0
                    ? 'bg-rose-50 text-rose-700 border-rose-200/80'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                }`}
              >
                {overdueInvoices.length} Overdue Action{' '}
                {overdueInvoices.length === 1 ? 'Item' : 'Items'}
              </span>
            </div>

            <div className="mt-4 space-y-3">
              {attentionInvoices.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                  <p className="font-semibold text-slate-600">All invoices are settled</p>
                  <p className="text-[11px] mt-0.5">No overdue or unpaid invoices need action.</p>
                </div>
              ) : (
                attentionInvoices.map(({ invoice, daysOverdue, isOverdue }) => {
                  const isSevereOverdue = daysOverdue >= 30;
                  return (
                    <div
                      key={invoice.id}
                      className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/70 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              navigateTo('/admin/invoices', {
                                invoiceTab: 'details',
                                invoiceId: invoice.id,
                              })
                            }
                            className="text-xs font-bold text-slate-900 hover:text-blue-600 transition-colors text-left truncate block cursor-pointer"
                          >
                            {invoice.clientName} • {invoice.invoiceNumber}
                          </button>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {invoice.paidAmount > 0
                              ? 'Partial payment pending'
                              : '1 awaiting payment'}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-xs font-extrabold text-rose-600 tabular-nums">
                            {formatINR(invoice.outstandingAmount)}
                          </p>
                          <p
                            className={`text-[11px] font-semibold mt-0.5 ${
                              isOverdue ? 'text-rose-500' : 'text-amber-600'
                            }`}
                          >
                            {isOverdue
                              ? `${daysOverdue} ${daysOverdue === 1 ? 'day' : 'days'} overdue`
                              : `Due ${invoice.dueDate}`}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          isSevereOverdue
                            ? navigateTo('/admin/invoices', { invoiceTab: 'followups' })
                            : handleWhatsAppReminder(invoice)
                        }
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200/80 hover:border-blue-300 hover:bg-blue-50/40 text-xs font-semibold text-slate-700 flex items-center justify-between transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          {isSevereOverdue ? (
                            <Mail className="w-3.5 h-3.5 text-slate-500" />
                          ) : (
                            <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                          )}
                          <span>
                            {isSevereOverdue
                              ? 'Send Payment Reminder'
                              : 'Remind via WhatsApp'}
                          </span>
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => navigateTo('/admin/invoices', { invoiceTab: 'receivables' })}
              className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/80 text-xs font-semibold transition-colors cursor-pointer"
            >
              View all overdue ({overdueInvoices.length})
            </button>
            <button
              type="button"
              onClick={() => navigateTo('/admin/invoices', { invoiceTab: 'followups' })}
              className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 text-xs font-semibold transition-colors cursor-pointer"
            >
              Follow-up Queue ({pendingFollowUps.length})
            </button>
          </div>
        </div>
      </div>

      {/* 3. Bottom Section: Recent Invoices & Payment Activity (Left) + Client Receivables & Audit Log (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Recent Invoices & Payment Activity */}
        <div className="lg:col-span-7 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
            <span className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Your Recent Invoices
              </h3>
              <p className="text-[11px] text-slate-500">
                {invoices.length} invoices &amp; {invoicePayments.length} payments tracked across clients
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/60">
              <button
                type="button"
                onClick={() => setActivityTab('invoices')}
                className={`px-3 py-1 rounded-lg text-xs transition-all cursor-pointer ${
                  activityTab === 'invoices'
                    ? 'bg-white font-bold text-slate-900 shadow-2xs'
                    : 'font-semibold text-slate-600 hover:text-slate-900'
                }`}
              >
                All Invoices
              </button>
              <button
                type="button"
                onClick={() => setActivityTab('payments')}
                className={`px-3 py-1 rounded-lg text-xs transition-all cursor-pointer ${
                  activityTab === 'payments'
                    ? 'bg-white font-bold text-slate-900 shadow-2xs'
                    : 'font-semibold text-slate-600 hover:text-slate-900'
                }`}
              >
                Recent Payments
              </button>
            </div>

            <button
              type="button"
              onClick={() => navigateTo('/admin/invoices', { invoiceTab: 'all' })}
              className="text-xs font-bold text-blue-600 hover:text-blue-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>View All Invoices</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="mt-3 rounded-xl border border-slate-200/70 overflow-hidden">
            <div className="overflow-x-auto">
              {activityTab === 'invoices' ? (
                recentInvoices.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    No invoices generated yet. Click &ldquo;Create Invoice&rdquo; to get started.
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        <th className="py-2.5 px-3.5">Invoice #</th>
                        <th className="py-2.5 px-3.5">Client</th>
                        <th className="py-2.5 px-3.5">Due Date</th>
                        <th className="py-2.5 px-3.5 text-right">Amount</th>
                        <th className="py-2.5 px-3.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {recentInvoices.map((inv) => (
                        <tr
                          key={inv.id}
                          onClick={() =>
                            navigateTo('/admin/invoices', {
                              invoiceTab: 'details',
                              invoiceId: inv.id,
                            })
                          }
                          className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                        >
                          <td className="py-3 px-3.5 font-bold text-blue-600 whitespace-nowrap">
                            {inv.invoiceNumber}
                          </td>
                          <td className="py-3 px-3.5 font-medium text-slate-800 max-w-[180px] truncate">
                            {inv.clientName}
                          </td>
                          <td className="py-3 px-3.5 text-slate-500 whitespace-nowrap">
                            {inv.dueDate}
                          </td>
                          <td className="py-3 px-3.5 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatINR(inv.totalAmount)}
                          </td>
                          <td className="py-3 px-3.5 text-right whitespace-nowrap">
                            <InvoiceStatusBadge status={getEffectiveInvoiceStatus(inv)} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              ) : recentPayments.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  No payments recorded yet.
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      <th className="py-2.5 px-3.5">Invoice #</th>
                      <th className="py-2.5 px-3.5">Client</th>
                      <th className="py-2.5 px-3.5">Date</th>
                      <th className="py-2.5 px-3.5">Method</th>
                      <th className="py-2.5 px-3.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentPayments.map((pay) => (
                      <tr
                        key={pay.id}
                        onClick={() =>
                          navigateTo('/admin/invoices', {
                            invoiceTab: 'details',
                            invoiceId: pay.invoiceId,
                          })
                        }
                        className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-3.5 font-bold text-blue-600 whitespace-nowrap">
                          {pay.invoiceNumber}
                        </td>
                        <td className="py-3 px-3.5 font-medium text-slate-800 max-w-[160px] truncate">
                          {pay.clientName}
                        </td>
                        <td className="py-3 px-3.5 text-slate-500 whitespace-nowrap">
                          {pay.paymentDate}
                        </td>
                        <td className="py-3 px-3.5 text-slate-600 whitespace-nowrap">
                          {pay.paymentMethod.replace(/_/g, ' ')}
                        </td>
                        <td className="py-3 px-3.5 text-right font-bold text-emerald-600 tabular-nums whitespace-nowrap">
                          +{formatINR(pay.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>

        {/* Right: Client-wise Outstanding Receivables + Recent Billing & Invoice Activity */}
        <div className="lg:col-span-5 space-y-5">
          {/* Client-wise Outstanding Receivables */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
            <div className="flex items-center gap-2.5 pb-3.5 border-b border-slate-100">
              <span className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Outstanding Payments by Client
                </h3>
              </div>
            </div>

            <div className="mt-3 divide-y divide-slate-100">
              {clientReceivables.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  No client receivables recorded yet.
                </div>
              ) : (
                clientReceivables.map((c) => (
                  <div
                    key={c.clientName}
                    onClick={() => navigateTo('/admin/invoices', { invoiceTab: 'receivables' })}
                    className="py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 px-1.5 rounded-lg cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {c.clientName}
                      </p>
                      <div className="flex items-center gap-2 text-[11px] mt-0.5">
                        {c.overdueCount > 0 && (
                          <span className="text-rose-600 font-semibold">
                            {c.overdueCount} Overdue
                          </span>
                        )}
                        {c.pendingCount > 0 && (
                          <span className="text-blue-600 font-semibold">
                            {c.pendingCount} Pending
                          </span>
                        )}
                        {c.overdueCount === 0 && c.pendingCount === 0 && (
                          <span className="text-slate-400">Active client</span>
                        )}
                      </div>
                    </div>
                    <span className="text-xs font-extrabold text-slate-900 tabular-nums shrink-0">
                      {formatINR(c.outstanding)}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="mt-3 pt-2.5 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => navigateTo('/admin/projects')}
                className="text-xs font-bold text-blue-600 hover:text-blue-800 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>View All Parties</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Recent Billing & Invoice Activity */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                  <History className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Latest Account Activity
                  </h3>
                  <p className="text-[11px] text-slate-400">Recent updates</p>
                </div>
              </div>
            </div>

            <div className="mt-3 divide-y divide-slate-100">
              {billingActivities.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  No billing activity recorded yet.
                </div>
              ) : (
                billingActivities.map((act) => {
                  const badge = inferActivityBadge(act.action || '');
                  const dt = act.timestamp ? new Date(act.timestamp) : null;
                  const formattedTime =
                    dt && !Number.isNaN(dt.getTime())
                      ? `${dt.toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                        })}, ${dt.toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}`
                      : '';

                  return (
                    <div key={act.id} className="py-2.5 flex items-start gap-2.5">
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${
                          badge === 'Payment received'
                            ? 'bg-emerald-50 border-emerald-200/80 text-emerald-600'
                            : 'bg-blue-50 border-blue-200/80 text-blue-600'
                        }`}
                      >
                        {badge === 'Payment received' ? (
                          <IndianRupee className="w-3.5 h-3.5" />
                        ) : (
                          <FileText className="w-3.5 h-3.5" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1 text-xs">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-slate-900 truncate">
                            {act.userName || 'System'}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                            {badge}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 truncate mt-0.5">
                          {act.newValue || formatReadableActivityText(act.action)}
                        </p>
                        {formattedTime && (
                          <p className="text-[10px] text-slate-400 mt-0.5">{formattedTime}</p>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Floating Create Invoice Button */}
      <button
        type="button"
        id="btn-dashboard-create-invoice"
        onClick={() => navigateTo('/admin/invoices', { invoiceTab: 'create' })}
        className="fixed bottom-5 right-5 z-40 px-4 py-2.5 rounded-full bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-semibold text-xs shadow-lg shadow-blue-600/30 transition-all inline-flex items-center gap-1.5 cursor-pointer"
      >
        <Plus className="w-4 h-4 stroke-[2.5]" />
        <span>Create Invoice</span>
      </button>
    </div>
  );
};
