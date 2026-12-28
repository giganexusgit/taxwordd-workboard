import {
  Invoice,
  InvoiceFollowUp,
  InvoiceLineItem,
  InvoicePayment,
  InvoiceSettings,
  InvoiceStatus,
  PaymentMethod,
  PaymentStatus,
  Service,
  User,
} from '../types';
import { storageService } from './storageService';
import { isSupabaseConfigured } from './supabaseClient';
import { generateId } from '../utils/idUtils';
import { activityService } from './activityService';
import { getLocalDateString } from '../utils/dateUtils';

export interface CreateInvoicePayload {
  invoiceNumber?: string;
  projectId: string;
  clientName: string;
  companyName: string;
  billingAddress?: string;
  gstin?: string;
  state?: string;
  contactNumber?: string;
  email?: string;
  invoiceDate: string;
  dueDate: string;
  referenceNumber?: string;
  paymentTerms?: string;
  placeOfSupply?: string;
  items: InvoiceLineItem[];
  status?: InvoiceStatus;
  notes?: string;
  termsAndConditions?: string;
  customFields?: Record<string, string | number | boolean>;
}

export interface RecordPaymentPayload {
  invoiceId: string;
  amount: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  referenceId?: string;
  notes?: string;
}

export interface CreateFollowUpPayload {
  invoiceId: string;
  followUpDate: string;
  channel: 'CALL' | 'EMAIL' | 'WHATSAPP' | 'MEETING';
  notes: string;
}

export interface InvoiceOpResult<T = Invoice> {
  success: boolean;
  message: string;
  data?: T;
}

export function calculateLineItemTotals(
  item: Pick<InvoiceLineItem, 'quantity' | 'rate' | 'discount' | 'taxRate'>
): { taxable: number; taxAmount: number; total: number } {
  const qty = Math.max(0, Number(item.quantity) || 0);
  const rate = Math.max(0, Number(item.rate) || 0);
  const discount = Math.max(0, Number(item.discount) || 0);
  const taxRate = Math.max(0, Number(item.taxRate) || 0);
  const gross = qty * rate;
  const taxable = Math.max(0, gross - discount);
  const taxAmount = Math.round(taxable * (taxRate / 100) * 100) / 100;
  const total = Math.round((taxable + taxAmount) * 100) / 100;
  return { taxable, taxAmount, total };
}

export function calculateInvoiceSummary(items: InvoiceLineItem[]) {
  let subtotal = 0;
  let totalDiscount = 0;
  let totalTax = 0;
  let totalAmount = 0;

  for (const item of items) {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const rate = Math.max(0, Number(item.rate) || 0);
    const discount = Math.max(0, Number(item.discount) || 0);
    const { taxAmount, total } = calculateLineItemTotals(item);
    subtotal += qty * rate;
    totalDiscount += Math.min(qty * rate, discount);
    totalTax += taxAmount;
    totalAmount += total;
  }

  return {
    subtotal: Math.round(subtotal * 100) / 100,
    totalDiscount: Math.round(totalDiscount * 100) / 100,
    totalTax: Math.round(totalTax * 100) / 100,
    totalAmount: Math.round(totalAmount * 100) / 100,
  };
}

export function deriveInvoiceStatuses(
  totalAmount: number,
  paidAmount: number,
  dueDate: string,
  requestedStatus?: InvoiceStatus
): { status: InvoiceStatus; paymentStatus: PaymentStatus } {
  if (requestedStatus === 'CANCELLED') {
    const paymentStatus: PaymentStatus =
      paidAmount <= 0 ? 'UNPAID' : paidAmount >= totalAmount ? 'PAID' : 'PARTIAL';
    return { status: 'CANCELLED', paymentStatus };
  }

  if (totalAmount > 0 && paidAmount >= totalAmount - 0.01) {
    return { status: 'PAID', paymentStatus: 'PAID' };
  }

  if (paidAmount > 0) {
    return { status: 'PARTIAL', paymentStatus: 'PARTIAL' };
  }

  if (requestedStatus === 'DRAFT') {
    return { status: 'DRAFT', paymentStatus: 'UNPAID' };
  }

  const today = getLocalDateString();
  if (dueDate && dueDate < today) {
    return { status: 'OVERDUE', paymentStatus: 'UNPAID' };
  }

  return { status: requestedStatus || 'SENT', paymentStatus: 'UNPAID' };
}

