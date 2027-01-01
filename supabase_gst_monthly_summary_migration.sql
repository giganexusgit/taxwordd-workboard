-- ====================================================================
-- TAXWORLD: Independent GST Monthly Summary Module Schema
-- Completely separate from Monthly Reports & Tasks tables.
-- Safe & idempotent for initial/re-run execution; zero destructive DDL.
-- ====================================================================

-- 1. GST Monthly Summaries (1 record per GSTIN + reporting_month)
CREATE TABLE IF NOT EXISTS public.gst_monthly_summaries (
  id TEXT PRIMARY KEY,
  client_id TEXT REFERENCES public.projects(id) ON DELETE SET NULL,
  client_name TEXT NOT NULL,
  gstin TEXT NOT NULL,
  trade_name TEXT,
  state TEXT,
  reporting_month TEXT NOT NULL, -- YYYY-MM
  reporting_year INTEGER NOT NULL,
  month_number INTEGER NOT NULL CHECK (month_number BETWEEN 1 AND 12),

  -- GSTR-1: status, amount, filing metadata, independent attribution
  gstr1_status TEXT NOT NULL DEFAULT 'PENDING',
  gstr1_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  gstr1_filed_date TEXT,
  gstr1_arn TEXT,
  gstr1_updated_by_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  gstr1_updated_by_name TEXT,
  gstr1_updated_at TIMESTAMPTZ,

  -- GSTR-2B: status, amount, reconciliation metadata, independent attribution
  gstr2b_status TEXT NOT NULL DEFAULT 'PENDING',
  gstr2b_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  gstr2b_reconciled_date TEXT,
  gstr2b_itc_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  gstr2b_updated_by_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  gstr2b_updated_by_name TEXT,
  gstr2b_updated_at TIMESTAMPTZ,

  -- GSTR-2A: status, amount, review metadata, independent attribution
  gstr2a_status TEXT NOT NULL DEFAULT 'PENDING',
  gstr2a_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  gstr2a_reviewed_date TEXT,
  gstr2a_updated_by_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  gstr2a_updated_by_name TEXT,
  gstr2a_updated_at TIMESTAMPTZ,

  -- GSTR-3B: status, amount, filing metadata, independent attribution
  gstr3b_status TEXT NOT NULL DEFAULT 'PENDING',
  gstr3b_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  gstr3b_filed_date TEXT,
  gstr3b_arn TEXT,
  gstr3b_updated_by_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  gstr3b_updated_by_name TEXT,
  gstr3b_updated_at TIMESTAMPTZ,

  -- GSTR-3B Summary JSONB (salesTaxable, purchaseTaxable, totalTaxPayable)
  gstr3b_summary JSONB NOT NULL DEFAULT '{"salesTaxable":0,"purchaseTaxable":0,"totalTaxPayable":0}'::jsonb,

  -- Exact NUMERIC(14,2) financial columns used by Taxworld UI & calculations
  taxable_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
  cgst NUMERIC(14, 2) NOT NULL DEFAULT 0,
  sgst NUMERIC(14, 2) NOT NULL DEFAULT 0,
  igst NUMERIC(14, 2) NOT NULL DEFAULT 0,
  cess NUMERIC(14, 2) NOT NULL DEFAULT 0,
  late_fees NUMERIC(14, 2) NOT NULL DEFAULT 0,
  interest NUMERIC(14, 2) NOT NULL DEFAULT 0,
  itc_claimed NUMERIC(14, 2) NOT NULL DEFAULT 0,
  net_tax_payable NUMERIC(14, 2) NOT NULL DEFAULT 0,

  -- TDS / F7 Applicability
  tds_applicable BOOLEAN NOT NULL DEFAULT FALSE,
  tds_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  f7_applicable BOOLEAN NOT NULL DEFAULT FALSE,
  f7_remarks TEXT,

  -- Summary-level ownership & last update
  assigned_employee_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  assigned_employee_name TEXT NOT NULL DEFAULT 'Unassigned',
  last_updated_by_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  last_updated_by_name TEXT NOT NULL DEFAULT 'System',

  current_remark TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  archived_at TIMESTAMPTZ,
  archived_by_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_gst_summary_gstin_month UNIQUE (gstin, reporting_month)
);

