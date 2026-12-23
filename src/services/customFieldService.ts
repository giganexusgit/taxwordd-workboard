import { CustomFieldConfig, CustomFieldType, User } from '../types';
import { storageService } from './storageService';
import { generateId } from '../utils/idUtils';

export interface CustomFieldSaveResult {
  success: boolean;
  message: string;
  configs?: CustomFieldConfig[];
}

export function slugifyFieldKey(label: string): string {
  const base = label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return base || `field_${Date.now().toString(36)}`;
}

export function validateCustomFieldValues(
  configs: CustomFieldConfig[],
  values: Record<string, string | number | boolean>
): { valid: boolean; errors: Record<string, string>; firstError?: string } {
  const errors: Record<string, string> = {};
  const activeFields = configs
    .filter((c) => c.enabled)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  for (const field of activeFields) {
    if (!field.required) continue;
    const val = values[field.fieldKey];
    if (field.fieldType === 'checkbox') {
      if (val !== true) {
        errors[field.fieldKey] = `${field.label} must be checked.`;
      }
    } else if (field.fieldType === 'number') {
      if (val === undefined || val === '' || Number.isNaN(Number(val))) {
        errors[field.fieldKey] = `${field.label} is required.`;
      }
    } else {
      if (val === undefined || val === null || String(val).trim() === '') {
        errors[field.fieldKey] = `${field.label} is required.`;
      }
    }
  }

  const firstKey = Object.keys(errors)[0];
  return {
    valid: Object.keys(errors).length === 0,
    errors,
    firstError: firstKey ? errors[firstKey] : undefined,
  };
}

class CustomFieldService {
  public async saveConfigs(
    configs: CustomFieldConfig[],
    actor: User | null
  ): Promise<CustomFieldSaveResult> {
    if (!actor || actor.role !== 'ADMIN') {
      return { success: false, message: 'Unauthorized: Only Admins can customize fields.' };
    }

    const allowedTypes = new Set<CustomFieldType>([
      'text',
      'number',
      'date',
      'dropdown',
      'checkbox',
      'textarea',
    ]);

    const seenKeys = new Set<string>();
    const normalized: CustomFieldConfig[] = [];

    for (let i = 0; i < configs.length; i++) {
      const item = configs[i];
      const label = (item.label || '').trim();
      if (!label) {
        return { success: false, message: `Field #${i + 1} requires a label.` };
      }
      if (!allowedTypes.has(item.fieldType)) {
        return { success: false, message: `Unsupported field type for "${label}".` };
      }
      if (item.fieldType === 'dropdown') {
        const cleanOpts = (item.options || []).map((o) => o.trim()).filter(Boolean);
        if (cleanOpts.length === 0) {
          return {
            success: false,
            message: `Dropdown field "${label}" must have at least one option.`,
          };
        }
      }

      let key = (item.fieldKey || slugifyFieldKey(label)).trim();
      while (seenKeys.has(key)) {
        key = `${key}_${i + 1}`;
      }
      seenKeys.add(key);

      const now = new Date().toISOString();
      normalized.push({
        id: item.id || generateId('cf'),
        entityType: 'INVOICE',
        fieldKey: key,
        label,
        fieldType: item.fieldType,
        required: Boolean(item.required),
        enabled: item.enabled !== false,
        options:
          item.fieldType === 'dropdown'
            ? (item.options || []).map((o) => o.trim()).filter(Boolean)
            : [],
        placeholder: item.placeholder?.trim() || '',
        sortOrder: i,
        createdAt: item.createdAt || now,
        updatedAt: now,
      });
    }

    const res = await storageService.saveCustomFieldConfigs(normalized);
    if (!res.ok) {
      return {
        success: false,
        message: res.error || 'Failed to save custom field configuration.',
      };
    }

    return {
      success: true,
      message: 'Custom field configuration saved.',
      configs: normalized,
    };
  }
}

export const customFieldService = new CustomFieldService();
