import React, { useState, useEffect } from 'react';
import { CustomFieldConfig, CustomFieldType } from '../../types';
import { useApp } from '../../context/AppContext';
import { generateId } from '../../utils/idUtils';
import { slugifyFieldKey } from '../../services/customFieldService';
import {
  X,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  SlidersHorizontal,
  AlertCircle,
  Loader2,
} from 'lucide-react';

interface CustomizeFieldsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const FIELD_TYPE_OPTIONS: { value: CustomFieldType; label: string }[] = [
  { value: 'text', label: 'Text' },
  { value: 'number', label: 'Number' },
  { value: 'date', label: 'Date' },
  { value: 'dropdown', label: 'Dropdown' },
  { value: 'checkbox', label: 'Checkbox' },
  { value: 'textarea', label: 'Textarea' },
];

export const CustomizeFieldsModal: React.FC<CustomizeFieldsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { customFieldConfigs, saveCustomFieldConfigs } = useApp();

  const [fields, setFields] = useState<CustomFieldConfig[]>([]);
  const [optionsInputMap, setOptionsInputMap] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      const sorted = [...customFieldConfigs].sort((a, b) => a.sortOrder - b.sortOrder);
      setFields(sorted);
      const optMap: Record<string, string> = {};
      sorted.forEach((f) => {
        optMap[f.id] = (f.options || []).join(', ');
      });
      setOptionsInputMap(optMap);
      setError('');
    }
  }, [isOpen, customFieldConfigs]);

  if (!isOpen) return null;

  const handleAddField = () => {
    const id = generateId('cf');
    const now = new Date().toISOString();
    const newField: CustomFieldConfig = {
      id,
      entityType: 'INVOICE',
      fieldKey: `custom_field_${fields.length + 1}`,
      label: '',
      fieldType: 'text',
      required: false,
      enabled: true,
      options: [],
      placeholder: '',
      sortOrder: fields.length,
      createdAt: now,
      updatedAt: now,
    };
    setFields((prev) => [...prev, newField]);
    setOptionsInputMap((prev) => ({ ...prev, [id]: '' }));
  };

  const handleUpdateField = (id: string, patch: Partial<CustomFieldConfig>) => {
    setFields((prev) =>
      prev.map((f) => {
        if (f.id !== id) return f;
        const next = { ...f, ...patch };
        if (patch.label !== undefined && (!f.fieldKey || f.fieldKey.startsWith('custom_field_'))) {
          next.fieldKey = slugifyFieldKey(patch.label);
        }
        return next;
      })
    );
  };

  const handleMove = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= fields.length) return;
    setFields((prev) => {
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[target];
      copy[target] = temp;
      return copy.map((f, i) => ({ ...f, sortOrder: i }));
    });
  };

  const handleRemoveField = (id: string) => {
    setFields((prev) => prev.filter((f) => f.id !== id).map((f, i) => ({ ...f, sortOrder: i })));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const prepared = fields.map((f, idx) => {
      const rawOpts = optionsInputMap[f.id] || '';
      const parsedOpts = rawOpts
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      return {
        ...f,
        fieldKey: f.fieldKey || slugifyFieldKey(f.label),
        options: f.fieldType === 'dropdown' ? parsedOpts : [],
        sortOrder: idx,
      };
    });

    setSaving(true);
    const res = await saveCustomFieldConfigs(prepared);
    setSaving(false);

    if (res.success) {
      onClose();
    } else {
      setError(res.message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Customize Invoice Fields</h3>
              <p className="text-[11px] text-slate-500">
                Add, reorder, or configure dynamic custom fields for invoices
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700">
              Configured Fields ({fields.length})
            </span>
            <button
              type="button"
              onClick={handleAddField}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Custom Field</span>
            </button>
          </div>

          {fields.length === 0 ? (
            <div className="p-8 rounded-2xl border border-dashed border-slate-200 text-center space-y-2">
              <p className="text-xs font-semibold text-slate-700">No custom fields configured yet</p>
              <p className="text-[11px] text-slate-500">
                Click &quot;Add Custom Field&quot; to add fields like PO Number, Filing Period, or Engagement Partner.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {fields.map((field, idx) => (
                <div
                  key={field.id}
                  className={`p-3.5 rounded-xl border text-xs space-y-3 ${
                    field.enabled
                      ? 'bg-slate-50/70 border-slate-200'
                      : 'bg-slate-100/60 border-slate-200/70 opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-700">Field #{idx + 1}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMove(idx, -1)}
                        className="p-1 rounded-lg text-slate-500 hover:bg-white disabled:opacity-40 cursor-pointer"
                        title="Move Up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === fields.length - 1}
                        onClick={() => handleMove(idx, 1)}
                        className="p-1 rounded-lg text-slate-500 hover:bg-white disabled:opacity-40 cursor-pointer"
                        title="Move Down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveField(field.id)}
                        className="p-1 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                        title="Delete Field"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">
                        Field Label <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={field.label}
                        onChange={(e) => handleUpdateField(field.id, { label: e.target.value })}
                        placeholder="e.g. Assessment Year"
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Field Type</label>
                      <select
                        value={field.fieldType}
                        onChange={(e) =>
                          handleUpdateField(field.id, {
                            fieldType: e.target.value as CustomFieldType,
                          })
                        }
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs cursor-pointer"
                      >
                        {FIELD_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Placeholder</label>
                      <input
                        type="text"
                        value={field.placeholder || ''}
                        onChange={(e) =>
                          handleUpdateField(field.id, { placeholder: e.target.value })
                        }
                        placeholder="Optional hint..."
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
                      />
                    </div>
                  </div>

                  {field.fieldType === 'dropdown' && (
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">
                        Dropdown Options (comma-separated) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={optionsInputMap[field.id] ?? ''}
                        onChange={(e) =>
                          setOptionsInputMap((prev) => ({ ...prev, [field.id]: e.target.value }))
                        }
                        placeholder="e.g. FY 2025-26, FY 2026-27, FY 2027-28"
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    <label className="flex items-center gap-1.5 cursor-pointer font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={field.enabled}
                        onChange={(e) =>
                          handleUpdateField(field.id, { enabled: e.target.checked })
                        }
                        className="rounded border-slate-300 text-blue-600 cursor-pointer"
                      />
                      <span>Enabled</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={field.required}
                        onChange={(e) =>
                          handleUpdateField(field.id, { required: e.target.checked })
                        }
                        className="rounded border-slate-300 text-blue-600 cursor-pointer"
                      />
                      <span>Required</span>
                    </label>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{saving ? 'Saving...' : 'Save Configuration'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