export const LLP_COMPLIANCE_REQUIRED_SUBSERVICES = [
  { id: 'sub-llp-1', name: 'Form 11 (Annual Return of LLP)' },
  { id: 'sub-llp-2', name: 'Form 8 (Statement of Account & Solvency)' },
  { id: 'sub-llp-3', name: 'Director / Designated Partner KYC (DIR-3 KYC)' },
] as const;

export function isLlpComplianceService(service?: Pick<Service, 'id' | 'name'> | null): boolean {
  if (!service) return false;
  return (
    service.id === 'srv-llp-compliance' ||
    service.name.trim().toLowerCase() === 'llp compliance'
  );
}

function findConfiguredRateForSubService(
  subName: string,
  parentService: Service,
  allServices: Service[],
  defaultTaxRate: number
): { rate: number; taxRate: number; unit: string; hsnSac: string; sku: string } {
  const normSub = subName.trim().toLowerCase();
  const prefix = normSub.split('(')[0].trim();
  const standalone = allServices.find((s) => {
    if (s.id === parentService.id) return false;
    const sName = s.name.trim().toLowerCase();
    return sName === normSub || (prefix.length >= 5 && sName.includes(prefix));
  });

  const rate =
    standalone && standalone.rate !== undefined && standalone.rate > 0
      ? Number(standalone.rate)
      : parentService.rate !== undefined && parentService.rate > 0
      ? Number(parentService.rate)
      : 0;
  const taxRate =
    standalone?.gstRate !== undefined
      ? Number(standalone.gstRate)
      : parentService.gstRate !== undefined
      ? Number(parentService.gstRate)
      : defaultTaxRate;
  const unit = standalone?.unit || parentService.unit || 'Service';
  const hsnSac = standalone?.hsnSac || parentService.hsnSac || '';
  const sku = standalone?.sku || parentService.sku || '';
  return { rate, taxRate, unit, hsnSac, sku };
}

export function buildLlpComplianceLineItems(
  parentService: Service,
  allServices: Service[],
  defaultTaxRate: number
): InvoiceLineItem[] {
  const subs =
    parentService.subServices && parentService.subServices.length >= 3
      ? parentService.subServices
      : [...LLP_COMPLIANCE_REQUIRED_SUBSERVICES];

  return subs.map((sub) => {
    const cfg = findConfiguredRateForSubService(sub.name, parentService, allServices, defaultTaxRate);
    const base: InvoiceLineItem = {
      id: generateId('item'),
      serviceId: parentService.id,
      serviceName: parentService.name,
      subServiceId: sub.id,
      subServiceName: sub.name,
      sku: cfg.sku,
      hsnSac: cfg.hsnSac,
      description: sub.name,
      quantity: 1,
      unit: cfg.unit,
      rate: cfg.rate,
      discount: 0,
      taxRate: cfg.taxRate,
      taxAmount: 0,
      total: 0,
    };
    const { taxAmount, total } = calculateLineItemTotals(base);
    return { ...base, taxAmount, total };
  });
}

