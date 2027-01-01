import { supabase, isSupabaseConfigured } from './supabaseClient';
import {
  GSTMonthlySummaryRecord,
  GSTAmendmentRecord,
  GSTRemarkRecord,
  GSTAuditLogRecord,
  GSTPortalCredential,
  GSTReturnStatus,
} from '../types/gst';
import { User } from '../types';

const GST_TOKEN_KEY = 'taxworldd_gst_api_token';

const LOCAL_KEYS = {
  SUMMARIES: 'taxworldd_gst_summaries',
  AMENDMENTS: 'taxworldd_gst_amendments',
  REMARKS: 'taxworldd_gst_remarks',
  AUDIT_LOGS: 'taxworldd_gst_audit_logs',
};

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function readLocal<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocal<T>(key: string, items: T[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // ignore
  }
}

// ==================== TOKEN MANAGEMENT ====================
export function getGstToken(): string | null {
  try {
    return sessionStorage.getItem(GST_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setGstToken(token: string): void {
  try {
    sessionStorage.setItem(GST_TOKEN_KEY, token);
  } catch {
    // ignore
  }
}

export function clearGstToken(): void {
  try {
    sessionStorage.removeItem(GST_TOKEN_KEY);
  } catch {
    // ignore
  }
}

async function invokeGstApi<T = any>(
  action: string,
  payload: Record<string, any> = {},
  requireToken = true
): Promise<T> {
  const token = getGstToken();
  if (requireToken && !token) {
    throw new Error('GST session token missing. Please re-authenticate with your PIN.');
  }

  const headers: Record<string, string> = {};
  if (token) {
    headers['x-gst-token'] = token;
  }

  const { data, error } = await supabase.functions.invoke('gst-api', {
    body: { action, ...payload },
    headers,
  });

  if (error) {
    throw new Error(error.message || 'GST API request failed');
  }
  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new Error(String(data.error));
  }
  return data as T;
}

// ==================== ROW MAPPERS ====================
function mapSummaryRow(row: any): GSTMonthlySummaryRecord {
  return {
    id: row.id,
    clientId: row.client_id || undefined,
    clientName: row.client_name,
    gstin: row.gstin,
    tradeName: row.trade_name || undefined,
    state: row.state || undefined,
    reportingMonth: row.reporting_month,
    reportingYear: Number(row.reporting_year),
    monthNumber: Number(row.month_number),
    gstr1Status: (row.gstr1_status || 'PENDING') as GSTReturnStatus,
    gstr1Amount: Number(row.gstr1_amount || 0),
    gstr1FiledDate: row.gstr1_filed_date || undefined,
    gstr1Arn: row.gstr1_arn || undefined,
    gstr1UpdatedById: row.gstr1_updated_by_id || undefined,
    gstr1UpdatedByName: row.gstr1_updated_by_name || undefined,
    gstr1UpdatedAt: row.gstr1_updated_at || undefined,
    gstr2bStatus: (row.gstr2b_status || 'PENDING') as GSTReturnStatus,
    gstr2bAmount: Number(row.gstr2b_amount || 0),
    gstr2bReconciledDate: row.gstr2b_reconciled_date || undefined,
    gstr2bItcAmount: Number(row.gstr2b_itc_amount || 0),
    gstr2bUpdatedById: row.gstr2b_updated_by_id || undefined,
    gstr2bUpdatedByName: row.gstr2b_updated_by_name || undefined,
    gstr2bUpdatedAt: row.gstr2b_updated_at || undefined,
    gstr2aStatus: (row.gstr2a_status || 'PENDING') as GSTReturnStatus,
    gstr2aAmount: Number(row.gstr2a_amount || 0),
    gstr2aReviewedDate: row.gstr2a_reviewed_date || undefined,
    gstr2aUpdatedById: row.gstr2a_updated_by_id || undefined,
    gstr2aUpdatedByName: row.gstr2a_updated_by_name || undefined,
    gstr2aUpdatedAt: row.gstr2a_updated_at || undefined,
    gstr3bStatus: (row.gstr3b_status || 'PENDING') as GSTReturnStatus,
    gstr3bAmount: Number(row.gstr3b_amount || 0),
    gstr3bFiledDate: row.gstr3b_filed_date || undefined,
    gstr3bArn: row.gstr3b_arn || undefined,
    gstr3bUpdatedById: row.gstr3b_updated_by_id || undefined,
    gstr3bUpdatedByName: row.gstr3b_updated_by_name || undefined,
    gstr3bUpdatedAt: row.gstr3b_updated_at || undefined,
    gstr3bSummary: row.gstr3b_summary || {
      salesTaxable: Number(row.taxable_value || 0),
      purchaseTaxable: 0,
      totalTaxPayable: Number(row.net_tax_payable || 0),
    },
    taxableValue: Number(row.taxable_value || 0),
    cgst: Number(row.cgst || 0),
    sgst: Number(row.sgst || 0),
    igst: Number(row.igst || 0),
    cess: Number(row.cess || 0),
    lateFees: Number(row.late_fees || 0),
    interest: Number(row.interest || 0),
    itcClaimed: Number(row.itc_claimed || 0),
    netTaxPayable: Number(row.net_tax_payable || 0),
    tdsApplicable: Boolean(row.tds_applicable),
    tdsAmount: Number(row.tds_amount || 0),
    f7Applicable: Boolean(row.f7_applicable),
    f7Remarks: row.f7_remarks || undefined,
    assignedEmployeeId: row.assigned_employee_id || undefined,
    assignedEmployeeName: row.assigned_employee_name || 'Unassigned',
    lastUpdatedById: row.last_updated_by_id || undefined,
    lastUpdatedByName: row.last_updated_by_name || 'System',
    currentRemark: row.current_remark || undefined,
    version: Number(row.version || 1),
    isArchived: Boolean(row.is_archived),
    archivedAt: row.archived_at || undefined,
    archivedById: row.archived_by_id || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAmendmentRow(row: any): GSTAmendmentRecord {
  return {
    id: row.id,
    summaryId: row.summary_id,
    version: Number(row.version || 1),
    returnType: row.return_type,
    fieldChanged: row.field_changed,
    previousValue: row.previous_value || '',
    newValue: row.new_value || '',
    reason: row.reason,
    amendedById: row.amended_by_id || undefined,
    amendedByName: row.amended_by_name,
    createdAt: row.created_at,
  };
}

function mapRemarkRow(row: any): GSTRemarkRecord {
  return {
    id: row.id,
    summaryId: row.summary_id,
    version: Number(row.version || 1),
    remark: row.remark,
    category: row.category || 'GENERAL',
    createdById: row.created_by_id || undefined,
    createdByName: row.created_by_name,
    createdAt: row.created_at,
  };
}

function mapAuditRow(row: any): GSTAuditLogRecord {
  return {
    id: row.id,
    summaryId: row.summary_id || undefined,
    clientName: row.client_name || undefined,
    gstin: row.gstin || undefined,
    action: row.action,
    fieldChanged: row.field_changed || undefined,
    oldValue: row.old_value || undefined,
    newValue: row.new_value || undefined,
    details: row.details,
    performedById: row.performed_by_id || undefined,
    performedByName: row.performed_by_name,
    performedByRole: row.performed_by_role || undefined,
    createdAt: row.created_at,
  };
}

function mapCredentialRow(row: any): GSTPortalCredential {
  return {
    id: row.id,
    clientId: row.client_id || undefined,
    clientName: row.client_name,
    gstin: row.gstin,
    username: row.username,
    encryptionAlg: row.encryption_alg || 'AES-256-GCM',
    keyVersion: row.key_version ? Number(row.key_version) : 1,
    registeredMobile: row.registered_mobile || undefined,
    registeredEmail: row.registered_email || undefined,
    notes: row.notes || undefined,
    lastVerifiedAt: row.last_verified_at || undefined,
    updatedById: row.updated_by_id || undefined,
    updatedByName: row.updated_by_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// ==================== SERVICE ====================
export const gstMonthlySummaryService = {
  async authenticateSession(userId: string, pin: string): Promise<{ success: boolean; message?: string }> {
    if (!isSupabaseConfigured) {
      return { success: true };
    }
    try {
      const res = await invokeGstApi<{ token: string }>(
        'auth-login',
        { userId, pin },
        false
      );
      if (res?.token) {
        setGstToken(res.token);
        return { success: true };
      }
      return { success: false, message: 'No GST session token returned' };
    } catch (err: any) {
      return { success: false, message: err?.message || 'GST authentication failed' };
    }
  },

  clearSession(): void {
    clearGstToken();
  },

  hasSession(): boolean {
    if (!isSupabaseConfigured) return true;
    return Boolean(getGstToken());
  },

  async fetchSummaries(reportingMonth?: string): Promise<GSTMonthlySummaryRecord[]> {
    if (isSupabaseConfigured) {
      const res = await invokeGstApi<{ summaries: any[] }>('summaries-list', { reportingMonth });
      return (res.summaries || []).map(mapSummaryRow);
    }

    const local = readLocal<GSTMonthlySummaryRecord>(LOCAL_KEYS.SUMMARIES).filter((s) => !s.isArchived);
    return reportingMonth ? local.filter((s) => s.reportingMonth === reportingMonth) : local;
  },

  async saveSummary(
    payload: Omit<
      GSTMonthlySummaryRecord,
      'id' | 'version' | 'createdAt' | 'updatedAt' | 'lastUpdatedById' | 'lastUpdatedByName'
    > & {
      id?: string;
      amendmentReason?: string;
    },
    actor: User
  ): Promise<{ success: boolean; record?: GSTMonthlySummaryRecord; message: string }> {
    if (isSupabaseConfigured) {
      try {
        const res = await invokeGstApi<{ summary: any }>('summary-upsert', { payload });
        return {
          success: true,
          record: mapSummaryRow(res.summary),
          message: payload.id ? 'GST monthly summary updated.' : 'GST monthly summary created.',
        };
      } catch (err: any) {
        return {
          success: false,
          message: err?.message || 'Failed to save GST monthly summary.',
        };
      }
    }

    // Offline-only mode (when Supabase is not configured)
    const now = new Date().toISOString();
    const all = readLocal<GSTMonthlySummaryRecord>(LOCAL_KEYS.SUMMARIES);
    const normalizedGstin = payload.gstin.toUpperCase().trim();
    const duplicate = all.find(
      (x) =>
        x.id !== payload.id &&
        !x.isArchived &&
        x.gstin.toUpperCase().trim() === normalizedGstin &&
        x.reportingMonth === payload.reportingMonth
    );
    if (duplicate) {
      return {
        success: false,
        message: `A GST monthly summary for ${normalizedGstin} in ${payload.reportingMonth} already exists.`,
      };
    }

    const existing = payload.id ? all.find((x) => x.id === payload.id) : undefined;
    const { id: _ignoreId, amendmentReason: _reason, ...fields } = payload;

    if (existing) {
      const updated: GSTMonthlySummaryRecord = {
        ...existing,
        ...fields,
        gstin: normalizedGstin,
        id: existing.id,
        version: existing.version + 1,
        lastUpdatedById: actor.id,
        lastUpdatedByName: actor.name,
        updatedAt: now,
      };
      writeLocal(LOCAL_KEYS.SUMMARIES, all.map((x) => (x.id === existing.id ? updated : x)));
      return { success: true, record: updated, message: 'GST monthly summary updated.' };
    }

    const created: GSTMonthlySummaryRecord = {
      ...fields,
      gstin: normalizedGstin,
      id: makeId('gst_sum'),
      version: 1,
      isArchived: false,
      lastUpdatedById: actor.id,
      lastUpdatedByName: actor.name,
      createdAt: now,
      updatedAt: now,
    };
    writeLocal(LOCAL_KEYS.SUMMARIES, [created, ...all]);
    return { success: true, record: created, message: 'GST monthly summary created.' };
  },

  async archiveSummary(record: GSTMonthlySummaryRecord, _actor: User): Promise<void> {
    if (isSupabaseConfigured) {
      await invokeGstApi('summary-archive', { summaryId: record.id });
      return;
    }

    const now = new Date().toISOString();
    const all = readLocal<GSTMonthlySummaryRecord>(LOCAL_KEYS.SUMMARIES);
    writeLocal(
      LOCAL_KEYS.SUMMARIES,
      all.map((x) => (x.id === record.id ? { ...x, isArchived: true, archivedAt: now } : x))
    );
  },

  async fetchHistoryAndAudit(summaryId?: string): Promise<{
    amendments: GSTAmendmentRecord[];
    remarks: GSTRemarkRecord[];
    auditLogs: GSTAuditLogRecord[];
  }> {
    if (isSupabaseConfigured) {
      const res = await invokeGstApi<{
        logs: any[];
        amendments: any[];
        remarks: any[];
      }>('audit-list', { summaryId });
      return {
        amendments: (res.amendments || []).map(mapAmendmentRow),
        remarks: (res.remarks || []).map(mapRemarkRow),
        auditLogs: (res.logs || []).map(mapAuditRow),
      };
    }

    const amendments = readLocal<GSTAmendmentRecord>(LOCAL_KEYS.AMENDMENTS)
      .filter((a) => !summaryId || a.summaryId === summaryId)
      .sort((a, b) => b.version - a.version);
    const remarks = readLocal<GSTRemarkRecord>(LOCAL_KEYS.REMARKS)
      .filter((r) => !summaryId || r.summaryId === summaryId)
      .sort((a, b) => b.version - a.version);
    const auditLogs = readLocal<GSTAuditLogRecord>(LOCAL_KEYS.AUDIT_LOGS).filter(
      (l) => !summaryId || l.summaryId === summaryId
    );
    return { amendments, remarks, auditLogs };
  },

  async addAmendment(
    input: {
      summaryId: string;
      returnType: GSTAmendmentRecord['returnType'];
      fieldChanged: string;
      previousValue: string;
      newValue: string;
      reason: string;
    },
    actor: User
  ): Promise<GSTAmendmentRecord> {
    if (isSupabaseConfigured) {
      const res = await invokeGstApi<{ amendment: any }>('amendment-add', input);
      return mapAmendmentRow(res.amendment);
    }

    const existing = readLocal<GSTAmendmentRecord>(LOCAL_KEYS.AMENDMENTS);
    const same = existing.filter((a) => a.summaryId === input.summaryId);
    const nextVer = same.length > 0 ? Math.max(...same.map((a) => a.version)) + 1 : 1;
    const record: GSTAmendmentRecord = {
      id: makeId('gst_amd'),
      summaryId: input.summaryId,
      version: nextVer,
      returnType: input.returnType,
      fieldChanged: input.fieldChanged,
      previousValue: input.previousValue,
      newValue: input.newValue,
      reason: input.reason,
      amendedById: actor.id,
      amendedByName: actor.name,
      createdAt: new Date().toISOString(),
    };
    writeLocal(LOCAL_KEYS.AMENDMENTS, [record, ...existing]);
    return record;
  },

  async addRemark(
    input: {
      summaryId: string;
      remark: string;
      category: GSTRemarkRecord['category'];
    },
    actor: User
  ): Promise<GSTRemarkRecord> {
    if (isSupabaseConfigured) {
      const res = await invokeGstApi<{ remark: any }>('remark-add', input);
      return mapRemarkRow(res.remark);
    }

    const existing = readLocal<GSTRemarkRecord>(LOCAL_KEYS.REMARKS);
    const same = existing.filter((r) => r.summaryId === input.summaryId);
    const nextVer = same.length > 0 ? Math.max(...same.map((r) => r.version)) + 1 : 1;
    const record: GSTRemarkRecord = {
      id: makeId('gst_rmk'),
      summaryId: input.summaryId,
      version: nextVer,
      remark: input.remark,
      category: input.category,
      createdById: actor.id,
      createdByName: actor.name,
      createdAt: new Date().toISOString(),
    };
    writeLocal(LOCAL_KEYS.REMARKS, [record, ...existing]);
    return record;
  },

  // ==================== PORTAL CREDENTIALS ====================
  async fetchCredentials(): Promise<GSTPortalCredential[]> {
    if (isSupabaseConfigured) {
      const res = await invokeGstApi<{ credentials: any[] }>('credentials-list', {});
      return (res.credentials || []).map(mapCredentialRow);
    }
    return [];
  },

  async saveCredential(
    input: {
      id?: string;
      clientId?: string;
      clientName: string;
      gstin: string;
      username: string;
      plainPassword: string;
      registeredMobile?: string;
      registeredEmail?: string;
      notes?: string;
    },
    _actor: User
  ): Promise<GSTPortalCredential> {
    if (!isSupabaseConfigured) {
      throw new Error('GST Portal Credential Vault requires Supabase Edge Function (gst-api).');
    }
    const res = await invokeGstApi<{ credential: any }>('credential-save', input);
    return mapCredentialRow(res.credential);
  },

  async revealCredential(credentialId: string): Promise<string> {
    if (!isSupabaseConfigured) {
      throw new Error('GST Portal Credential reveal requires Supabase Edge Function (gst-api).');
    }
    const res = await invokeGstApi<{ password: string }>('credential-reveal', { credentialId });
    return res.password;
  },
};