CREATE INDEX IF NOT EXISTS idx_gst_summaries_month
  ON public.gst_monthly_summaries (reporting_month);

CREATE INDEX IF NOT EXISTS idx_gst_summaries_gstin
  ON public.gst_monthly_summaries (gstin);

CREATE INDEX IF NOT EXISTS idx_gst_summaries_client
  ON public.gst_monthly_summaries (client_id);

CREATE INDEX IF NOT EXISTS idx_gst_summaries_archived
  ON public.gst_monthly_summaries (is_archived, reporting_month);

-- 2. Append-only Versioned Amendments
CREATE TABLE IF NOT EXISTS public.gst_monthly_amendments (
  id TEXT PRIMARY KEY,
  summary_id TEXT NOT NULL REFERENCES public.gst_monthly_summaries(id) ON DELETE RESTRICT,
  version INTEGER NOT NULL,
  return_type TEXT NOT NULL,
  field_changed TEXT NOT NULL,
  previous_value TEXT,
  new_value TEXT,
  reason TEXT NOT NULL,
  amended_by_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  amended_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_gst_amendment_summary_version UNIQUE (summary_id, version)
);

CREATE INDEX IF NOT EXISTS idx_gst_amendments_summary
  ON public.gst_monthly_amendments (summary_id);

-- 3. Append-only Versioned Remarks
CREATE TABLE IF NOT EXISTS public.gst_monthly_remarks (
  id TEXT PRIMARY KEY,
  summary_id TEXT NOT NULL REFERENCES public.gst_monthly_summaries(id) ON DELETE RESTRICT,
  version INTEGER NOT NULL,
  remark TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'GENERAL',
  created_by_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  created_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_gst_remark_summary_version UNIQUE (summary_id, version)
);

CREATE INDEX IF NOT EXISTS idx_gst_remarks_summary
  ON public.gst_monthly_remarks (summary_id);