export function ensureLlpComplianceBundleItems(
  items: InvoiceLineItem[],
  allServices: Service[],
  defaultTaxRate: number
): InvoiceLineItem[] {
  if (!items || items.length === 0) return items;
  const hasLlpItem = items.some(
    (it) =>
      it.serviceId === 'srv-llp-compliance' ||
      it.serviceName.trim().toLowerCase() === 'llp compliance'
  );
  if (!hasLlpItem) return items;
  const llpService = allServices.find((s) => isLlpComplianceService(s));

  const fallbackParent: Service = llpService || {
    id: 'srv-llp-compliance',
    name: 'LLP Compliance',
    description: '',
    category: 'Corporate & LLP',
    subServices: [...LLP_COMPLIANCE_REQUIRED_SUBSERVICES],
    status: 'ACTIVE',
    createdAt: '',
    updatedAt: '',
  };

  const bundleItems = buildLlpComplianceLineItems(fallbackParent, allServices, defaultTaxRate);
  const existingKeys = new Set<string>();
  const result: InvoiceLineItem[] = [];

  for (const item of items) {
    const isLlp =
      item.serviceId === 'srv-llp-compliance' ||
      item.serviceName.trim().toLowerCase() === 'llp compliance';
    if (!isLlp) {
      result.push(item);
      continue;
    }

    const subKey = (item.subServiceId || item.subServiceName || '').trim().toLowerCase();
    if (!subKey) {
      // Unexpanded parent LLP Compliance row -> replace with missing bundle items
      for (const b of bundleItems) {
        const bKey = (b.subServiceId || b.subServiceName || '').trim().toLowerCase();
        const bNameKey = (b.subServiceName || '').trim().toLowerCase();
        if (!existingKeys.has(bKey) && !existingKeys.has(bNameKey)) {
          existingKeys.add(bKey);
          existingKeys.add(bNameKey);
          result.push(b);
        }
      }
    } else {
      const nameKey = (item.subServiceName || '').trim().toLowerCase();
      if (!existingKeys.has(subKey) && (!nameKey || !existingKeys.has(nameKey))) {
        existingKeys.add(subKey);
        if (nameKey) existingKeys.add(nameKey);
        result.push(item);
      }
    }
  }

  // Ensure all 3 required LLP sub-services are present without duplicates
  for (const b of bundleItems) {
    const bKey = (b.subServiceId || '').trim().toLowerCase();
    const bNameKey = (b.subServiceName || '').trim().toLowerCase();
    if (!existingKeys.has(bKey) && !existingKeys.has(bNameKey)) {
      existingKeys.add(bKey);
      existingKeys.add(bNameKey);
      result.push(b);
    }
  }

  return result;
}

class InvoiceService {
  public generateNextInvoiceNumber(): string {
    const settings = storageService.getInvoiceSettings();
    const existing = storageService.getInvoices();
    let seq = settings.nextSequenceNumber || 1001;
    let candidate = `${settings.invoicePrefix || 'TW-INV-'}${seq}`;
    const existingNums = new Set(existing.map((inv) => inv.invoiceNumber.toLowerCase()));
    while (existingNums.has(candidate.toLowerCase())) {
      seq += 1;
      candidate = `${settings.invoicePrefix || 'TW-INV-'}${seq}`;
    }
    return candidate;
  }

