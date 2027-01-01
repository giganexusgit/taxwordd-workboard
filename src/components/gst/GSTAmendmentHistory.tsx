import React, { useState } from 'react';
import { GSTAmendmentRecord } from '../../types/gst';
import { History, Plus } from 'lucide-react';

interface GSTAmendmentHistoryProps {
  amendments: GSTAmendmentRecord[];
  onAddAmendment: (data: {
    returnType: GSTAmendmentRecord['returnType'];
    fieldChanged: string;
    previousValue: string;
    newValue: string;
    reason: string;
  }) => Promise<void>;
}

export const GSTAmendmentHistory: React.FC<GSTAmendmentHistoryProps> = ({
  amendments,
  onAddAmendment,
}) => {
  const [showAdd, setShowAdd] = useState(false);
  const [returnType, setReturnType] = useState<GSTAmendmentRecord['returnType']>('GSTR-3B');
  const [fieldChanged, setFieldChanged] = useState('');
  const [previousValue, setPreviousValue] = useState('');
  const [newValue, setNewValue] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fieldChanged.trim() || !reason.trim()) return;
    setSaving(true);
    try {
      await onAddAmendment({
        returnType,
        fieldChanged: fieldChanged.trim(),
        previousValue: previousValue.trim(),
        newValue: newValue.trim(),
        reason: reason.trim(),
      });
      setFieldChanged('');
      setPreviousValue('');
      setNewValue('');
      setReason('');
      setShowAdd(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-blue-600" />
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Amendments &amp; Version History ({amendments.length})
          </h4>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Log Amendment
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleSubmit}
          className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Return Type
              </label>
              <select
                value={returnType}
                onChange={(e) => setReturnType(e.target.value as GSTAmendmentRecord['returnType'])}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
              >
                <option value="GSTR-1">GSTR-1</option>
                <option value="GSTR-2B">GSTR-2B</option>
                <option value="GSTR-2A">GSTR-2A</option>
                <option value="GSTR-3B">GSTR-3B</option>
                <option value="GENERAL">General</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Field / Section Amended
              </label>
              <input
                type="text"
                required
                value={fieldChanged}
                onChange={(e) => setFieldChanged(e.target.value)}
                placeholder="e.g. B2B Taxable Value"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Previous Value
              </label>
              <input
                type="text"
                value={previousValue}
                onChange={(e) => setPreviousValue(e.target.value)}
                placeholder="Old value"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                New Value
              </label>
              <input
                type="text"
                value={newValue}
                onChange={(e) => setNewValue(e.target.value)}
                placeholder="Amended value"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Amendment Reason
            </label>
            <textarea
              required
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why this amendment was recorded..."
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Amendment'}
            </button>
          </div>
        </form>
      )}

      {amendments.length === 0 ? (
        <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
          No amendments recorded yet.
        </div>
      ) : (
        <div className="space-y-2.5">
          {amendments.map((a) => (
            <div
              key={a.id}
              className="p-3 rounded-xl border border-slate-200/80 bg-white shadow-2xs text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                    v{a.version}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-semibold">
                    {a.returnType}
                  </span>
                  <span className="font-semibold text-slate-900">{a.fieldChanged}</span>
                </div>
                <span className="text-[10px] text-slate-400">
                  {new Date(a.createdAt).toLocaleString()}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 line-through">
                  {a.previousValue || '—'}
                </span>
                <span className="text-slate-400">→</span>
                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">
                  {a.newValue || '—'}
                </span>
              </div>
              <p className="text-slate-600 mt-1.5">{a.reason}</p>
              <p className="text-[10px] text-slate-400 mt-1">Amended by {a.amendedByName}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
