import React, { useState } from 'react';
import { GSTRemarkRecord } from '../../types/gst';
import { MessageSquareText, Send } from 'lucide-react';

interface GSTRemarkHistoryProps {
  remarks: GSTRemarkRecord[];
  onAddRemark: (data: {
    remark: string;
    category: GSTRemarkRecord['category'];
  }) => Promise<void>;
}

export const GSTRemarkHistory: React.FC<GSTRemarkHistoryProps> = ({
  remarks,
  onAddRemark,
}) => {
  const [remark, setRemark] = useState('');
  const [category, setCategory] = useState<GSTRemarkRecord['category']>('GENERAL');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remark.trim()) return;
    setSaving(true);
    try {
      await onAddRemark({ remark: remark.trim(), category });
      setRemark('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <MessageSquareText className="w-4 h-4 text-blue-600" />
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
          Remarks &amp; Version History ({remarks.length})
        </h4>
      </div>

      <form onSubmit={handleSubmit} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <label className="text-[11px] font-semibold text-slate-600">Add New Remark</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as GSTRemarkRecord['category'])}
            className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-700"
          >
            <option value="GENERAL">General</option>
            <option value="FILING">Filing</option>
            <option value="RECONCILIATION">Reconciliation (2B/2A)</option>
            <option value="CLIENT_FOLLOWUP">Client Follow-up</option>
            <option value="TDS_F7">TDS / F7</option>
          </select>
        </div>
        <textarea
          rows={2}
          required
          value={remark}
          onChange={(e) => setRemark(e.target.value)}
          placeholder="Add compliance note, client follow-up, or reconciliation remark..."
          className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving || !remark.trim()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Remark'}
          </button>
        </div>
      </form>

      {remarks.length === 0 ? (
        <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
          No remarks added yet.
        </div>
      ) : (
        <div className="space-y-2.5">
          {remarks.map((r) => (
            <div
              key={r.id}
              className="p-3 rounded-xl border border-slate-200/80 bg-white shadow-2xs text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
                    v{r.version}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                    {r.category}
                  </span>
                </div>
                <span className="text-[10px] text-slate-400">
                  {new Date(r.createdAt).toLocaleString()}
                </span>
              </div>
              <p className="text-slate-700 mt-2 leading-relaxed">{r.remark}</p>
              <p className="text-[10px] text-slate-400 mt-1.5">By {r.createdByName}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