  public async createInvoice(
    payload: CreateInvoicePayload,
    actor: User | null
  ): Promise<InvoiceOpResult<Invoice>> {
    if (!actor || actor.role !== 'ADMIN') {
      return { success: false, message: 'Unauthorized: Only Admins can create invoices.' };
    }

    if (!payload.projectId || !payload.clientName.trim()) {
      return { success: false, message: 'Please select a Client / Party.' };
    }

    if (!payload.items || payload.items.length === 0) {
      return { success: false, message: 'Please add at least one service line item.' };
    }

    const existing = storageService.getInvoices();
    const invNumber = (payload.invoiceNumber || this.generateNextInvoiceNumber()).trim();
    if (!invNumber) {
      return { success: false, message: 'Invoice number is required.' };
    }

    if (existing.some((inv) => inv.invoiceNumber.toLowerCase() === invNumber.toLowerCase())) {
      return { success: false, message: `Invoice number "${invNumber}" already exists.` };
    }

    const allServices = storageService.getServices();
    const invSettings = storageService.getInvoiceSettings();
    const expandedItems = ensureLlpComplianceBundleItems(
      payload.items,
      allServices,
      invSettings.defaultTaxRate ?? 18
    );

    const normalizedItems: InvoiceLineItem[] = expandedItems.map((item) => {
      const { taxAmount, total } = calculateLineItemTotals(item);
      return {
        ...item,
        id: item.id || generateId('item'),
        taxAmount,
        total,
      };
    });

    const summary = calculateInvoiceSummary(normalizedItems);
    const { status, paymentStatus } = deriveInvoiceStatuses(
      summary.totalAmount,
      0,
      payload.dueDate,
      payload.status || 'SENT'
    );

    const now = new Date().toISOString();
    const newInvoice: Invoice = {
      id: generateId('inv'),
      invoiceNumber: invNumber,
      projectId: payload.projectId,
      clientName: payload.clientName.trim(),
      companyName: payload.companyName.trim() || payload.clientName.trim(),
      billingAddress: payload.billingAddress?.trim() || '',
      gstin: payload.gstin?.trim() || '',
      state: payload.state?.trim() || '',
      contactNumber: payload.contactNumber?.trim() || '',
      email: payload.email?.trim() || '',
      invoiceDate: payload.invoiceDate,
      dueDate: payload.dueDate,
      referenceNumber: payload.referenceNumber?.trim() || '',
      paymentTerms: payload.paymentTerms?.trim() || '',
      placeOfSupply: payload.placeOfSupply?.trim() || '',
      items: normalizedItems,
      subtotal: summary.subtotal,
      totalDiscount: summary.totalDiscount,
      totalTax: summary.totalTax,
      totalAmount: summary.totalAmount,
      paidAmount: 0,
      outstandingAmount: summary.totalAmount,
      status,
      paymentStatus,
      notes: payload.notes?.trim() || '',
      termsAndConditions: payload.termsAndConditions?.trim() || '',
      customFields: payload.customFields || {},
      createdById: actor.id,
      createdByName: actor.name,
      createdAt: now,
      updatedAt: now,
    };

    const autoCandidate = this.generateNextInvoiceNumber();
    const useServerAtomicNumber =
      isSupabaseConfigured &&
      (!payload.invoiceNumber ||
        payload.invoiceNumber.trim().toLowerCase() === autoCandidate.toLowerCase());

    const saved = await storageService.saveInvoice(newInvoice, useServerAtomicNumber);
    if (isSupabaseConfigured && !saved.ok) {
      return {
        success: false,
        message:
          saved.error ||
          'Failed to save invoice to Supabase. Please check your connection or session.',
      };
    }

    if (saved.invoiceNumber) {
      newInvoice.invoiceNumber = saved.invoiceNumber;
    }

    // Advance nextSequenceNumber if applicable
    const settings = storageService.getInvoiceSettings();
    const prefix = settings.invoicePrefix || 'TW-INV-';
    if (invNumber.startsWith(prefix)) {
      const numPart = parseInt(invNumber.slice(prefix.length), 10);
      if (!Number.isNaN(numPart) && numPart >= settings.nextSequenceNumber) {
        await storageService.saveInvoiceSettings({
          ...settings,
          nextSequenceNumber: numPart + 1,
        });
      }
    }

    await activityService.recordActivity({
      taskId: 'SYSTEM',
      taskTitle: 'Invoice Management',
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      action: 'INVOICE_CREATED',
      newValue: `Created invoice ${newInvoice.invoiceNumber} for ${newInvoice.clientName} (₹${newInvoice.totalAmount.toLocaleString('en-IN')})`,
    });

    return {
      success: true,
      message: `Invoice ${newInvoice.invoiceNumber} created successfully.`,
      data: newInvoice,
    };
  }

