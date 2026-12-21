import React, { useState, useEffect } from 'react';
import { InvoiceSettings } from '../../types';
import { useApp } from '../../context/AppContext';
import { PAYMENT_TERMS_OPTIONS, TAX_RATE_OPTIONS, INDIAN_STATES } from '../../data/seedInvoices';
import {
  sanitizePhoneInput,
  normalizePrefilledPhone,
  isValidTenDigitPhone,
} from '../../utils/phoneUtils';
import { Save } from 'lucide-react';

export const InvoiceSettingsView: React.FC = () => {
  const { invoiceSettings, saveInvoiceSettings } = useApp();
  const [form, setForm] = useState<InvoiceSettings>(() => ({
    ...invoiceSettings,
    firmPhone: normalizePrefilledPhone(invoiceSettings.firmPhone),
  }));
  const [saving, setSaving] = useState(false);
  const [phoneError, setPhoneError] = useState('');

  useEffect(() => {
    setForm({
      ...invoiceSettings,
      firmPhone: normalizePrefilledPhone(invoiceSettings.firmPhone),
    });
    setPhoneError('');
  }, [invoiceSettings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidTenDigitPhone(form.firmPhone)) {
      setPhoneError('Phone number must be exactly 10 digits.');
      return;
    }
    setPhoneError('');
    setSaving(true);
    await saveInvoiceSettings(form);
    setSaving(false);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-xs">
      {/* Firm / Billing Profile */}
      <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
        <div className="pb-2.5 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-900">Organization & Billing Profile</h3>
          <p className="text-[11px] text-slate-500">
            Displayed on generated invoices and PDF exports
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Firm / Business Name</label>
            <input
              type="text"
              required
              value={form.firmName}
              onChange={(e) => setForm({ ...form, firmName: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Tagline</label>
            <input
              type="text"
              value={form.firmTagline || ''}
              onChange={(e) => setForm({ ...form, firmTagline: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Firm GSTIN</label>
            <input
              type="text"
              value={form.firmGstin}
              onChange={(e) => setForm({ ...form, firmGstin: e.target.value.toUpperCase() })}
              placeholder="27XXXXX0000X1Z5"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs uppercase"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">State</label>
            <select
              value={form.firmState}
              onChange={(e) => setForm({ ...form, firmState: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs cursor-pointer"
            >
              {INDIAN_STATES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Billing Email</label>
            <input
              type="email"
              value={form.firmEmail}
              onChange={(e) => setForm({ ...form, firmEmail: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Phone</label>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={10}
              minLength={10}
              pattern="\d{10}"
              placeholder="10-digit phone number"
              value={form.firmPhone}
              onChange={(e) => {
                setPhoneError('');
                setForm({ ...form, firmPhone: sanitizePhoneInput(e.target.value) });
              }}
              className={`w-full px-3 py-2 rounded-xl border text-xs ${
                phoneError || (form.firmPhone.length > 0 && form.firmPhone.length < 10)
                  ? 'border-rose-300'
                  : 'border-slate-200'
              }`}
            />
            {(phoneError || (form.firmPhone.length > 0 && form.firmPhone.length < 10)) && (
              <p className="mt-1 text-[11px] text-rose-600">
                {phoneError || `Phone number must be 10 digits (${form.firmPhone.length}/10)`}
              </p>
            )}
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block font-bold text-slate-700 mb-1">Billing Address</label>
            <input
              type="text"
              value={form.firmAddress}
              onChange={(e) => setForm({ ...form, firmAddress: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Numbering & Defaults */}
      <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
        <div className="pb-2.5 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-900">Numbering, Tax & Bank Details</h3>
          <p className="text-[11px] text-slate-500">
            Configure invoice auto-numbering and default payment preferences
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Invoice Prefix</label>
            <input
              type="text"
              value={form.invoicePrefix}
              onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Next Sequence #</label>
            <input
              type="number"
              min="1"
              value={form.nextSequenceNumber}
              onChange={(e) =>
                setForm({ ...form, nextSequenceNumber: Math.max(1, Number(e.target.value)) })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Default Payment Terms</label>
            <select
              value={form.defaultPaymentTerms}
              onChange={(e) => setForm({ ...form, defaultPaymentTerms: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs cursor-pointer"
            >
              {PAYMENT_TERMS_OPTIONS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Default Tax Rate (%)</label>
            <select
              value={form.defaultTaxRate}
              onChange={(e) => setForm({ ...form, defaultTaxRate: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs cursor-pointer"
            >
              {TAX_RATE_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {r}%
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Bank Name</label>
            <input
              type="text"
              value={form.bankName || ''}
              onChange={(e) => setForm({ ...form, bankName: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Account Number</label>
            <input
              type="text"
              value={form.bankAccountNumber || ''}
              onChange={(e) => setForm({ ...form, bankAccountNumber: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">IFSC Code</label>
            <input
              type="text"
              value={form.bankIfsc || ''}
              onChange={(e) => setForm({ ...form, bankIfsc: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs uppercase"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">UPI ID</label>
            <input
              type="text"
              value={form.upiId || ''}
              onChange={(e) => setForm({ ...form, upiId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Default Invoice Notes</label>
            <textarea
              rows={2}
              value={form.defaultNotes || ''}
              onChange={(e) => setForm({ ...form, defaultNotes: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Default Terms & Conditions</label>
            <textarea
              rows={2}
              value={form.defaultTerms || ''}
              onChange={(e) => setForm({ ...form, defaultTerms: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </div>
    </form>
  );
};

