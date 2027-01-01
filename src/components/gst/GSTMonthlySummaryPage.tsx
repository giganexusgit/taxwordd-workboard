import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useApp } from '../../context/AppContext';
import {
  GSTMonthlySummaryRecord,
  GSTMonthlySummaryFilter,
  GSTAmendmentRecord,
  GSTRemarkRecord,
  GSTAuditLogRecord,
  GSTPortalCredential,
} from '../../types/gst';
import { gstMonthlySummaryService } from '../../services/gstMonthlySummaryService';
import { GSTMonthlySummaryHeader } from './GSTMonthlySummaryHeader';
import { GSTMonthlySummaryStats } from './GSTMonthlySummaryStats';
import { GSTMonthlySummaryFilters } from './GSTMonthlySummaryFilters';
import { GSTMonthlySummaryTable } from './GSTMonthlySummaryTable';
import { GSTMonthlySummaryForm } from './GSTMonthlySummaryForm';
import { GSTMonthlySummaryDrawer } from './GSTMonthlySummaryDrawer';
import { GSTPortalCredentials } from './GSTPortalCredentials';

const DEFAULT_FILTERS: GSTMonthlySummaryFilter = {
  search: '',
  gstr1Status: 'ALL',
  gstr2bStatus: 'ALL',
  gstr2aStatus: 'ALL',
  gstr3bStatus: 'ALL',
  employeeId: 'ALL',
  tdsOrF7: 'ALL',
};