  public async updateInvoice(
    id: string,
    payload: CreateInvoicePayload,
    actor: User | null
  ): Promise<InvoiceOpResult<Invoice>> {
    if (!actor || actor.role !== 'ADMIN') {
      return { success: false, message: 'Unauthorized: Only Admins can edit invoices.' };
    }

    const existingList = storageService.getInvoices();
    const current = existingList.find((inv) => inv.id === id);
    if (!current) {
      return { success: false, message: 'Invoice not found.' };
    }

    if (current.status === 'CANCELLED') {
      return { success: false, message: 'Cancelled invoices cannot be edited.' };
    }

    const invNumber = (payload.invoiceNumber || current.invoiceNumber).trim();
    if (
      existingList.some(
        (inv) => inv.id !== id && inv.invoiceNumber.toLowerCase() === invNumber.toLowerCase()
      )
    ) {
      return { success: false, message: `Another invoice with number "${invNumber}" already exists.` };
    }

    const allServices = storageService.getServices();
    const invSettings = storageService.getInvoiceSettings();
    const expandedItems = ensureLlpComplianceBundleItems(
      payload.items,
      allServices,
      invSettings.defaultTaxRate ?? 18
    );

    const normalizedItems: InvoiceLineItem[] = expandedItems.map((item) => {
      const { taxAmount, total } = calculateLineItemTotals(item);
      return {
        ...item,
        id: item.id || generateId('item'),
        taxAmount,
        total,
      };
    });

    const summary = calculateInvoiceSummary(normalizedItems);
    const paidAmount = current.paidAmount;
    const outstandingAmount = Math.max(0, Math.round((summary.totalAmount - paidAmount) * 100) / 100);
    const { status, paymentStatus } = deriveInvoiceStatuses(
      summary.totalAmount,
      paidAmount,
      payload.dueDate,
      payload.status || current.status
    );

    const updated: Invoice = {
      ...current,
      invoiceNumber: invNumber,
      projectId: payload.projectId,
      clientName: payload.clientName.trim(),
      companyName: payload.companyName.trim() || payload.clientName.trim(),
      billingAddress: payload.billingAddress?.trim() || '',
      gstin: payload.gstin?.trim() || '',
      state: payload.state?.trim() || '',
      contactNumber: payload.contactNumber?.trim() || '',
      email: payload.email?.trim() || '',
      invoiceDate: payload.invoiceDate,
      dueDate: payload.dueDate,
      referenceNumber: payload.referenceNumber?.trim() || '',
      paymentTerms: payload.paymentTerms?.trim() || '',
      placeOfSupply: payload.placeOfSupply?.trim() || '',
      items: normalizedItems,
      subtotal: summary.subtotal,
      totalDiscount: summary.totalDiscount,
      totalTax: summary.totalTax,
      totalAmount: summary.totalAmount,
      paidAmount,
      outstandingAmount,
      status,
      paymentStatus,
      notes: payload.notes?.trim() || '',
      termsAndConditions: payload.termsAndConditions?.trim() || '',
      customFields: payload.customFields !== undefined ? payload.customFields : (current.customFields || {}),
      updatedAt: new Date().toISOString(),
    };

    const saved = await storageService.saveInvoice(updated, false, current.updatedAt);
    if (isSupabaseConfigured && !saved.ok) {
      return {
        success: false,
        message: saved.error || 'Failed to update invoice in Supabase.',
      };
    }

    return {
      success: true,
      message: `Invoice ${updated.invoiceNumber} updated successfully.`,
      data: updated,
    };
  }

  public async cancelInvoice(id: string, actor: User | null): Promise<InvoiceOpResult<Invoice>> {
    if (!actor || actor.role !== 'ADMIN') {
      return { success: false, message: 'Unauthorized: Only Admins can cancel invoices.' };
    }

    const invoices = storageService.getInvoices();
    const target = invoices.find((inv) => inv.id === id);
    if (!target) {
      return { success: false, message: 'Invoice not found.' };
    }

    if (target.status === 'PAID') {
      return { success: false, message: 'Fully paid invoices cannot be cancelled.' };
    }

    const updated: Invoice = {
      ...target,
      status: 'CANCELLED',
      updatedAt: new Date().toISOString(),
    };

    const saved = await storageService.saveInvoice(updated, false, target.updatedAt);
    if (isSupabaseConfigured && !saved.ok) {
      return {
        success: false,
        message: saved.error || 'Failed to cancel invoice in Supabase.',
      };
    }

    return {
      success: true,
      message: `Invoice ${target.invoiceNumber} has been cancelled.`,
      data: updated,
    };
  }

