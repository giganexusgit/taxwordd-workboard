import React from 'react';
import { CustomFieldConfig } from '../../types';
import { SlidersHorizontal } from 'lucide-react';

interface DynamicCustomFieldsProps {
  configs: CustomFieldConfig[];
  values: Record<string, string | number | boolean>;
  errors?: Record<string, string>;
  onChange: (fieldKey: string, value: string | number | boolean) => void;
  onOpenCustomize?: () => void;
}

export const DynamicCustomFields: React.FC<DynamicCustomFieldsProps> = ({
  configs,
  values,
  errors = {},
  onChange,
  onOpenCustomize,
}) => {
  const activeFields = [...configs]
    .filter((c) => c.enabled)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  if (activeFields.length === 0) {
    return null;
  }

  return (
    <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
      <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
            <SlidersHorizontal className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Additional Information</h3>
            <p className="text-[11px] text-slate-500">
              Custom fields configured for your organization&apos;s invoices
            </p>
          </div>
        </div>

        {onOpenCustomize && (
          <button
            type="button"
            onClick={onOpenCustomize}
            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Customize</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
        {activeFields.map((field) => {
          const val = values[field.fieldKey];
          const err = errors[field.fieldKey];
          const baseInputClass = `w-full px-3 py-2 rounded-xl border bg-white focus:outline-hidden focus:ring-2 text-xs ${
            err
              ? 'border-rose-400 focus:ring-rose-500/20'
              : 'border-slate-200 focus:ring-blue-500/20'
          }`;

          if (field.fieldType === 'checkbox') {
            return (
              <div
                key={field.id}
                className="flex flex-col justify-center p-2.5 rounded-xl border border-slate-200/80 bg-slate-50/50"
              >
                <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={val === true}
                    onChange={(e) => onChange(field.fieldKey, e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer"
                  />
                  <span>
                    {field.label}
                    {field.required && <span className="text-rose-500 ml-0.5">*</span>}
                  </span>
                </label>
                {err && <p className="text-[11px] text-rose-600 mt-1">{err}</p>}
              </div>
            );
          }

          if (field.fieldType === 'textarea') {
            return (
              <div key={field.id} className="md:col-span-2 lg:col-span-3">
                <label className="block font-bold text-slate-700 mb-1">
                  {field.label}
                  {field.required && <span className="text-rose-500 ml-0.5">*</span>}
                </label>
                <textarea
                  rows={2}
                  value={val !== undefined && val !== null ? String(val) : ''}
                  onChange={(e) => onChange(field.fieldKey, e.target.value)}
                  placeholder={field.placeholder || `Enter ${field.label.toLowerCase()}...`}
                  className={baseInputClass}
                />
                {err && <p className="text-[11px] text-rose-600 mt-1">{err}</p>}
              </div>
            );
          }

          if (field.fieldType === 'dropdown') {
            return (
              <div key={field.id}>
                <label className="block font-bold text-slate-700 mb-1">
                  {field.label}
                  {field.required && <span className="text-rose-500 ml-0.5">*</span>}
                </label>
                <select
                  value={val !== undefined && val !== null ? String(val) : ''}
                  onChange={(e) => onChange(field.fieldKey, e.target.value)}
                  className={`${baseInputClass} cursor-pointer`}
                >
                  <option value="">Select {field.label}...</option>
                  {(field.options || []).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                {err && <p className="text-[11px] text-rose-600 mt-1">{err}</p>}
              </div>
            );
          }

          return (
            <div key={field.id}>
              <label className="block font-bold text-slate-700 mb-1">
                {field.label}
                {field.required && <span className="text-rose-500 ml-0.5">*</span>}
              </label>
              <input
                type={field.fieldType}
                value={val !== undefined && val !== null ? String(val) : ''}
                onChange={(e) =>
                  onChange(
                    field.fieldKey,
                    field.fieldType === 'number'
                      ? e.target.value === ''
                        ? ''
                        : Number(e.target.value)
                      : e.target.value
                  )
                }
                placeholder={field.placeholder || `Enter ${field.label.toLowerCase()}...`}
                className={baseInputClass}
              />
              {err && <p className="text-[11px] text-rose-600 mt-1">{err}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
};
