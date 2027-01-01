import React, { useState, useEffect } from 'react';
import { GSTMonthlySummaryRecord, GSTReturnStatus } from '../../types/gst';
import { Project, User } from '../../types';
import { lookupGstinDetails, sanitizeGstinInput } from '../../services/gstService';
import { X, Search, Sparkles } from 'lucide-react';

interface GSTMonthlySummaryFormProps {
  isOpen: boolean;
  onClose: () => void;
  initialRecord: GSTMonthlySummaryRecord | null;
  selectedMonth: number;
  selectedYear: number;
  projects: Project[];
  users: User[];
  currentUser: User;
  onSave: (
    payload: Omit<
      GSTMonthlySummaryRecord,
      'id' | 'version' | 'createdAt' | 'updatedAt' | 'lastUpdatedById' | 'lastUpdatedByName'
    > & { id?: string; amendmentReason?: string }
  ) => Promise<void>;
}

const RETURN_STATUSES: Array<{ value: GSTReturnStatus; label: string }> = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'FILED', label: 'Filed' },
  { value: 'AMENDED', label: 'Amended' },
  { value: 'NOT_APPLICABLE', label: 'Not Applicable' },
];

const MAX_NUMERIC_14_2 = 999999999999.99;
const DECIMAL_2_REGEX = /^\d+(\.\d{1,2})?$/;

function validateMonetaryInput(raw: string | number, label: string): { ok: true; value: number } | { ok: false; error: string } {
  const str = String(raw ?? '').trim();
  if (str === '') return { ok: true, value: 0 };
  if (str.startsWith('-')) {
    return { ok: false, error: `${label} cannot be negative.` };
  }
  if (!DECIMAL_2_REGEX.test(str)) {
    return { ok: false, error: `${label} must be a valid number with at most 2 decimal places.` };
  }
  const num = Number(str);
  if (!Number.isFinite(num) || num > MAX_NUMERIC_14_2) {
    return { ok: false, error: `${label} exceeds maximum NUMERIC(14,2) precision (999,999,999,999.99).` };
  }
  return { ok: true, value: num };
}

