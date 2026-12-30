import React, { useState, useEffect } from 'react';
import { Invoice } from '../../types';
import { useApp } from '../../context/AppContext';
import { isSupabaseConfigured } from '../../services/supabaseClient';
import { invoiceApi } from '../../services/invoiceApi';
import { storageService } from '../../services/storageService';
import { InvoiceDashboardView, InvoiceTab } from './InvoiceDashboardView';
import { AllInvoicesView } from './AllInvoicesView';
import { CreateInvoiceView } from './CreateInvoiceView';
import { InvoiceDetailsView } from './InvoiceDetailsView';
import { PaymentManagementView } from './PaymentManagementView';
import { ReceivablePaymentsView } from './ReceivablePaymentsView';
import { PaymentFollowUpsView } from './PaymentFollowUpsView';
import { InvoiceReportsView } from './InvoiceReportsView';
import { InvoiceSettingsView } from './InvoiceSettingsView';
import { RecordPaymentModal } from './RecordPaymentModal';
import {
  LayoutDashboard,
  FileText,
  Plus,
  Wallet,
  CalendarClock,
  BarChart3,
  Settings,
  IndianRupee,
  Lock,
} from 'lucide-react';

export const InvoiceManagementView: React.FC = () => {
  const { invoices, currentUser, showToast, taskFilterState, setTaskFilterState } = useApp();
  const [unlockPin, setUnlockPin] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [tokenReady, setTokenReady] = useState(() => invoiceApi.hasValidToken());

  const needsReauth =
    isSupabaseConfigured && currentUser?.role === 'ADMIN' && !tokenReady && !invoiceApi.hasValidToken();

  const handleUnlockInvoiceSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !unlockPin.trim()) return;
    setUnlocking(true);
    const ok = await invoiceApi.authenticate(currentUser.id, unlockPin.trim());
    setUnlocking(false);
    if (ok) {
      setUnlockPin('');
      setTokenReady(true);
      await storageService.syncWithSupabase();
      showToast('Invoice Sync Unlocked', 'Cloud invoice synchronization is now active.', 'success');
    } else {
      showToast('Verification Failed', 'Invalid PIN or too many failed attempts.', 'error');
    }
  };

  const [activeTab, setActiveTab] = useState<InvoiceTab>('dashboard');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);

  const [paymentModalInvoice, setPaymentModalInvoice] = useState<Invoice | null>(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);

  const [followUpModalInvoice, setFollowUpModalInvoice] = useState<Invoice | null>(null);
  const [isFollowUpModalOpen, setIsFollowUpModalOpen] = useState(false);

  useEffect(() => {
    const requestedTab = taskFilterState?.invoiceTab as InvoiceTab | undefined;
    const requestedInvoiceId = taskFilterState?.invoiceId as string | undefined;
    if (requestedTab || requestedInvoiceId) {
      if (requestedInvoiceId) {
        setSelectedInvoiceId(requestedInvoiceId);
      }
      if (requestedTab) {
        setActiveTab(requestedTab);
      }
      setTaskFilterState((prev: any) => {
        const next = { ...prev };
        delete next.invoiceTab;
        delete next.invoiceId;
        return next;
      });
    }
  }, [taskFilterState?.invoiceTab, taskFilterState?.invoiceId, setTaskFilterState]);

  const selectedInvoice =
    invoices.find((inv) => inv.id === selectedInvoiceId) || null;

  const handleViewInvoice = (inv: Invoice) => {
    setSelectedInvoiceId(inv.id);
    setActiveTab('details');
  };

  const handleOpenCreate = () => {
    setEditingInvoice(null);
    setActiveTab('create');
  };

  useEffect(() => {
    const onOpenCreate = () => {
      setEditingInvoice(null);
      setActiveTab('create');
    };
    const onAddItemOrOpen = () => {
      if (activeTab === 'create') {
        window.dispatchEvent(new CustomEvent('taxworldd:add-invoice-item'));
      } else {
        setEditingInvoice(null);
        setActiveTab('create');
      }
    };
    window.addEventListener('taxworldd:open-create-invoice', onOpenCreate);
    window.addEventListener('taxworldd:add-invoice-item-or-open', onAddItemOrOpen);
    return () => {
      window.removeEventListener('taxworldd:open-create-invoice', onOpenCreate);
      window.removeEventListener('taxworldd:add-invoice-item-or-open', onAddItemOrOpen);
    };
  }, [activeTab]);

  const handleOpenEdit = (inv: Invoice) => {
    setEditingInvoice(inv);
    setActiveTab('create');
  };

  const handleOpenRecordPayment = (inv: Invoice | null) => {
    setPaymentModalInvoice(inv);
    setIsPaymentModalOpen(true);
  };

  const handleOpenScheduleFollowUp = (inv: Invoice | null) => {
    setFollowUpModalInvoice(inv);
    setIsFollowUpModalOpen(true);
    if (activeTab !== 'followups') {
      setActiveTab('followups');
    }
  };

  const navTabs: { id: InvoiceTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'all', label: 'All Invoices', icon: FileText },
    { id: 'receivables', label: 'Receivables', icon: IndianRupee },
    { id: 'payments', label: 'Payments', icon: Wallet },
    { id: 'followups', label: 'Follow-ups', icon: CalendarClock },
    { id: 'reports', label: 'Reports', icon: BarChart3 },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="space-y-4 pb-20 sm:pb-6">
      {needsReauth && (
        <form
          onSubmit={handleUnlockInvoiceSession}
          className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-center gap-2.5 text-amber-900">
            <div className="w-8 h-8 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4 text-amber-700" />
            </div>
            <div>
              <p className="font-bold">Re-verify PIN to Sync Cloud Invoices</p>
              <p className="text-[11px] text-amber-800">
                Your browser session was restored from local storage. Enter your Admin PIN to unlock cloud invoice access.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <input
              type="password"
              inputMode="numeric"
              placeholder="Enter Admin PIN"
              value={unlockPin}
              onChange={(e) => setUnlockPin(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-amber-300 bg-white text-xs w-36 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20"
            />
            <button
              type="submit"
              disabled={unlocking || !unlockPin.trim()}
              className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold whitespace-nowrap cursor-pointer"
            >
              {unlocking ? 'Verifying...' : 'Unlock Sync'}
            </button>
          </div>
        </form>
      )}
      {/* Sub-navigation Tabs Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 border-b border-slate-200/80 pb-2.5">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100/90 border border-slate-200/60 overflow-x-auto no-scrollbar sm:flex-wrap">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive =
              activeTab === tab.id ||
              (tab.id === 'all' && activeTab === 'details');
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  isActive
                    ? 'font-bold bg-white text-blue-700 shadow-xs'
                    : 'font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-blue-600' : 'text-slate-500'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {activeTab !== 'create' && (
          <button
            type="button"
            onClick={handleOpenCreate}
            className="w-full sm:w-auto justify-center px-3.5 py-2 sm:py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-semibold text-xs shadow-xs transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Create Invoice</span>
          </button>
        )}
      </div>

      {/* Active Sub-page */}
      {activeTab === 'dashboard' && (
        <InvoiceDashboardView
          onNavigateTab={setActiveTab}
          onViewInvoice={handleViewInvoice}
          onCreateInvoice={handleOpenCreate}
          onRecordPayment={() => handleOpenRecordPayment(null)}
        />
      )}

      {activeTab === 'all' && (
        <AllInvoicesView
          onCreateInvoice={handleOpenCreate}
          onViewInvoice={handleViewInvoice}
          onEditInvoice={handleOpenEdit}
          onRecordPayment={handleOpenRecordPayment}
        />
      )}

      {activeTab === 'create' && (
        <CreateInvoiceView
          editingInvoice={editingInvoice}
          onCancel={() => {
            setEditingInvoice(null);
            setActiveTab(selectedInvoice ? 'details' : 'all');
          }}
          onSaved={(saved) => {
            setEditingInvoice(null);
            setSelectedInvoiceId(saved.id);
            setActiveTab('details');
          }}
        />
      )}

      {activeTab === 'details' && selectedInvoice && (
        <InvoiceDetailsView
          invoice={selectedInvoice}
          onBack={() => setActiveTab('all')}
          onEdit={handleOpenEdit}
          onRecordPayment={handleOpenRecordPayment}
          onScheduleFollowUp={handleOpenScheduleFollowUp}
        />
      )}

      {activeTab === 'details' && !selectedInvoice && (
        <AllInvoicesView
          onCreateInvoice={handleOpenCreate}
          onViewInvoice={handleViewInvoice}
          onEditInvoice={handleOpenEdit}
          onRecordPayment={handleOpenRecordPayment}
        />
      )}

      {activeTab === 'receivables' && (
        <ReceivablePaymentsView
          onRecordPayment={handleOpenRecordPayment}
          onScheduleFollowUp={handleOpenScheduleFollowUp}
          onViewInvoice={handleViewInvoice}
        />
      )}

      {activeTab === 'payments' && (
        <PaymentManagementView
          onOpenRecordPayment={handleOpenRecordPayment}
          onViewInvoice={handleViewInvoice}
        />
      )}

      {activeTab === 'followups' && (
        <PaymentFollowUpsView
          preselectedInvoice={followUpModalInvoice}
          isScheduleModalOpen={isFollowUpModalOpen}
          onOpenScheduleModal={(inv) => {
            setFollowUpModalInvoice(inv);
            setIsFollowUpModalOpen(true);
          }}
          onCloseScheduleModal={() => {
            setIsFollowUpModalOpen(false);
            setFollowUpModalInvoice(null);
          }}
          onViewInvoice={handleViewInvoice}
        />
      )}

      {activeTab === 'reports' && <InvoiceReportsView />}

      {activeTab === 'settings' && <InvoiceSettingsView />}

      {/* Global Record Payment Modal */}
      <RecordPaymentModal
        invoice={paymentModalInvoice}
        isOpen={isPaymentModalOpen}
        onClose={() => {
          setIsPaymentModalOpen(false);
          setPaymentModalInvoice(null);
        }}
      />
    </div>
  );
};