  public async recordPayment(
    payload: RecordPaymentPayload,
    actor: User | null
  ): Promise<InvoiceOpResult<InvoicePayment>> {
    if (!actor || actor.role !== 'ADMIN') {
      return { success: false, message: 'Unauthorized: Only Admins can record payments.' };
    }

    const invoices = storageService.getInvoices();
    const invoice = invoices.find((inv) => inv.id === payload.invoiceId);
    if (!invoice) {
      return { success: false, message: 'Invoice not found.' };
    }

    if (invoice.status === 'CANCELLED') {
      return { success: false, message: 'Cannot record payment for a cancelled invoice.' };
    }

    const amount = Math.round((Number(payload.amount) || 0) * 100) / 100;
    if (amount <= 0) {
      return { success: false, message: 'Payment amount must be greater than zero.' };
    }

    if (amount > invoice.outstandingAmount + 0.01) {
      return {
        success: false,
        message: `Payment amount (₹${amount.toLocaleString('en-IN')}) exceeds outstanding balance (₹${invoice.outstandingAmount.toLocaleString('en-IN')}).`,
      };
    }

    const existingPayments = storageService.getInvoicePayments();
    const paySeq = existingPayments.length + 1001;
    const paymentNumber = `PAY-${paySeq}`;

    const payment: InvoicePayment = {
      id: generateId('pay'),
      paymentNumber,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      projectId: invoice.projectId,
      clientName: invoice.clientName,
      amount,
      paymentDate: payload.paymentDate || getLocalDateString(),
      paymentMethod: payload.paymentMethod,
      referenceId: payload.referenceId?.trim() || '',
      notes: payload.notes?.trim() || '',
      recordedByName: actor.name,
      createdAt: new Date().toISOString(),
    };

    const savedPayment = await storageService.saveInvoicePayment(payment);
    if (isSupabaseConfigured && !savedPayment.ok) {
      return { success: false, message: savedPayment.error || 'Failed to save payment to Supabase.' };
    }

    const newPaidAmount = Math.round((invoice.paidAmount + amount) * 100) / 100;
    const newOutstanding = Math.max(0, Math.round((invoice.totalAmount - newPaidAmount) * 100) / 100);
    const { status, paymentStatus } = deriveInvoiceStatuses(
      invoice.totalAmount,
      newPaidAmount,
      invoice.dueDate,
      invoice.status === 'DRAFT' ? 'SENT' : invoice.status
    );

    const updatedInvoice: Invoice = {
      ...invoice,
      paidAmount: newPaidAmount,
      outstandingAmount: newOutstanding,
      status,
      paymentStatus,
      updatedAt: new Date().toISOString(),
    };

    const savedInvoice = await storageService.saveInvoice(updatedInvoice, false, invoice.updatedAt);
    if (isSupabaseConfigured && !savedInvoice.ok) {
      return {
        success: false,
        message:
          savedInvoice.error || 'Payment saved, but failed to update invoice balance in Supabase.',
      };
    }

    // Sync follow-ups for this invoice
    const followUps = storageService.getInvoiceFollowUps();
    for (const fu of followUps) {
      if (fu.invoiceId === invoice.id && fu.status === 'PENDING') {
        await storageService.saveInvoiceFollowUp({
          ...fu,
          outstandingAmount: newOutstanding,
          status: newOutstanding <= 0.01 ? 'COMPLETED' : 'PENDING',
          completedAt: newOutstanding <= 0.01 ? new Date().toISOString() : fu.completedAt,
          updatedAt: new Date().toISOString(),
        });
      }
    }

    await activityService.recordActivity({
      taskId: 'SYSTEM',
      taskTitle: 'Invoice Management',
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      action: 'PAYMENT_RECORDED',
      newValue: `Recorded ${paymentNumber} of ₹${amount.toLocaleString('en-IN')} for ${invoice.invoiceNumber}`,
    });

    return {
      success: true,
      message: `Payment ${paymentNumber} recorded successfully.`,
      data: payment,
    };
  }