export const GSTMonthlySummaryForm: React.FC<GSTMonthlySummaryFormProps> = ({
  isOpen,
  onClose,
  initialRecord,
  selectedMonth,
  selectedYear,
  projects,
  users,
  currentUser,
  onSave,
}) => {
  const reportingMonthStr = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
  const activeUsers = users.filter((u) => u.active);

  const [clientId, setClientId] = useState('');
  const [clientName, setClientName] = useState('');
  const [gstin, setGstin] = useState('');
  const [tradeName, setTradeName] = useState('');
  const [stateName, setStateName] = useState('');
  const [lookupStatus, setLookupStatus] = useState('');

  const [gstr1Status, setGstr1Status] = useState<GSTReturnStatus>('PENDING');
  const [gstr1FiledDate, setGstr1FiledDate] = useState('');
  const [gstr1Arn, setGstr1Arn] = useState('');

  const [gstr2bStatus, setGstr2bStatus] = useState<GSTReturnStatus>('PENDING');
  const [gstr2bReconciledDate, setGstr2bReconciledDate] = useState('');
  const [gstr2bItcAmount, setGstr2bItcAmount] = useState<number>(0);

  const [gstr2aStatus, setGstr2aStatus] = useState<GSTReturnStatus>('PENDING');
  const [gstr2aReviewedDate, setGstr2aReviewedDate] = useState('');

  const [gstr3bStatus, setGstr3bStatus] = useState<GSTReturnStatus>('PENDING');
  const [gstr3bFiledDate, setGstr3bFiledDate] = useState('');
  const [gstr3bArn, setGstr3bArn] = useState('');

  const [salesTaxable, setSalesTaxable] = useState<string>('0');
  const [purchaseTaxable, setPurchaseTaxable] = useState<string>('0');
  const [taxableValue, setTaxableValue] = useState<number>(0);
  const [cgst, setCgst] = useState<number>(0);
  const [sgst, setSgst] = useState<number>(0);
  const [igst, setIgst] = useState<number>(0);
  const [cess, setCess] = useState<number>(0);
  const [lateFees, setLateFees] = useState<number>(0);
  const [interest, setInterest] = useState<number>(0);
  const [itcClaimed, setItcClaimed] = useState<number>(0);
  const [validationError, setValidationError] = useState<string>('');

  const [tdsApplicable, setTdsApplicable] = useState(false);
  const [tdsAmount, setTdsAmount] = useState<number>(0);
  const [f7Applicable, setF7Applicable] = useState(false);
  const [f7Remarks, setF7Remarks] = useState('');

  const [assignedEmployeeId, setAssignedEmployeeId] = useState(currentUser.id);
  const [currentRemark, setCurrentRemark] = useState('');
  const [amendmentReason, setAmendmentReason] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setLookupStatus('');
    setAmendmentReason('');
    setValidationError('');
    if (initialRecord) {
      setClientId(initialRecord.clientId || '');
      setClientName(initialRecord.clientName);
      setGstin(initialRecord.gstin);
      setTradeName(initialRecord.tradeName || '');
      setStateName(initialRecord.state || '');
      setGstr1Status(initialRecord.gstr1Status);
      setGstr1FiledDate(initialRecord.gstr1FiledDate || '');
      setGstr1Arn(initialRecord.gstr1Arn || '');
      setGstr2bStatus(initialRecord.gstr2bStatus);
      setGstr2bReconciledDate(initialRecord.gstr2bReconciledDate || '');
      setGstr2bItcAmount(initialRecord.gstr2bItcAmount || 0);
      setGstr2aStatus(initialRecord.gstr2aStatus);
      setGstr2aReviewedDate(initialRecord.gstr2aReviewedDate || '');
      setGstr3bStatus(initialRecord.gstr3bStatus);
      setGstr3bFiledDate(initialRecord.gstr3bFiledDate || '');
      setGstr3bArn(initialRecord.gstr3bArn || '');
      const existingSales =
        initialRecord.gstr3bSummary?.salesTaxable !== undefined
          ? initialRecord.gstr3bSummary.salesTaxable
          : initialRecord.taxableValue ?? 0;
      const existingPurchase =
        initialRecord.gstr3bSummary?.purchaseTaxable !== undefined
          ? initialRecord.gstr3bSummary.purchaseTaxable
          : 0;
      setSalesTaxable(String(existingSales));
      setPurchaseTaxable(String(existingPurchase));
      setTaxableValue(initialRecord.taxableValue || 0);
      setCgst(initialRecord.cgst || 0);
      setSgst(initialRecord.sgst || 0);
      setIgst(initialRecord.igst || 0);
      setCess(initialRecord.cess || 0);
      setLateFees(initialRecord.lateFees || 0);
      setInterest(initialRecord.interest || 0);
      setItcClaimed(initialRecord.itcClaimed || 0);
      setTdsApplicable(initialRecord.tdsApplicable);
      setTdsAmount(initialRecord.tdsAmount || 0);
      setF7Applicable(initialRecord.f7Applicable);
      setF7Remarks(initialRecord.f7Remarks || '');
      setAssignedEmployeeId(initialRecord.assignedEmployeeId || currentUser.id);
      setCurrentRemark(initialRecord.currentRemark || '');
    } else {
      setClientId('');
      setClientName('');
      setGstin('');
      setTradeName('');
      setStateName('');
      setGstr1Status('PENDING');
      setGstr1FiledDate('');
      setGstr1Arn('');
      setGstr2bStatus('PENDING');
      setGstr2bReconciledDate('');
      setGstr2bItcAmount(0);
      setGstr2aStatus('PENDING');
      setGstr2aReviewedDate('');
      setGstr3bStatus('PENDING');
      setGstr3bFiledDate('');
      setGstr3bArn('');
      setSalesTaxable('0');
      setPurchaseTaxable('0');
      setTaxableValue(0);
      setCgst(0);
      setSgst(0);
      setIgst(0);
      setCess(0);
      setLateFees(0);
      setInterest(0);
      setItcClaimed(0);
      setTdsApplicable(false);
      setTdsAmount(0);
      setF7Applicable(false);
      setF7Remarks('');
      setAssignedEmployeeId(currentUser.id);
      setCurrentRemark('');
    }
  }, [isOpen, initialRecord, currentUser.id]);

  if (!isOpen) return null;

  const handleSelectParty = (pid: string) => {
    setClientId(pid);
    const party = projects.find((p) => p.id === pid);
    if (party) {
      setClientName(party.clientName || party.companyName || party.projectName);
      if (party.gstin) setGstin(sanitizeGstinInput(party.gstin));
      if (party.state) setStateName(party.state);
      if (party.companyName) setTradeName(party.companyName);
    }
  };

  const handleLookupGstin = async () => {
    if (!gstin.trim()) return;
    setLookupStatus('Looking up GSTIN...');
    const res = await lookupGstinDetails(gstin);
    if (res.ok) {
      if (res.legalName && !clientName) setClientName(res.legalName);
      if (res.tradeName) setTradeName(res.tradeName);
      if (res.state) setStateName(res.state);
      setLookupStatus(res.message);
    } else {
      setLookupStatus(res.message);
    }
  };

  const netTaxPayable = Math.round(
    Math.max(
      0,
      (cgst || 0) + (sgst || 0) + (igst || 0) + (cess || 0) + (lateFees || 0) + (interest || 0) - (itcClaimed || 0)
    ) * 100
  ) / 100;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError('');
    if (!clientName.trim() || !gstin.trim()) return;

    const salesCheck = validateMonetaryInput(salesTaxable, 'Sales Taxable (GSTR-3B)');
    if (salesCheck.ok === false) {
      setValidationError(salesCheck.error);
      return;
    }
    const purchaseCheck = validateMonetaryInput(purchaseTaxable, 'Purchase Taxable (GSTR-3B)');
    if (purchaseCheck.ok === false) {
      setValidationError(purchaseCheck.error);
      return;
    }
    const monetaryChecks = [
      validateMonetaryInput(cgst, 'CGST'),
      validateMonetaryInput(sgst, 'SGST'),
      validateMonetaryInput(igst, 'IGST'),
      validateMonetaryInput(lateFees, 'Late Fees'),
    ];
    for (const chk of monetaryChecks) {
      if (chk.ok === false) {
        setValidationError(chk.error);
        return;
      }
    }

    const assignedUser = activeUsers.find((u) => u.id === assignedEmployeeId) || currentUser;
    setSaving(true);
    try {
      await onSave({
        id: initialRecord?.id,
        clientId: clientId || undefined,
        clientName: clientName.trim(),
        gstin: sanitizeGstinInput(gstin),
        tradeName: tradeName.trim() || undefined,
        state: stateName.trim() || undefined,
        reportingMonth: initialRecord?.reportingMonth || reportingMonthStr,
        reportingYear: initialRecord?.reportingYear || selectedYear,
        monthNumber: initialRecord?.monthNumber || selectedMonth,
        gstr1Status,
        gstr1FiledDate: gstr1FiledDate || undefined,
        gstr1Arn: gstr1Arn.trim() || undefined,
        gstr2bStatus,
        gstr2bReconciledDate: gstr2bReconciledDate || undefined,
        gstr2bItcAmount: Number(gstr2bItcAmount) || 0,
        gstr2aStatus,
        gstr2aReviewedDate: gstr2aReviewedDate || undefined,
        gstr3bStatus,
        gstr3bFiledDate: gstr3bFiledDate || undefined,
        gstr3bArn: gstr3bArn.trim() || undefined,
        gstr3bSummary: {
          salesTaxable: salesCheck.value,
          purchaseTaxable: purchaseCheck.value,
          totalTaxPayable: netTaxPayable,
        },
        taxableValue: salesCheck.value || Number(taxableValue) || 0,
        cgst: Number(cgst) || 0,
        sgst: Number(sgst) || 0,
        igst: Number(igst) || 0,
        cess: Number(cess) || 0,
        lateFees: Number(lateFees) || 0,
        interest: Number(interest) || 0,
        itcClaimed: Number(itcClaimed) || 0,
        netTaxPayable,
        tdsApplicable,
        tdsAmount: tdsApplicable ? Number(tdsAmount) || 0 : 0,
        f7Applicable,
        f7Remarks: f7Applicable ? f7Remarks.trim() || undefined : undefined,
        assignedEmployeeId: assignedUser.id,
        assignedEmployeeName: assignedUser.name,
        currentRemark: currentRemark.trim() || undefined,
        amendmentReason: amendmentReason.trim() || undefined,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {initialRecord ? 'Update GST Monthly Summary' : 'Add GST Monthly Summary'}
            </h3>
            <p className="text-[11px] text-slate-500">
              Reporting Period: {initialRecord?.reportingMonth || reportingMonthStr}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {/* Client & GSTIN */}
          <div className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 space-y-3">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              1. Client &amp; GSTIN Details
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Quick-fill Party
                </label>
                <select
                  value={clientId}
                  onChange={(e) => handleSelectParty(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                >
                  <option value="">-- Select Existing Party --</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.clientName} {p.gstin ? `(${p.gstin})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  GSTIN *
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    required
                    maxLength={15}
                    value={gstin}
                    onChange={(e) => setGstin(sanitizeGstinInput(e.target.value))}
                    placeholder="27AABCU9603R1ZM"
                    className="flex-1 px-2.5 py-2 rounded-xl border border-slate-200 bg-white font-mono uppercase text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleLookupGstin}
                    title="Verify GSTIN"
                    className="px-2.5 py-2 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Client / Legal Name *
                </label>
                <input
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Trade Name
                </label>
                <input
                  type="text"
                  value={tradeName}
                  onChange={(e) => setTradeName(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  State
                </label>
                <input
                  type="text"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Assigned Employee
                </label>
                <select
                  value={assignedEmployeeId}
                  onChange={(e) => setAssignedEmployeeId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                >
                  {activeUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.role})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {lookupStatus && (
              <p className="text-[11px] text-blue-700 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                {lookupStatus}
              </p>
            )}
          </div>

          {/* Return Tracking */}
          <div className="p-4 rounded-2xl border border-slate-200/80 space-y-3">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              2. Return Tracking (GSTR-1, 2B, 2A, 3B)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* GSTR-1 */}
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/40 space-y-2">
                <p className="font-bold text-slate-800">GSTR-1</p>
                <select
                  value={gstr1Status}
                  onChange={(e) => setGstr1Status(e.target.value as GSTReturnStatus)}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                >
                  {RETURN_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
                <input
                  type="date"
                  value={gstr1FiledDate}
                  onChange={(e) => setGstr1FiledDate(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                  title="GSTR-1 Filed Date"
                />
                <input
                  type="text"
                  value={gstr1Arn}
                  onChange={(e) => setGstr1Arn(e.target.value)}
                  placeholder="ARN (optional)"
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                />
              </div>

              {/* GSTR-2B */}
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/40 space-y-2">
                <p className="font-bold text-slate-800">GSTR-2B</p>
                <select
                  value={gstr2bStatus}
                  onChange={(e) => setGstr2bStatus(e.target.value as GSTReturnStatus)}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                >
                  {RETURN_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
                <input
                  type="date"
                  value={gstr2bReconciledDate}
                  onChange={(e) => setGstr2bReconciledDate(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                  title="2B Reconciled Date"
                />
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={gstr2bItcAmount}
                  onChange={(e) => setGstr2bItcAmount(Number(e.target.value))}
                  placeholder="2B ITC (₹)"
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                />
              </div>

              {/* GSTR-2A */}
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/40 space-y-2">
                <p className="font-bold text-slate-800">GSTR-2A</p>
                <select
                  value={gstr2aStatus}
                  onChange={(e) => setGstr2aStatus(e.target.value as GSTReturnStatus)}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                >
                  {RETURN_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
                <input
                  type="date"
                  value={gstr2aReviewedDate}
                  onChange={(e) => setGstr2aReviewedDate(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                  title="2A Reviewed Date"
                />
              </div>

              {/* GSTR-3B */}
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/40 space-y-2">
                <p className="font-bold text-slate-800">GSTR-3B</p>
                <select
                  value={gstr3bStatus}
                  onChange={(e) => setGstr3bStatus(e.target.value as GSTReturnStatus)}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                >
                  {RETURN_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
                <input
                  type="date"
                  value={gstr3bFiledDate}
                  onChange={(e) => setGstr3bFiledDate(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                  title="GSTR-3B Filed Date"
                />
                <input
                  type="text"
                  value={gstr3bArn}
                  onChange={(e) => setGstr3bArn(e.target.value)}
                  placeholder="ARN (optional)"
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                />
              </div>
            </div>
          </div>

          {/* GSTR-3B Taxable Summary & Tax Liability */}
          <div className="p-4 rounded-2xl border border-slate-200/80 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                3. GSTR-3B Taxable Summary, Taxes &amp; Late Fees
              </h4>
              <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full">
                Net Payable: ₹{netTaxPayable.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Sales Taxable (GSTR-3B) (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={salesTaxable}
                  onChange={(e) => {
                    setSalesTaxable(e.target.value);
                    const n = Number(e.target.value);
                    if (Number.isFinite(n)) setTaxableValue(n);
                  }}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Purchase Taxable (GSTR-3B) (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={purchaseTaxable}
                  onChange={(e) => setPurchaseTaxable(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">CGST (₹)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={cgst}
                  onChange={(e) => setCgst(Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">SGST (₹)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={sgst}
                  onChange={(e) => setSgst(Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">IGST (₹)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={igst}
                  onChange={(e) => setIgst(Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Cess (₹)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={cess}
                  onChange={(e) => setCess(Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">ITC Claimed (₹)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={itcClaimed}
                  onChange={(e) => setItcClaimed(Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Late Fees (₹)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={lateFees}
                  onChange={(e) => setLateFees(Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Interest (₹)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={interest}
                  onChange={(e) => setInterest(Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
            </div>
          </div>

          {/* TDS / F7 & Remarks */}
          <div className="p-4 rounded-2xl border border-slate-200/80 space-y-3">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              4. TDS / F7 Applicability &amp; Remarks
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 space-y-2">
                <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tdsApplicable}
                    onChange={(e) => setTdsApplicable(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  TDS Applicable (GSTR-7 / Sec 51)
                </label>
                {tdsApplicable && (
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={tdsAmount}
                    onChange={(e) => setTdsAmount(Number(e.target.value))}
                    placeholder="TDS Amount (₹)"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                  />
                )}
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 space-y-2">
                <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={f7Applicable}
                    onChange={(e) => setF7Applicable(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  F7 Applicable
                </label>
                {f7Applicable && (
                  <input
                    type="text"
                    value={f7Remarks}
                    onChange={(e) => setF7Remarks(e.target.value)}
                    placeholder="F7 notes / reference..."
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Remark
                </label>
                <input
                  type="text"
                  value={currentRemark}
                  onChange={(e) => setCurrentRemark(e.target.value)}
                  placeholder="Optional status or compliance note..."
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              {initialRecord && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Amendment Reason (if modifying values)
                  </label>
                  <input
                    type="text"
                    value={amendmentReason}
                    onChange={(e) => setAmendmentReason(e.target.value)}
                    placeholder="Reason for this version update..."
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              )}
            </div>
          </div>

          {validationError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {validationError}
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold shadow-xs cursor-pointer"
            >
              {saving ? 'Saving...' : initialRecord ? 'Update Summary' : 'Create Summary'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
