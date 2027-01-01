import React, { useState, useEffect } from 'react';
import { GSTPortalCredential } from '../../types/gst';
import { sanitizeGstinInput } from '../../services/gstService';
import { Project } from '../../types';
import {
  KeyRound,
  X,
  Eye,
  EyeOff,
  Copy,
  Plus,
  Pencil,
  ShieldCheck,
  Search,
} from 'lucide-react';

interface GSTPortalCredentialsProps {
  isOpen: boolean;
  onClose: () => void;
  credentials: GSTPortalCredential[];
  projects: Project[];
  onSave: (input: {
    id?: string;
    clientId?: string;
    clientName: string;
    gstin: string;
    username: string;
    plainPassword: string;
    registeredMobile?: string;
    registeredEmail?: string;
    notes?: string;
  }) => Promise<void>;
  onRevealCredential: (credentialId: string) => Promise<string>;
  onNotify: (msg: string) => void;
}

export const GSTPortalCredentials: React.FC<GSTPortalCredentialsProps> = ({
  isOpen,
  onClose,
  credentials,
  projects,
  onSave,
  onRevealCredential,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [revealedSecrets, setRevealedSecrets] = useState<Record<string, string>>({});
  const [revealingId, setRevealingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [clientId, setClientId] = useState('');
  const [clientName, setClientName] = useState('');
  const [gstin, setGstin] = useState('');
  const [username, setUsername] = useState('');
  const [plainPassword, setPlainPassword] = useState('');
  const [registeredMobile, setRegisteredMobile] = useState('');
  const [registeredEmail, setRegisteredEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setRevealedSecrets({});
      setRevealingId(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const resetForm = () => {
    setEditingId(null);
    setClientId('');
    setClientName('');
    setGstin('');
    setUsername('');
    setPlainPassword('');
    setRegisteredMobile('');
    setRegisteredEmail('');
    setNotes('');
    setShowForm(false);
  };

  const startEdit = (cred: GSTPortalCredential) => {
    setEditingId(cred.id);
    setClientId(cred.clientId || '');
    setClientName(cred.clientName);
    setGstin(cred.gstin);
    setUsername(cred.username);
    setPlainPassword('');
    setRegisteredMobile(cred.registeredMobile || '');
    setRegisteredEmail(cred.registeredEmail || '');
    setNotes(cred.notes || '');
    setShowForm(true);
  };

  const handleSelectProject = (pid: string) => {
    setClientId(pid);
    const found = projects.find((p) => p.id === pid);
    if (found) {
      setClientName(found.clientName || found.companyName || found.projectName);
      if (found.gstin) setGstin(sanitizeGstinInput(found.gstin));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim() || !gstin.trim() || !username.trim()) return;
    setSaving(true);
    try {
      await onSave({
        id: editingId || undefined,
        clientId: clientId || undefined,
        clientName: clientName.trim(),
        gstin: sanitizeGstinInput(gstin),
        username: username.trim(),
        plainPassword,
        registeredMobile: registeredMobile.trim() || undefined,
        registeredEmail: registeredEmail.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  const toggleReveal = async (cred: GSTPortalCredential) => {
    if (revealedSecrets[cred.id] !== undefined) {
      setRevealedSecrets((prev) => {
        const next = { ...prev };
        delete next[cred.id];
        return next;
      });
      return;
    }
    setRevealingId(cred.id);
    try {
      const secret = await onRevealCredential(cred.id);
      setRevealedSecrets((prev) => ({ ...prev, [cred.id]: secret }));
    } catch (err: any) {
      onNotify(err?.message || 'Unable to reveal credential');
    } finally {
      setRevealingId(null);
    }
  };

  const copyPassword = async (cred: GSTPortalCredential) => {
    try {
      const secret =
        revealedSecrets[cred.id] !== undefined
          ? revealedSecrets[cred.id]
          : await onRevealCredential(cred.id);
      await navigator.clipboard.writeText(secret);
      onNotify('Password copied to clipboard');
    } catch (err: any) {
      onNotify(err?.message || 'Unable to copy Password');
    }
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`${label} copied to clipboard`);
    } catch {
      onNotify(`Unable to copy ${label}`);
    }
  };

  const filtered = credentials.filter((c) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      c.clientName.toLowerCase().includes(q) ||
      c.gstin.toLowerCase().includes(q) ||
      c.username.toLowerCase().includes(q)
    );
  });

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center">
              <KeyRound className="w-4 h-4 text-blue-600" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Secure GST Portal Credential Vault
              </h3>
              <p className="text-[11px] text-slate-500">
                Passwords are masked by default and every reveal is recorded in the audit log
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="px-5 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by client, GSTIN, or portal username..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              resetForm();
              setShowForm(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Portal Credential
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {showForm && (
            <form
              onSubmit={handleSubmit}
              className="p-4 rounded-2xl border border-blue-200 bg-blue-50/30 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">
                  {editingId ? 'Update Portal Credential' : 'New GST Portal Credential'}
                </span>
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Quick-fill Party (Optional)
                  </label>
                  <select
                    value={clientId}
                    onChange={(e) => handleSelectProject(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                  >
                    <option value="">-- Select Party --</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.clientName} {p.gstin ? `(${p.gstin})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Client Name *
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
                    GSTIN *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={15}
                    value={gstin}
                    onChange={(e) => setGstin(sanitizeGstinInput(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    GST Portal Username *
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {editingId ? 'New Password (leave blank to keep)' : 'Portal Password *'}
                  </label>
                  <input
                    type="password"
                    required={!editingId}
                    value={plainPassword}
                    onChange={(e) => setPlainPassword(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Registered Mobile (OTP)
                  </label>
                  <input
                    type="text"
                    value={registeredMobile}
                    onChange={(e) => setRegisteredMobile(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Registered Email
                  </label>
                  <input
                    type="email"
                    value={registeredEmail}
                    onChange={(e) => setRegisteredEmail(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Notes (EVC / DSC / Authorized Signatory)
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  {saving ? 'Saving...' : editingId ? 'Update Credential' : 'Save Credential'}
                </button>
              </div>
            </form>
          )}

          {filtered.length === 0 ? (
            <div className="p-10 text-center rounded-2xl border border-dashed border-slate-200 text-xs text-slate-400">
              No GST portal credentials stored yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filtered.map((cred) => {
                const isRevealed = revealedSecrets[cred.id] !== undefined;
                const secret = revealedSecrets[cred.id] || '';
                return (
                  <div
                    key={cred.id}
                    className="p-4 rounded-2xl border border-slate-200/80 bg-white shadow-2xs space-y-2.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-slate-900">{cred.clientName}</h4>
                        <p className="font-mono text-[11px] text-slate-500">{cred.gstin}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(cred)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                          title="Edit"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">Username:</span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-semibold text-slate-800">{cred.username}</span>
                          <button
                            type="button"
                            onClick={() => copyText(cred.username, 'Username')}
                            className="text-slate-400 hover:text-blue-600 cursor-pointer"
                            title="Copy username"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">Password:</span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-semibold text-slate-800">
                            {isRevealed ? secret || '—' : '••••••••••••'}
                          </span>
                          <button
                            type="button"
                            disabled={revealingId === cred.id}
                            onClick={() => toggleReveal(cred)}
                            className="text-slate-400 hover:text-blue-600 cursor-pointer"
                            title={isRevealed ? 'Hide password' : 'Reveal password'}
                          >
                            {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => copyPassword(cred)}
                            className="text-slate-400 hover:text-blue-600 cursor-pointer"
                            title="Copy password"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {(cred.registeredMobile || cred.registeredEmail || cred.notes) && (
                      <div className="text-[11px] text-slate-500 space-y-0.5">
                        {cred.registeredMobile && <p>OTP Mobile: {cred.registeredMobile}</p>}
                        {cred.registeredEmail && <p>Email: {cred.registeredEmail}</p>}
                        {cred.notes && <p className="text-slate-600">{cred.notes}</p>}
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[10px] text-slate-400">
                      <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                        <ShieldCheck className="w-3 h-3" />
                        Updated by {cred.updatedByName}
                      </span>
                      <span>{new Date(cred.updatedAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
