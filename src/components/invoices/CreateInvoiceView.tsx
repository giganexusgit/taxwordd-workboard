import React, { useState, useEffect, useRef } from 'react';
import { Invoice, InvoiceLineItem, InvoiceStatus, PaymentMethod, Project } from '../../types';
import { useApp } from '../../context/AppContext';
import {
  invoiceService,
  calculateLineItemTotals,
  calculateInvoiceSummary,
  isLlpComplianceService,
  buildLlpComplianceLineItems,
  ensureLlpComplianceBundleItems,
} from '../../services/invoiceService';
import { PAYMENT_TERMS_OPTIONS, UNIT_OPTIONS, TAX_RATE_OPTIONS, INDIAN_STATES } from '../../data/seedInvoices';
import { formatINR } from './invoiceUtils';
import { DynamicCustomFields } from './DynamicCustomFields';
import { validateCustomFieldValues } from '../../services/customFieldService';
import { generateId } from '../../utils/idUtils';
import { getLocalDateString } from '../../utils/dateUtils';
import {
  sanitizePhoneInput,
  normalizePrefilledPhone,
  isValidTenDigitPhone,
} from '../../utils/phoneUtils';
import {
  Search,
  ChevronDown,
  Plus,
  Trash2,
  AlertCircle,
  ArrowLeft,
  Check,
  Building2,
  FileText,
  Layers,
} from 'lucide-react';

interface CreateInvoiceViewProps {
  editingInvoice: Invoice | null;
  onCancel: () => void;
  onSaved: (invoice: Invoice) => void;
}