-- 4. Append-only Audit Logs
CREATE TABLE IF NOT EXISTS public.gst_monthly_audit_logs (
  id TEXT PRIMARY KEY,
  summary_id TEXT,
  client_name TEXT,
  gstin TEXT,
  action TEXT NOT NULL,
  field_changed TEXT,
  old_value TEXT,
  new_value TEXT,
  details TEXT NOT NULL,
  performed_by_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  performed_by_name TEXT NOT NULL,
  performed_by_role TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gst_audit_summary
  ON public.gst_monthly_audit_logs (summary_id);

CREATE INDEX IF NOT EXISTS idx_gst_audit_created_at
  ON public.gst_monthly_audit_logs (created_at DESC);

-- 5. Secure GST Portal Credentials (1 per GSTIN, service_role access only)
CREATE TABLE IF NOT EXISTS public.gst_portal_credentials (
  id TEXT PRIMARY KEY,
  client_id TEXT REFERENCES public.projects(id) ON DELETE SET NULL,
  client_name TEXT NOT NULL,
  gstin TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL,
  password_encoded TEXT NOT NULL, -- AES-256-GCM ciphertext only; key stored outside DB
  encryption_iv TEXT,
  encryption_alg TEXT NOT NULL DEFAULT 'AES-256-GCM',
  key_version INTEGER NOT NULL DEFAULT 1,
  registered_mobile TEXT,
  registered_email TEXT,
  notes TEXT,
  last_verified_at TEXT,
  updated_by_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gst_credentials_gstin
  ON public.gst_portal_credentials (gstin);

-- 6. Server-side PIN Auth Attempt Throttling (service_role only)
CREATE TABLE IF NOT EXISTS public.gst_auth_attempts (
  user_id TEXT PRIMARY KEY,
  failed_count INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ====================================================================
-- APPEND-ONLY TRIGGER PROTECTION (Amendments, Remarks, Audit Logs)
-- Prevents UPDATE or DELETE on historical compliance records.
-- ====================================================================
CREATE OR REPLACE FUNCTION public.prevent_gst_history_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'GST compliance history table (%) is append-only; % is not allowed.', TG_TABLE_NAME, TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS trg_gst_amendments_immutable ON public.gst_monthly_amendments;
CREATE TRIGGER trg_gst_amendments_immutable
  BEFORE UPDATE OR DELETE ON public.gst_monthly_amendments
  FOR EACH ROW EXECUTE FUNCTION public.prevent_gst_history_mutation();

DROP TRIGGER IF EXISTS trg_gst_remarks_immutable ON public.gst_monthly_remarks;
CREATE TRIGGER trg_gst_remarks_immutable
  BEFORE UPDATE OR DELETE ON public.gst_monthly_remarks
  FOR EACH ROW EXECUTE FUNCTION public.prevent_gst_history_mutation();

DROP TRIGGER IF EXISTS trg_gst_audit_logs_immutable ON public.gst_monthly_audit_logs;
CREATE TRIGGER trg_gst_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.gst_monthly_audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_gst_history_mutation();

-- ====================================================================
-- ROW LEVEL SECURITY (RLS) & LEAST-PRIVILEGE PERMISSIONS (service_role ONLY)
-- All GST operations are routed through the gst-api Edge Function.
-- Zero direct anon or authenticated table policies.
-- ====================================================================
ALTER TABLE public.gst_monthly_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gst_monthly_amendments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gst_monthly_remarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gst_monthly_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gst_portal_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gst_auth_attempts ENABLE ROW LEVEL SECURITY;

-- Revoke all direct client privileges from PUBLIC, anon, and authenticated
REVOKE ALL ON public.gst_monthly_summaries FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.gst_monthly_amendments FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.gst_monthly_remarks FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.gst_monthly_audit_logs FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.gst_portal_credentials FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.gst_auth_attempts FROM PUBLIC, anon, authenticated;

-- Grant access exclusively to service_role (used by gst-api Edge Function)
GRANT ALL ON public.gst_monthly_summaries TO service_role;
GRANT SELECT, INSERT ON public.gst_monthly_amendments TO service_role;
GRANT SELECT, INSERT ON public.gst_monthly_remarks TO service_role;
GRANT SELECT, INSERT ON public.gst_monthly_audit_logs TO service_role;
GRANT ALL ON public.gst_portal_credentials TO service_role;
GRANT ALL ON public.gst_auth_attempts TO service_role;

-- Drop any legacy policies if present so zero anon/authenticated policies remain
DROP POLICY IF EXISTS "gst_summaries_authenticated_select" ON public.gst_monthly_summaries;
DROP POLICY IF EXISTS "gst_summaries_authenticated_insert" ON public.gst_monthly_summaries;
DROP POLICY IF EXISTS "gst_summaries_authenticated_update" ON public.gst_monthly_summaries;
DROP POLICY IF EXISTS "gst_summaries_authenticated_delete" ON public.gst_monthly_summaries;
DROP POLICY IF EXISTS "gst_amendments_authenticated_select" ON public.gst_monthly_amendments;
DROP POLICY IF EXISTS "gst_amendments_authenticated_insert" ON public.gst_monthly_amendments;
DROP POLICY IF EXISTS "gst_remarks_authenticated_select" ON public.gst_monthly_remarks;
DROP POLICY IF EXISTS "gst_remarks_authenticated_insert" ON public.gst_monthly_remarks;
DROP POLICY IF EXISTS "gst_audit_logs_authenticated_select" ON public.gst_monthly_audit_logs;
DROP POLICY IF EXISTS "gst_audit_logs_authenticated_insert" ON public.gst_monthly_audit_logs;