  public async createFollowUp(
    payload: CreateFollowUpPayload,
    actor: User | null
  ): Promise<InvoiceOpResult<InvoiceFollowUp>> {
    if (!actor || actor.role !== 'ADMIN') {
      return { success: false, message: 'Unauthorized.' };
    }

    const invoice = storageService.getInvoices().find((inv) => inv.id === payload.invoiceId);
    if (!invoice) {
      return { success: false, message: 'Selected invoice not found.' };
    }

    if (!payload.followUpDate) {
      return { success: false, message: 'Follow-up date is required.' };
    }

    const now = new Date().toISOString();
    const followUp: InvoiceFollowUp = {
      id: generateId('fu'),
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      projectId: invoice.projectId,
      clientName: invoice.clientName,
      outstandingAmount: invoice.outstandingAmount,
      followUpDate: payload.followUpDate,
      channel: payload.channel,
      notes: payload.notes.trim(),
      status: 'PENDING',
      createdAt: now,
      updatedAt: now,
    };

    const saved = await storageService.saveInvoiceFollowUp(followUp);
    if (isSupabaseConfigured && !saved.ok) {
      return { success: false, message: saved.error || 'Failed to save follow-up to Supabase.' };
    }

    return {
      success: true,
      message: `Follow-up scheduled for ${invoice.invoiceNumber}.`,
      data: followUp,
    };
  }

  public async updateFollowUp(
    id: string,
    updates: Partial<InvoiceFollowUp>,
    actor: User | null
  ): Promise<InvoiceOpResult<InvoiceFollowUp>> {
    if (!actor || actor.role !== 'ADMIN') {
      return { success: false, message: 'Unauthorized.' };
    }

    const existing = storageService.getInvoiceFollowUps().find((f) => f.id === id);
    if (!existing) {
      return { success: false, message: 'Follow-up not found.' };
    }

    const updated: InvoiceFollowUp = {
      ...existing,
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    const saved = await storageService.saveInvoiceFollowUp(updated);
    if (isSupabaseConfigured && !saved.ok) {
      return { success: false, message: saved.error || 'Failed to update follow-up in Supabase.' };
    }

    return {
      success: true,
      message: 'Follow-up updated.',
      data: updated,
    };
  }

  public async deleteFollowUp(id: string, actor: User | null): Promise<InvoiceOpResult<void>> {
    if (!actor || actor.role !== 'ADMIN') {
      return { success: false, message: 'Unauthorized.' };
    }
    const deleted = await storageService.deleteInvoiceFollowUp(id);
    if (isSupabaseConfigured && !deleted.ok) {
      return { success: false, message: deleted.error || 'Failed to delete follow-up from Supabase.' };
    }
    return { success: true, message: 'Follow-up deleted.' };
  }

  public async saveSettings(
    settings: InvoiceSettings,
    actor: User | null
  ): Promise<InvoiceOpResult<InvoiceSettings>> {
    if (!actor || actor.role !== 'ADMIN') {
      return { success: false, message: 'Unauthorized.' };
    }
    const saved = await storageService.saveInvoiceSettings(settings);
    if (isSupabaseConfigured && !saved.ok) {
      return { success: false, message: saved.error || 'Failed to save invoice settings to Supabase.' };
    }
    return {
      success: true,
      message: 'Invoice settings saved successfully.',
      data: settings,
    };
  }
}

export const invoiceService = new InvoiceService();

