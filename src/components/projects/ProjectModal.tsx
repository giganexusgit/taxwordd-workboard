import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { Project, ProjectStatus } from '../../types';
import {
  sanitizePhoneInput,
  normalizePrefilledPhone,
  isValidTenDigitPhone,
} from '../../utils/phoneUtils';
import {
  GSTIN_REGEX,
  lookupGstinDetails,
  sanitizeGstinInput,
} from '../../services/gstService';
import { INDIAN_STATES } from '../../data/seedInvoices';
import { X, AlertCircle, CheckCircle2, Loader2, Search } from 'lucide-react';

interface ProjectModalProps {
  project: Project | null;
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (project: Project) => void;
}

export const ProjectModal: React.FC<ProjectModalProps> = ({ project, isOpen, onClose, onCreated }) => {
  const { createProject, updateProject, teams } = useApp();

  const [entryMode, setEntryMode] = useState<'MANUAL' | 'GST'>('MANUAL');
  const [projectName, setProjectName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [clientName, setClientName] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('ACTIVE');
  const [gstin, setGstin] = useState('');
  const [state, setState] = useState('');
  const [billingAddress, setBillingAddress] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [description, setDescription] = useState('');
  const [fetchingGst, setFetchingGst] = useState(false);
  const [gstNotice, setGstNotice] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isEditing = !!project;

  useEffect(() => {
    if (project) {
      setEntryMode('MANUAL');
      setProjectName(project.projectName);
      setCompanyName(project.companyName || '');
      setClientName(project.clientName);
      setStatus(project.status);
      setGstin(project.gstin || '');
      setState(project.state || '');
      setBillingAddress(project.billingAddress || '');
      setWhatsappNumber(normalizePrefilledPhone(project.whatsappNumber));
      setDescription(project.description || '');
      setGstNotice(null);
      setError('');
    } else {
      setEntryMode('MANUAL');
      setProjectName('');
      setCompanyName('');
      setClientName('');
      setStatus('ACTIVE');
      setGstin('');
      setState('');
      setBillingAddress('');
      setWhatsappNumber('');
      setDescription('');
      setGstNotice(null);
      setError('');
    }
  }, [project, isOpen]);

  const handleFetchGst = async (rawValue?: string) => {
    const target = sanitizeGstinInput(rawValue ?? gstin);
    setGstin(target);
    setGstNotice(null);

    if (!target) {
      setGstNotice({ type: 'error', text: 'Please enter a 15-character GSTIN.' });
      return;
    }

    setFetchingGst(true);
    const res = await lookupGstinDetails(target);
    setFetchingGst(false);

    if (!res.ok) {
      setGstNotice({ type: 'error', text: res.message });
      return;
    }

    if (res.tradeName || res.legalName) {
      setProjectName(res.tradeName || res.legalName || '');
      setCompanyName(res.legalName || res.tradeName || '');
    }
    if (res.state) setState(res.state);
    if (res.billingAddress) setBillingAddress(res.billingAddress);
    if (res.gstStatus) {
      setStatus(res.gstStatus.toLowerCase() === 'active' ? 'ACTIVE' : 'ON_HOLD');
    }

    setGstNotice({
      type: res.source === 'api' ? 'success' : 'info',
      text: res.message,
    });
  };

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!projectName.trim()) return setError('Party name is required');
    if (!clientName.trim()) return setError('Client / Group name is required');
    if (!isValidTenDigitPhone(whatsappNumber)) {
      return setError('WhatsApp number must be exactly 10 digits');
    }

    const partyDetails = {
      projectName: projectName.trim(),
      clientName: clientName.trim(),
      status,
      companyName: (companyName || projectName).trim() || undefined,
      gstin: gstin.trim().toUpperCase() || undefined,
      state: state.trim() || undefined,
      billingAddress: billingAddress.trim() || undefined,
      whatsappNumber: whatsappNumber.trim() || undefined,
      description: description.trim(),
    };

    setLoading(true);
    let res;
    if (isEditing && project) {
      res = await updateProject(project.id, partyDetails);
    } else {
      res = await createProject(partyDetails);
    }
    setLoading(false);

    if (res.success) {
      if (!isEditing && res.project && onCreated) {
        onCreated(res.project);
      }
      onClose();
    } else {
      setError(res.message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
      <div
        id="modal-project"
        className="w-full max-w-md max-h-[90vh] bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {isEditing ? 'Edit Party Details' : 'Create New Party'}
            </h2>
            <p className="text-xs text-slate-500">Track initiatives and deliverables under structured party accounts</p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs overflow-y-auto">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* 2-Mode Switcher & GSTIN Lookup temporarily commented out for later use
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200/70">
            <button
              type="button"
              onClick={() => {
                setEntryMode('MANUAL');
                setGstNotice(null);
              }}
              className={`py-1.5 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                entryMode === 'MANUAL'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Manual Entry
            </button>
            <button
              type="button"
              onClick={() => setEntryMode('GST')}
              className={`py-1.5 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                entryMode === 'GST'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Fetch via GST Number
            </button>
          </div>

          {entryMode === 'GST' && (
            <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200/80 space-y-2.5">
              <label htmlFor="input-project-gstin-lookup" className="block font-bold text-slate-800">
                Enter GSTIN to Auto-Fetch Details
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="input-project-gstin-lookup"
                  type="text"
                  maxLength={15}
                  placeholder="e.g. 27AABCU9603R1ZM"
                  value={gstin}
                  onChange={(e) => {
                    const cleaned = sanitizeGstinInput(e.target.value);
                    setGstin(cleaned);
                    if (cleaned.length === 15 && GSTIN_REGEX.test(cleaned)) {
                      void handleFetchGst(cleaned);
                    }
                  }}
                  className="flex-1 px-3 py-2 rounded-xl border border-blue-200 bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-xs uppercase font-mono"
                />
                <button
                  type="button"
                  disabled={fetchingGst || gstin.length !== 15}
                  onClick={() => void handleFetchGst()}
                  className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {fetchingGst ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Search className="w-3.5 h-3.5" />
                  )}
                  <span>{fetchingGst ? 'Fetching...' : 'Fetch'}</span>
                </button>
              </div>
              {gstNotice && (
                <div
                  className={`p-2.5 rounded-lg text-[11px] flex items-start gap-2 border ${
                    gstNotice.type === 'error'
                      ? 'bg-rose-50 border-rose-200 text-rose-700'
                      : gstNotice.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-white border-blue-200 text-slate-700'
                  }`}
                >
                  {gstNotice.type === 'error' ? (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-600" />
                  )}
                  <span>{gstNotice.text}</span>
                </div>
              )}
            </div>
          )}
          */}

          <div>
            <label htmlFor="input-project-name" className="block font-bold text-slate-700 mb-1">
              Party Name <span className="text-rose-500">*</span>
            </label>
            <input
              id="input-project-name"
              type="text"
              required
              placeholder="e.g. Reliance Industries / Sharma & Co"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-xs"
            />
          </div>

          <div>
            <label htmlFor="select-project-client" className="block font-bold text-slate-700 mb-1">
              Client / Group Name <span className="text-rose-500">*</span>
            </label>
            <select
              id="select-project-client"
              required
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-xs bg-white"
            >
              <option value="" disabled>
                {teams.length > 0 ? 'Select a team / group...' : 'No teams available'}
              </option>
              {clientName && !teams.some((t) => t.name === clientName) && (
                <option value={clientName}>{clientName}</option>
              )}
              {teams.map((team) => (
                <option key={team.id} value={team.name}>
                  {team.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="select-project-status" className="block font-bold text-slate-700 mb-1">
              Party Operational Status <span className="text-rose-500">*</span>
            </label>
            <select
              id="select-project-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as ProjectStatus)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-xs bg-white"
            >
              <option value="ACTIVE">Active (Ongoing operations)</option>
              <option value="COMPLETED">Completed</option>
              <option value="ON_HOLD">On Hold</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </div>

          <div>
            <label htmlFor="input-project-whatsapp" className="block font-medium text-slate-600 mb-1">
              WhatsApp Number (Optional)
            </label>
            <input
              id="input-project-whatsapp"
              type="tel"
              inputMode="numeric"
              maxLength={10}
              minLength={10}
              pattern="\d{10}"
              placeholder="10-digit mobile number"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(sanitizePhoneInput(e.target.value))}
              className={`w-full px-3 py-2 rounded-xl border focus:outline-hidden focus:ring-2 text-xs ${
                whatsappNumber.length > 0 && whatsappNumber.length < 10
                  ? 'border-rose-300 focus:ring-rose-500/20 focus:border-rose-500'
                  : 'border-slate-200 focus:ring-blue-500/20 focus:border-blue-500'
              }`}
            />
            {whatsappNumber.length > 0 && whatsappNumber.length < 10 && (
              <p className="mt-1 text-[11px] text-rose-600">
                WhatsApp number must be 10 digits ({whatsappNumber.length}/10)
              </p>
            )}
          </div>

          {entryMode === 'MANUAL' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="input-project-gstin" className="block font-medium text-slate-600 mb-1">
                  GSTIN (Optional)
                </label>
                <input
                  id="input-project-gstin"
                  type="text"
                  maxLength={15}
                  placeholder="27AABCU9603R1ZM"
                  value={gstin}
                  onChange={(e) => setGstin(sanitizeGstinInput(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-xs uppercase font-mono"
                />
              </div>
              <div>
                <label htmlFor="select-project-state" className="block font-medium text-slate-600 mb-1">
                  State (Optional)
                </label>
                <select
                  id="select-project-state"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-xs bg-white"
                >
                  <option value="">Select state...</option>
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {entryMode === 'GST' && (
            <div>
              <label htmlFor="select-project-state-gst" className="block font-medium text-slate-600 mb-1">
                State
              </label>
              <select
                id="select-project-state-gst"
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-xs bg-white"
              >
                <option value="">Select state...</option>
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          )}

          {(entryMode === 'GST' || billingAddress) && (
            <div>
              <label htmlFor="input-project-address" className="block font-medium text-slate-600 mb-1">
                Billing Address (Optional)
              </label>
              <input
                id="input-project-address"
                type="text"
                placeholder="Street, City, State, PIN Code"
                value={billingAddress}
                onChange={(e) => setBillingAddress(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-xs"
              />
            </div>
          )}

          <div>
            <label htmlFor="input-project-description" className="block font-medium text-slate-600 mb-1">
              Scope / Notes (Optional)
            </label>
            <textarea
              id="input-project-description"
              rows={2}
              placeholder="Strategic goals, compliance requirements, or client context..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-xs"
            />
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              id="btn-submit-project"
              type="submit"
              disabled={loading}
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-xs transition-colors flex items-center gap-2"
            >
              {loading ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Party'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