export const GSTMonthlySummaryPage: React.FC = () => {
  const { currentUser, users, projects, showToast } = useApp();

  const now = new Date();
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const reportingMonth = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;

  const [records, setRecords] = useState<GSTMonthlySummaryRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasGstSession, setHasGstSession] = useState(() => gstMonthlySummaryService.hasSession());
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [filters, setFilters] = useState<GSTMonthlySummaryFilter>(DEFAULT_FILTERS);

  // Modals & Drawer
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<GSTMonthlySummaryRecord | null>(null);
  const [selectedRecord, setSelectedRecord] = useState<GSTMonthlySummaryRecord | null>(null);
  const [isCredentialsOpen, setIsCredentialsOpen] = useState(false);

  // Drawer sub-records
  const [amendments, setAmendments] = useState<GSTAmendmentRecord[]>([]);
  const [remarks, setRemarks] = useState<GSTRemarkRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<GSTAuditLogRecord[]>([]);
  const [credentials, setCredentials] = useState<GSTPortalCredential[]>([]);

  const loadSummaries = useCallback(async () => {
    if (!gstMonthlySummaryService.hasSession()) {
      setHasGstSession(false);
      return;
    }
    setIsLoading(true);
    try {
      const data = await gstMonthlySummaryService.fetchSummaries(reportingMonth);
      setRecords(data);
    } catch (err: any) {
      showToast('GST Load Error', err?.message || 'Unable to load GST summaries', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [reportingMonth, showToast]);

  useEffect(() => {
    loadSummaries();
  }, [loadSummaries]);

  const loadDrawerDetails = useCallback(async (summaryId: string) => {
    try {
      const hist = await gstMonthlySummaryService.fetchHistoryAndAudit(summaryId);
      setAmendments(hist.amendments);
      setRemarks(hist.remarks);
      setAuditLogs(hist.auditLogs);
    } catch (err: any) {
      showToast('History Load Error', err?.message || 'Unable to load GST history', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    if (selectedRecord) {
      loadDrawerDetails(selectedRecord.id);
    }
  }, [selectedRecord, loadDrawerDetails]);

  const loadCredentials = useCallback(async () => {
    const creds = await gstMonthlySummaryService.fetchCredentials();
    setCredentials(creds);
  }, []);

  useEffect(() => {
    if (isCredentialsOpen) {
      loadCredentials();
    }
  }, [isCredentialsOpen, loadCredentials]);

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (filters.search.trim()) {
        const q = filters.search.toLowerCase();
        const hit =
          r.clientName.toLowerCase().includes(q) ||
          r.gstin.toLowerCase().includes(q) ||
          (r.tradeName && r.tradeName.toLowerCase().includes(q));
        if (!hit) return false;
      }
      if (filters.gstr1Status !== 'ALL' && r.gstr1Status !== filters.gstr1Status) return false;
      if (filters.gstr2bStatus !== 'ALL' && r.gstr2bStatus !== filters.gstr2bStatus) return false;
      if (filters.gstr2aStatus !== 'ALL' && r.gstr2aStatus !== filters.gstr2aStatus) return false;
      if (filters.gstr3bStatus !== 'ALL' && r.gstr3bStatus !== filters.gstr3bStatus) return false;
      if (filters.employeeId !== 'ALL' && r.assignedEmployeeId !== filters.employeeId) return false;
      if (filters.tdsOrF7 === 'TDS' && !r.tdsApplicable) return false;
      if (filters.tdsOrF7 === 'F7' && !r.f7Applicable) return false;
      if (filters.tdsOrF7 === 'BOTH' && !(r.tdsApplicable && r.f7Applicable)) return false;
      if (filters.tdsOrF7 === 'NONE' && (r.tdsApplicable || r.f7Applicable)) return false;
      return true;
    });
  }, [records, filters]);

  if (!currentUser) return null;

  const handleSaveSummary = async (
    payload: Omit<
      GSTMonthlySummaryRecord,
      'id' | 'version' | 'createdAt' | 'updatedAt' | 'lastUpdatedById' | 'lastUpdatedByName'
    > & { id?: string; amendmentReason?: string }
  ) => {
    const res = await gstMonthlySummaryService.saveSummary(payload, currentUser);
    if (!res.success || !res.record) {
      showToast('Unable to Save GST Summary', res.message, 'error');
      throw new Error(res.message);
    }
    await loadSummaries();
    if (selectedRecord && selectedRecord.id === res.record.id) {
      setSelectedRecord(res.record);
      await loadDrawerDetails(res.record.id);
    }
    showToast('GST Summary Saved', res.message, 'success');
  };

  const handleDeleteSummary = async (record: GSTMonthlySummaryRecord) => {
    await gstMonthlySummaryService.archiveSummary(record, currentUser);
    if (selectedRecord?.id === record.id) setSelectedRecord(null);
    await loadSummaries();
    showToast('Record Archived', `Archived ${record.clientName} (${record.reportingMonth}); historical logs preserved`, 'info');
  };

  const handleExportCsv = () => {
    const headers = [
      'Client Name',
      'GSTIN',
      'Period',
      'GSTR-1',
      'GSTR-2B',
      'GSTR-2A',
      'GSTR-3B',
      'Taxable Value',
      'CGST',
      'SGST',
      'IGST',
      'Late Fees',
      'TDS Applicable',
      'TDS Amount',
      'F7 Applicable',
      'Assigned Employee',
      'Last Updated By',
    ];
    const rows = filteredRecords.map((r) => [
      `"${r.clientName.replace(/"/g, '""')}"`,
      r.gstin,
      r.reportingMonth,
      r.gstr1Status,
      r.gstr2bStatus,
      r.gstr2aStatus,
      r.gstr3bStatus,
      r.taxableValue,
      r.cgst,
      r.sgst,
      r.igst,
      r.lateFees,
      r.tdsApplicable ? 'Yes' : 'No',
      r.tdsAmount,
      r.f7Applicable ? 'Yes' : 'No',
      `"${r.assignedEmployeeName}"`,
      `"${r.lastUpdatedByName}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gst-monthly-summary-${reportingMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('CSV Exported', `Downloaded GST summary for ${reportingMonth}`, 'success');
  };

  const handleUnlockGst = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinInput.trim()) return;
    setUnlocking(true);
    setPinError('');
    try {
      const res = await gstMonthlySummaryService.authenticateSession(currentUser.id, pinInput.trim());
      if (res.success) {
        setHasGstSession(true);
        setPinInput('');
        await loadSummaries();
      } else {
        setPinError(res.message || 'PIN verification failed');
      }
    } finally {
      setUnlocking(false);
    }
  };

  if (!hasGstSession) {
    return (
      <div className="max-w-md mx-auto mt-10 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Verify PIN for GST Workspace</h2>
          <p className="text-xs text-slate-500 mt-1">
            GST Monthly Summary &amp; Portal Credentials require a signed server-side session token. Enter your PIN for <strong>{currentUser.name}</strong>.
          </p>
        </div>
        <form onSubmit={handleUnlockGst} className="space-y-3">
          <input
            type="password"
            required
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="Enter Security PIN"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />
          {pinError && <p className="text-xs text-rose-600 font-medium">{pinError}</p>}
          <button
            type="submit"
            disabled={unlocking}
            className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
          >
            {unlocking ? 'Verifying...' : 'Unlock GST Monthly Summary'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <GSTMonthlySummaryHeader
        selectedMonth={selectedMonth}
        selectedYear={selectedYear}
        onChangeMonth={setSelectedMonth}
        onChangeYear={setSelectedYear}
        onAddSummary={() => {
          setEditingRecord(null);
          setIsFormOpen(true);
        }}
        onOpenCredentials={() => setIsCredentialsOpen(true)}
        onExportCsv={handleExportCsv}
        onRefresh={loadSummaries}
        isLoading={isLoading}
        totalCount={filteredRecords.length}
      />

      <GSTMonthlySummaryStats records={filteredRecords} />

      <GSTMonthlySummaryFilters
        filters={filters}
        onChange={setFilters}
        onReset={() => setFilters(DEFAULT_FILTERS)}
        users={users}
      />

      <GSTMonthlySummaryTable
        records={filteredRecords}
        onSelectRecord={(rec) => setSelectedRecord(rec)}
        onEditRecord={(rec) => {
          setEditingRecord(rec);
          setIsFormOpen(true);
        }}
        onDeleteRecord={handleDeleteSummary}
        onAddNew={() => {
          setEditingRecord(null);
          setIsFormOpen(true);
        }}
      />

      <GSTMonthlySummaryForm
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingRecord(null);
        }}
        initialRecord={editingRecord}
        selectedMonth={selectedMonth}
        selectedYear={selectedYear}
        projects={projects}
        users={users}
        currentUser={currentUser}
        onSave={handleSaveSummary}
      />

      <GSTMonthlySummaryDrawer
        record={selectedRecord}
        onClose={() => setSelectedRecord(null)}
        onEdit={(rec) => {
          setEditingRecord(rec);
          setIsFormOpen(true);
        }}
        amendments={amendments}
        remarks={remarks}
        auditLogs={auditLogs}
        onAddAmendment={async (data) => {
          if (!selectedRecord) return;
          await gstMonthlySummaryService.addAmendment(
            { ...data, summaryId: selectedRecord.id },
            currentUser
          );
          await loadDrawerDetails(selectedRecord.id);
          showToast('Amendment Logged', 'Recorded amendment in version history', 'success');
        }}
        onAddRemark={async (data) => {
          if (!selectedRecord) return;
          await gstMonthlySummaryService.addRemark(
            { ...data, summaryId: selectedRecord.id },
            currentUser
          );
          await loadSummaries();
          await loadDrawerDetails(selectedRecord.id);
          showToast('Remark Added', 'Saved remark to version history', 'success');
        }}
      />

      <GSTPortalCredentials
        isOpen={isCredentialsOpen}
        onClose={() => setIsCredentialsOpen(false)}
        credentials={credentials}
        projects={projects}
        onSave={async (input) => {
          await gstMonthlySummaryService.saveCredential(input, currentUser);
          await loadCredentials();
          showToast('Credential Saved', `Saved GST portal credentials for ${input.clientName}`, 'success');
        }}
        onRevealCredential={async (credentialId) => {
          return await gstMonthlySummaryService.revealCredential(credentialId);
        }}
        onNotify={(msg) => showToast('Portal Vault', msg, 'info')}
      />
    </div>
  );
};