function addDaysToDate(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return dateStr;
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function getDaysFromTerms(terms: string): number {
  if (terms === 'Due on Receipt') return 0;
  const match = terms.match(/\d+/);
  return match ? parseInt(match[0], 10) : 15;
}

export const CreateInvoiceView: React.FC<CreateInvoiceViewProps> = ({
  editingInvoice,
  onCancel,
  onSaved,
}) => {
  const {
    projects,
    services,
    customFieldConfigs,
    invoiceSettings,
    createInvoice,
    updateInvoice,
    recordInvoicePayment,
    createInvoiceFollowUp,
    showToast,
  } = useApp();

  const isEditing = !!editingInvoice;
  const activeServices = services.filter((s) => s.status === 'ACTIVE');

  // Section A: Client Details
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [clientSearch, setClientSearch] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [clientName, setClientName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [billingAddress, setBillingAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [state, setState] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [email, setEmail] = useState('');

  // Section B: Invoice Information
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(getLocalDateString());
  const [paymentTerms, setPaymentTerms] = useState(invoiceSettings.defaultPaymentTerms || 'Net 15');
  const [dueDate, setDueDate] = useState(() =>
    addDaysToDate(getLocalDateString(), getDaysFromTerms(invoiceSettings.defaultPaymentTerms || 'Net 15'))
  );
  const [referenceNumber, setReferenceNumber] = useState('');
  const [placeOfSupply, setPlaceOfSupply] = useState(invoiceSettings.firmState || 'Maharashtra');

  // Section C: Line Items
  const createEmptyItem = (): InvoiceLineItem => ({
    id: generateId('item'),
    serviceId: '',
    serviceName: '',
    subServiceId: '',
    subServiceName: '',
    sku: '',
    hsnSac: '',
    description: '',
    quantity: 1,
    unit: 'Service',
    rate: 0,
    discount: 0,
    taxRate: invoiceSettings.defaultTaxRate ?? 18,
    taxAmount: 0,
    total: 0,
  });

  const [items, setItems] = useState<InvoiceLineItem[]>([createEmptyItem()]);
  const [notes, setNotes] = useState(invoiceSettings.defaultNotes || '');
  const [termsAndConditions, setTermsAndConditions] = useState(invoiceSettings.defaultTerms || '');
  const [initialPaidAmount, setInitialPaidAmount] = useState('');
  const [initialPaymentDate, setInitialPaymentDate] = useState(getLocalDateString());
  const [initialPaymentMethod, setInitialPaymentMethod] = useState<PaymentMethod>('UPI');
  const [scheduleBalanceFollowUp, setScheduleBalanceFollowUp] = useState(false);
  const [customFields, setCustomFields] = useState<Record<string, string | number | boolean>>({});
  const [customFieldErrors, setCustomFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Close client dropdown on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Initialize form for Create vs Edit
  useEffect(() => {
    if (editingInvoice) {
      setSelectedProjectId(editingInvoice.projectId);
      setClientName(editingInvoice.clientName);
      setCompanyName(editingInvoice.companyName);
      setBillingAddress(editingInvoice.billingAddress || '');
      setGstin(editingInvoice.gstin || '');
      setState(editingInvoice.state || '');
      setContactNumber(normalizePrefilledPhone(editingInvoice.contactNumber));
      setEmail(editingInvoice.email || '');
      setInvoiceNumber(editingInvoice.invoiceNumber);
      setInvoiceDate(editingInvoice.invoiceDate);
      setDueDate(editingInvoice.dueDate);
      setReferenceNumber(editingInvoice.referenceNumber || '');
      setPaymentTerms(editingInvoice.paymentTerms || invoiceSettings.defaultPaymentTerms);
      setPlaceOfSupply(editingInvoice.placeOfSupply || invoiceSettings.firmState || '');
      setItems(editingInvoice.items.length > 0 ? editingInvoice.items : [createEmptyItem()]);
      setNotes(editingInvoice.notes || '');
      setTermsAndConditions(editingInvoice.termsAndConditions || '');
      setCustomFields(editingInvoice.customFields ? { ...editingInvoice.customFields } : {});
      setCustomFieldErrors({});
    } else {
      const today = getLocalDateString();
      const defTerms = invoiceSettings.defaultPaymentTerms || 'Net 15';
      setSelectedProjectId('');
      setClientName('');
      setCompanyName('');
      setBillingAddress('');
      setGstin('');
      setState('');
      setContactNumber('');
      setEmail('');
      setInvoiceNumber(invoiceService.generateNextInvoiceNumber());
      setInvoiceDate(today);
      setPaymentTerms(defTerms);
      setDueDate(addDaysToDate(today, getDaysFromTerms(defTerms)));
      setReferenceNumber('');
      setPlaceOfSupply(invoiceSettings.firmState || 'Maharashtra');
      setItems([createEmptyItem()]);
      setNotes(invoiceSettings.defaultNotes || '');
      setTermsAndConditions(invoiceSettings.defaultTerms || '');
      setInitialPaidAmount('');
      setInitialPaymentDate(today);
      setInitialPaymentMethod('UPI');
      setScheduleBalanceFollowUp(false);
      setCustomFields({});
      setCustomFieldErrors({});
    }
    setError('');
  }, [editingInvoice]);

  // Listen for Quick Actions events from FAB (Add Another Item, Newly Created Customer/Service)
  useEffect(() => {
    const onAddItemEvent = () => {
      setItems((prev) => [...prev, createEmptyItem()]);
    };
    const onSelectCustomerEvent = (e: Event) => {
      const proj = (e as CustomEvent<Project>).detail;
      if (proj) {
        handleSelectProject(proj);
      }
    };
    const onSelectServiceEvent = (e: Event) => {
      const srv = (e as CustomEvent<any>).detail;
      if (!srv) return;
      setItems((prev) => {
        if (isLlpComplianceService(srv)) {
          const bundle = buildLlpComplianceLineItems(
            srv,
            services,
            invoiceSettings.defaultTaxRate ?? 18
          );
          const existingSubKeys = new Set(
            prev
              .filter((it) => it.serviceId === srv.id || it.serviceName.trim().toLowerCase() === 'llp compliance')
              .map((it) => (it.subServiceId || it.subServiceName || '').trim().toLowerCase())
              .filter(Boolean)
          );
          const toAdd = bundle.filter((b) => {
            const k1 = (b.subServiceId || '').trim().toLowerCase();
            const k2 = (b.subServiceName || '').trim().toLowerCase();
            return !existingSubKeys.has(k1) && !existingSubKeys.has(k2);
          });
          if (toAdd.length === 0) return prev;
          const emptyIdx = prev.findIndex((it) => !it.serviceId && !it.serviceName);
          if (emptyIdx >= 0) {
            const next = [...prev];
            next.splice(emptyIdx, 1, ...toAdd);
            return next;
          }
          return [...prev, ...toAdd];
        }

        const emptyIdx = prev.findIndex((it) => !it.serviceId && !it.serviceName);
        const patch: Partial<InvoiceLineItem> = {
          serviceId: srv.id,
          serviceName: srv.name,
          subServiceId: '',
          subServiceName: '',
          sku: srv.sku || '',
          hsnSac: srv.hsnSac || '',
          unit: srv.unit || 'Service',
          rate: srv.rate !== undefined && srv.rate > 0 ? Number(srv.rate) : 0,
          taxRate: srv.gstRate !== undefined ? Number(srv.gstRate) : (invoiceSettings.defaultTaxRate ?? 18),
          description: srv.description || '',
        };
        if (emptyIdx >= 0) {
          return prev.map((it, i) => {
            if (i !== emptyIdx) return it;
            const merged = { ...it, ...patch };
            const { taxAmount, total } = calculateLineItemTotals(merged);
            return { ...merged, taxAmount, total };
          });
        }
        const newItem = { ...createEmptyItem(), ...patch };
        const { taxAmount, total } = calculateLineItemTotals(newItem);
        return [...prev, { ...newItem, taxAmount, total }];
      });
    };

    window.addEventListener('taxworldd:add-invoice-item', onAddItemEvent);
    window.addEventListener('taxworldd:select-invoice-customer', onSelectCustomerEvent);
    window.addEventListener('taxworldd:select-invoice-service', onSelectServiceEvent);
    return () => {
      window.removeEventListener('taxworldd:add-invoice-item', onAddItemEvent);
      window.removeEventListener('taxworldd:select-invoice-customer', onSelectCustomerEvent);
      window.removeEventListener('taxworldd:select-invoice-service', onSelectServiceEvent);
    };
  }, [invoiceSettings.defaultTaxRate]);

  const filteredProjects = projects.filter((p) => {
    if (!clientSearch.trim()) return true;
    const q = clientSearch.toLowerCase().trim();
    return (
      p.projectName.toLowerCase().includes(q) ||
      p.clientName.toLowerCase().includes(q) ||
      (p.companyName && p.companyName.toLowerCase().includes(q))
    );
  });

  const handleSelectProject = (proj: Project) => {
    setSelectedProjectId(proj.id);
    setClientName(proj.projectName);
    setCompanyName(proj.companyName || proj.projectName);
    setBillingAddress(proj.billingAddress || '');
    setGstin(proj.gstin || '');
    setState(proj.state || '');
    if (proj.state) setPlaceOfSupply(proj.state);
    setContactNumber(normalizePrefilledPhone(proj.contactNumber));
    setEmail(proj.email || '');
    setDropdownOpen(false);
    setClientSearch('');
  };

  const handleTermsChange = (newTerms: string) => {
    setPaymentTerms(newTerms);
    setDueDate(addDaysToDate(invoiceDate, getDaysFromTerms(newTerms)));
  };

  const handleInvoiceDateChange = (newDate: string) => {
    setInvoiceDate(newDate);
    setDueDate(addDaysToDate(newDate, getDaysFromTerms(paymentTerms)));
  };

  const updateItemField = (index: number, patch: Partial<InvoiceLineItem>) => {
    setItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        const merged = { ...item, ...patch };
        const { taxAmount, total } = calculateLineItemTotals(merged);
        return { ...merged, taxAmount, total };
      })
    );
  };

  const handleSelectMainService = (index: number, serviceId: string) => {
    const srv = services.find((s) => s.id === serviceId);
    if (srv && isLlpComplianceService(srv)) {
      const bundle = buildLlpComplianceLineItems(
        srv,
        services,
        invoiceSettings.defaultTaxRate ?? 18
      );
      setItems((prev) => {
        const existingSubKeys = new Set(
          prev
            .filter(
              (it, i) =>
                i !== index &&
                (it.serviceId === srv.id ||
                  it.serviceName.trim().toLowerCase() === 'llp compliance')
            )
            .map((it) => (it.subServiceId || it.subServiceName || '').trim().toLowerCase())
            .filter(Boolean)
        );
        const toInsert = bundle.filter((b) => {
          const k1 = (b.subServiceId || '').trim().toLowerCase();
          const k2 = (b.subServiceName || '').trim().toLowerCase();
          return !existingSubKeys.has(k1) && !existingSubKeys.has(k2);
        });
        const next = [...prev];
        if (toInsert.length > 0) {
          next.splice(index, 1, ...toInsert);
        } else {
          next.splice(index, 1);
        }
        return next.length > 0 ? next : [createEmptyItem()];
      });
      return;
    }

    const current = items[index];
    setItems((prev) => {
      const updated = prev.map((item, idx) => {
        if (idx !== index) return item;
        const merged: InvoiceLineItem = {
          ...item,
          serviceId,
          serviceName: srv ? srv.name : '',
          subServiceId: '',
          subServiceName: '',
          sku: srv?.sku || '',
          hsnSac: srv?.hsnSac || current.hsnSac || '',
          unit: srv?.unit || current.unit || 'Service',
          rate: srv?.rate !== undefined && srv.rate > 0 ? Number(srv.rate) : current.rate,
          taxRate: srv?.gstRate !== undefined ? Number(srv.gstRate) : current.taxRate,
          description: srv && !current.description ? srv.description : current.description,
        };
        const { taxAmount, total } = calculateLineItemTotals(merged);
        return { ...merged, taxAmount, total };
      });
      return updated;
    });
  };

  const handleAddItem = () => {
    setItems((prev) => [...prev, createEmptyItem()]);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const summary = calculateInvoiceSummary(items);
  const parsedPaidAmount = Math.max(0, Number(initialPaidAmount) || 0);
  const isPaidExceedingTotal = parsedPaidAmount > summary.totalAmount;
  const effectivePaidAmount = Math.min(parsedPaidAmount, summary.totalAmount);
  const receivableAmount = Math.max(0, summary.totalAmount - effectivePaidAmount);

  const reportValidationError = (msg: string) => {
    setError(msg);
    showToast('Validation Error', msg, 'error');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSave = async (targetStatus: InvoiceStatus) => {
    setError('');
    if (!selectedProjectId || !clientName.trim()) {
      reportValidationError('Please select a Client / Party in Section A.');
      return;
    }
    if (!invoiceNumber.trim()) {
      reportValidationError('Invoice number is required.');
      return;
    }
    if (!isValidTenDigitPhone(contactNumber)) {
      reportValidationError('Contact number must be exactly 10 digits.');
      return;
    }
    if (items.some((it) => !it.serviceId && !it.serviceName.trim())) {
      reportValidationError('Please select a Main Service for every line item.');
      return;
    }
    const validItems = items.filter((it) => it.serviceName.trim() || it.description.trim());
    if (validItems.length === 0) {
      reportValidationError('Please select a service or enter a description for at least one line item.');
      return;
    }
    if (!isEditing && targetStatus !== 'DRAFT' && parsedPaidAmount > summary.totalAmount) {
      reportValidationError('Paid amount cannot exceed the Grand Total.');
      return;
    }

    const cfValidation = validateCustomFieldValues(customFieldConfigs, customFields);
    setCustomFieldErrors(cfValidation.errors);
    if (!cfValidation.valid && cfValidation.firstError) {
      reportValidationError(cfValidation.firstError);
      return;
    }

    setSaving(true);
    const payload = {
      invoiceNumber: invoiceNumber.trim(),
      projectId: selectedProjectId,
      clientName: clientName.trim(),
      companyName: companyName.trim() || clientName.trim(),
      billingAddress,
      gstin,
      state,
      contactNumber,
      email,
      invoiceDate,
      dueDate,
      referenceNumber,
      paymentTerms,
      placeOfSupply,
      items: validItems,
      status: targetStatus,
      notes,
      termsAndConditions,
      customFields,
    };

    const res =
      isEditing && editingInvoice
        ? await updateInvoice(editingInvoice.id, payload)
        : await createInvoice(payload);

    if (
      !isEditing &&
      res.success &&
      res.data &&
      targetStatus !== 'DRAFT' &&
      parsedPaidAmount > 0
    ) {
      await recordInvoicePayment({
        invoiceId: res.data.id,
        amount: parsedPaidAmount,
        paymentDate: initialPaymentDate || invoiceDate,
        paymentMethod: initialPaymentMethod,
        notes: 'Initial payment recorded at invoice creation',
      });

      if (scheduleBalanceFollowUp && receivableAmount > 0 && dueDate) {
        await createInvoiceFollowUp({
          invoiceId: res.data.id,
          followUpDate: dueDate,
          channel: 'WHATSAPP',
          notes: `Follow up for remaining receivable balance of ${formatINR(receivableAmount)}`,
        });
      }
    }

    setSaving(false);
    if (res.success && res.data) {
      onSaved(res.data);
    } else {
      setError(res.message);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back</span>
        </button>
        <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
          {isEditing ? `Editing ${editingInvoice.invoiceNumber}` : 'New Tax Invoice'}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Section A: Client Details */}
      <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex items-center gap-2 pb-2.5 border-b border-slate-100">
          <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Section A: Client Details</h3>
            <p className="text-[11px] text-slate-500">
              Select an existing Party/Client to auto-populate billing details
            </p>
          </div>
        </div>

        {/* Searchable Party Selector */}
        <div ref={dropdownRef} className="relative">
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Select Party / Client <span className="text-rose-500">*</span>
          </label>
          <button
            type="button"
            onClick={() => setDropdownOpen((o) => !o)}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-left text-xs flex items-center justify-between hover:border-blue-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
          >
            <span className={clientName ? 'font-semibold text-slate-900' : 'text-slate-400'}>
              {clientName ? `${clientName}` : 'Search and select an existing party/client...'}
            </span>
            <ChevronDown className="w-4 h-4 text-slate-400" />
          </button>

          {dropdownOpen && (
            <div className="absolute z-30 mt-1.5 w-full bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
              <div className="p-2 border-b border-slate-100 relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  placeholder="Type party or group name..."
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-hidden focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-50">
                {filteredProjects.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-400">
                    No matching parties found.
                  </div>
                ) : (
                  filteredProjects.map((p) => {
                    const isSelected = p.id === selectedProjectId;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectProject(p)}
                        className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between hover:bg-blue-50/70 transition-colors cursor-pointer ${
                          isSelected ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-800'
                        }`}
                      >
                        <div>
                          <div className="font-semibold">{p.projectName}</div>
                          <div className="text-[11px] text-slate-500">Group: {p.clientName}</div>
                        </div>
                        {isSelected && <Check className="w-4 h-4 text-blue-600" />}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* Auto-fetched & Editable Billing Fields */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Client Name</label>
            <input
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Client name"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 text-xs"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Company Name</label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Company / Entity name"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 text-xs"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">GSTIN</label>
            <input
              type="text"
              value={gstin}
              onChange={(e) => setGstin(e.target.value.toUpperCase())}
              placeholder="e.g. 27AABCU9603R1ZM"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 text-xs uppercase"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">State</label>
            <select
              value={state}
              onChange={(e) => setState(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 text-xs cursor-pointer"
            >
              <option value="">Select state...</option>
              {INDIAN_STATES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Contact Number</label>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={10}
              minLength={10}
              pattern="\d{10}"
              value={contactNumber}
              onChange={(e) => setContactNumber(sanitizePhoneInput(e.target.value))}
              placeholder="10-digit mobile number"
              className={`w-full px-3 py-2 rounded-xl border focus:outline-hidden focus:ring-2 text-xs ${
                contactNumber.length > 0 && contactNumber.length < 10
                  ? 'border-rose-300 focus:ring-rose-500/20'
                  : 'border-slate-200 focus:ring-blue-500/20'
              }`}
            />
            {contactNumber.length > 0 && contactNumber.length < 10 && (
              <p className="mt-1 text-[11px] text-rose-600">
                Contact number must be 10 digits ({contactNumber.length}/10)
              </p>
            )}
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Email Address</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="client@company.com"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 text-xs"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block font-bold text-slate-700 mb-1">Billing Address</label>
            <input
              type="text"
              value={billingAddress}
              onChange={(e) => setBillingAddress(e.target.value)}
              placeholder="Street, City, PIN Code"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Section B: Invoice Information */}
      <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex items-center gap-2 pb-2.5 border-b border-slate-100">
          <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
            <FileText className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Section B: Invoice Information</h3>
            <p className="text-[11px] text-slate-500">
              Invoice numbering, dates, terms, and supply metadata
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Invoice Number <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 text-xs"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Invoice Date</label>
            <input
              type="date"
              required
              value={invoiceDate}
              onChange={(e) => handleInvoiceDateChange(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 text-xs"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Due Date</label>
            <input
              type="date"
              required
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 text-xs"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Reference Number</label>
            <input
              type="text"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="PO / Engagement Ref"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 text-xs"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Payment Terms</label>
            <select
              value={paymentTerms}
              onChange={(e) => handleTermsChange(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 text-xs cursor-pointer"
            >
              {PAYMENT_TERMS_OPTIONS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Place of Supply</label>
            <select
              value={placeOfSupply}
              onChange={(e) => setPlaceOfSupply(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 text-xs cursor-pointer"
            >
              <option value="">Select place of supply...</option>
              {INDIAN_STATES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Section C: Services and Charges */}
      <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Section C: Services & Charges</h3>
              <p className="text-[11px] text-slate-500">
                Select services from your Services catalog
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAddItem}
            className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-xs transition-colors flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Item</span>
          </button>
        </div>

        <div className="space-y-3">
          {items.map((item, idx) => {
            return (
              <div
                key={item.id}
                className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/80 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-700">Item #{idx + 1}</span>
                    {item.subServiceName && (
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-semibold text-[11px]">
                        {item.subServiceName}
                      </span>
                    )}
                  </div>
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(idx)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove Item</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      Main Service <span className="text-rose-500">*</span>
                    </label>
                    <select
                      required
                      value={item.serviceId || ''}
                      onChange={(e) => handleSelectMainService(idx, e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs cursor-pointer"
                    >
                      <option value="">Select service...</option>
                      {activeServices.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Description</label>
                    <input
                      type="text"
                      value={item.description}
                      onChange={(e) => updateItemField(idx, { description: e.target.value })}
                      placeholder="Line item description..."
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-7 gap-2.5 items-end">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">HSN / SAC</label>
                    <input
                      type="text"
                      value={item.hsnSac || ''}
                      onChange={(e) => updateItemField(idx, { hsnSac: e.target.value })}
                      placeholder="e.g. 998231"
                      className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Qty</label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={item.quantity}
                      onChange={(e) =>
                        updateItemField(idx, { quantity: Math.max(0, Number(e.target.value)) })
                      }
                      className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Unit</label>
                    <select
                      value={item.unit}
                      onChange={(e) => updateItemField(idx, { unit: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs cursor-pointer"
                    >
                      {UNIT_OPTIONS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Rate (₹)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.rate}
                      onChange={(e) =>
                        updateItemField(idx, { rate: Math.max(0, Number(e.target.value)) })
                      }
                      className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Discount (₹)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.discount}
                      onChange={(e) =>
                        updateItemField(idx, { discount: Math.max(0, Number(e.target.value)) })
                      }
                      className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Tax %</label>
                    <select
                      value={item.taxRate}
                      onChange={(e) => updateItemField(idx, { taxRate: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs cursor-pointer"
                    >
                      {TAX_RATE_OPTIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}%
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Line Total</label>
                    <div className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 font-bold text-slate-900 text-right">
                      {formatINR(item.total)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Dynamic Custom Fields */}
        <DynamicCustomFields
          configs={customFieldConfigs}
          values={customFields}
          errors={customFieldErrors}
          onChange={(key, val) => {
            setCustomFields((prev) => ({ ...prev, [key]: val }));
            setCustomFieldErrors((prev) => {
              if (!prev[key]) return prev;
              const copy = { ...prev };
              delete copy[key];
              return copy;
            });
          }}
          onOpenCustomize={() => window.dispatchEvent(new CustomEvent('taxworldd:open-customize-fields'))}
        />

        {/* Summary & Notes */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Customer notes..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 text-xs"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Terms & Conditions</label>
              <textarea
                rows={2}
                value={termsAndConditions}
                onChange={(e) => setTermsAndConditions(e.target.value)}
                placeholder="Payment terms and conditions..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 text-xs"
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs h-fit">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-semibold text-slate-900">{formatINR(summary.subtotal)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Total Discount</span>
              <span className="font-semibold text-slate-900">
                -{formatINR(summary.totalDiscount)}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Total Tax (GST)</span>
              <span className="font-semibold text-slate-900">{formatINR(summary.totalTax)}</span>
            </div>
            <div className="pt-2 border-t border-slate-200 flex justify-between items-center text-sm">
              <span className="font-bold text-slate-900">Grand Total</span>
              <span className="font-extrabold text-blue-700">{formatINR(summary.totalAmount)}</span>
            </div>

            {!isEditing && (
              <div className="pt-3 mt-2 border-t border-slate-200/80 space-y-2.5">
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Initial Payment Received (Optional)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Paid Amount (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      max={summary.totalAmount || undefined}
                      placeholder="0.00"
                      value={initialPaidAmount}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw === '') {
                          setInitialPaidAmount('');
                          return;
                        }
                        const num = Number(raw);
                        if (Number.isNaN(num) || num < 0) {
                          setInitialPaidAmount('0');
                          return;
                        }
                        if (num > summary.totalAmount) {
                          setInitialPaidAmount(String(summary.totalAmount));
                          return;
                        }
                        setInitialPaidAmount(raw);
                      }}
                      className={`w-full px-2.5 py-1.5 rounded-xl border bg-white focus:outline-hidden focus:ring-2 text-xs font-semibold text-slate-900 ${
                        isPaidExceedingTotal
                          ? 'border-rose-400 focus:ring-rose-500/20'
                          : 'border-slate-200 focus:ring-blue-500/20'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Paid Date
                    </label>
                    <input
                      type="date"
                      value={initialPaymentDate}
                      onChange={(e) => setInitialPaymentDate(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 text-xs text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Payment Mode
                    </label>
                    <select
                      value={initialPaymentMethod}
                      onChange={(e) => setInitialPaymentMethod(e.target.value as PaymentMethod)}
                      className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 text-xs text-slate-800 cursor-pointer"
                    >
                      <option value="UPI">UPI</option>
                      <option value="BANK_TRANSFER">Bank Transfer</option>
                      <option value="CASH">Cash</option>
                      <option value="CHEQUE">Cheque</option>
                      <option value="CARD">Card</option>
                      <option value="OTHER">Other</option>
                    </select>
                  </div>
                </div>

                {isPaidExceedingTotal && (
                  <p className="text-[11px] font-semibold text-rose-600">
                    Paid amount cannot exceed Grand Total ({formatINR(summary.totalAmount)}).
                  </p>
                )}

                {effectivePaidAmount > 0 && (
                  <div className="pt-2 space-y-2 border-t border-dashed border-slate-200">
                    {receivableAmount > 0 && (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-amber-50/70 border border-amber-200/70 rounded-xl p-2.5">
                        <div className="flex-1">
                          <label className="block text-[11px] font-bold text-amber-900 mb-1">
                            Balance Payment Due Date
                          </label>
                          <input
                            type="date"
                            value={dueDate}
                            onChange={(e) => setDueDate(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-amber-200 bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 text-xs text-slate-800"
                          />
                        </div>
                        <label className="flex items-center gap-1.5 text-[11px] font-medium text-amber-900 cursor-pointer sm:mt-4 shrink-0">
                          <input
                            type="checkbox"
                            checked={scheduleBalanceFollowUp}
                            onChange={(e) => setScheduleBalanceFollowUp(e.target.checked)}
                            className="rounded border-amber-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer"
                          />
                          <span>Schedule follow-up</span>
                        </label>
                      </div>
                    )}

                    <div className="flex justify-between text-emerald-700 font-semibold">
                      <span>Amount Paid ({initialPaymentDate})</span>
                      <span>-{formatINR(effectivePaidAmount)}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="font-bold text-slate-800">
                        Receivable Balance{receivableAmount > 0 && dueDate ? ` (Due ${dueDate})` : ''}
                      </span>
                      <span className="font-extrabold text-amber-700">
                        {formatINR(receivableAmount)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer Buttons */}
        <div className="pt-4 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-end gap-2.5 text-xs">
          <button
            type="button"
            onClick={onCancel}
            className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer text-center"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave('DRAFT')}
            className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold cursor-pointer text-center"
          >
            Save as Draft
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave('SENT')}
            className="w-full sm:w-auto px-5 py-2.5 sm:py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-xs cursor-pointer text-center"
          >
            {saving ? 'Saving...' : isEditing ? 'Update Invoice' : 'Save & Issue Invoice'}
          </button>
        </div>
      </div>
    </div>
  );
};

