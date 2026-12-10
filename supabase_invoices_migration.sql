-- ====================================================================
-- TAX WORLDD (Ledgerline) - Secure Invoice Management Migration
-- Non-destructive: does NOT modify existing tables or records.
-- RLS enabled with ZERO anon/authenticated policies (service_role only).
-- ====================================================================

-- ====================================================================
-- STEP 0A & 0B: PRE-MIGRATION INSPECTION (Run first — read-only)
-- If any unexpected policies or conflicting columns are returned, STOP.
-- ====================================================================
-- SELECT tablename, policyname, permissive, roles, cmd, qual, with_check
-- FROM pg_policies
-- WHERE schemaname = 'public'
--   AND tablename IN (
--     'invoices',
--     'invoice_payments',
--     'invoice_follow_ups',
--     'invoice_settings',
--     'invoice_auth_attempts'
--   );
--
-- SELECT table_name, column_name, data_type, is_nullable
-- FROM information_schema.columns
-- WHERE table_schema = 'public'
--   AND table_name IN (
--     'invoices',
--     'invoice_payments',
--     'invoice_follow_ups',
--     'invoice_settings',
--     'invoice_auth_attempts'
--   )
-- ORDER BY table_name, ordinal_position;

-- ====================================================================
-- STEP 1: NON-DESTRUCTIVE TABLES & INDEXES
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.invoices (
  id TEXT PRIMARY KEY,
  invoice_number TEXT NOT NULL UNIQUE,
  project_id TEXT REFERENCES public.projects(id) ON DELETE SET NULL,
  client_name TEXT NOT NULL,
  company_name TEXT NOT NULL DEFAULT '',
  billing_address TEXT DEFAULT '',
  gstin TEXT DEFAULT '',
  state TEXT DEFAULT '',
  contact_number TEXT DEFAULT '',
  email TEXT DEFAULT '',
  invoice_date DATE NOT NULL,
  due_date DATE NOT NULL,
  reference_number TEXT DEFAULT '',
  payment_terms TEXT DEFAULT '',
  place_of_supply TEXT DEFAULT '',
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_discount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_tax NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  paid_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  outstanding_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'SENT' CHECK (status IN ('DRAFT', 'SENT', 'PARTIAL', 'PAID', 'OVERDUE', 'CANCELLED')),
  payment_status TEXT NOT NULL DEFAULT 'UNPAID' CHECK (payment_status IN ('UNPAID', 'PARTIAL', 'PAID')),
  notes TEXT DEFAULT '',
  terms_and_conditions TEXT DEFAULT '',
  created_by_id TEXT,
  created_by_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.invoice_payments (
  id TEXT PRIMARY KEY,
  payment_number TEXT NOT NULL,
  invoice_id TEXT NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  invoice_number TEXT NOT NULL,
  project_id TEXT,
  client_name TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payment_date DATE NOT NULL,
  payment_method TEXT NOT NULL,
  reference_id TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  recorded_by_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.invoice_follow_ups (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  invoice_number TEXT NOT NULL,
  project_id TEXT,
  client_name TEXT NOT NULL,
  outstanding_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  follow_up_date DATE NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('CALL', 'EMAIL', 'WHATSAPP', 'MEETING')),
  notes TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'COMPLETED', 'CANCELLED')),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.invoice_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  firm_name TEXT NOT NULL DEFAULT 'TAXWORLDD',
  firm_tagline TEXT DEFAULT '',
  firm_address TEXT DEFAULT '',
  firm_state TEXT DEFAULT 'Maharashtra',
  firm_gstin TEXT DEFAULT '',
  firm_phone TEXT DEFAULT '',
  firm_email TEXT DEFAULT '',
  invoice_prefix TEXT NOT NULL DEFAULT 'TW-INV-',
  next_sequence_number INTEGER NOT NULL DEFAULT 1001,
  default_payment_terms TEXT DEFAULT 'Net 15',
  default_tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 18,
  bank_name TEXT DEFAULT '',
  bank_account_number TEXT DEFAULT '',
  bank_ifsc TEXT DEFAULT '',
  upi_id TEXT DEFAULT '',
  default_notes TEXT DEFAULT '',
  default_terms TEXT DEFAULT '',
  local_migration_status TEXT NOT NULL DEFAULT 'NOT_STARTED' CHECK (local_migration_status IN ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'FAILED')),
  local_migration_error TEXT DEFAULT '',
  local_migration_completed BOOLEAN NOT NULL DEFAULT false,
  local_migration_completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.invoice_settings
  ADD COLUMN IF NOT EXISTS local_migration_status TEXT NOT NULL DEFAULT 'NOT_STARTED';
ALTER TABLE public.invoice_settings
  ADD COLUMN IF NOT EXISTS local_migration_error TEXT DEFAULT '';
ALTER TABLE public.invoice_settings
  ADD COLUMN IF NOT EXISTS local_migration_completed BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.invoice_settings
  ADD COLUMN IF NOT EXISTS local_migration_completed_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS public.invoice_auth_attempts (
  attempt_key TEXT PRIMARY KEY,
  failed_count INTEGER NOT NULL DEFAULT 0,
  window_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  locked_until TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_invoices_project_id ON public.invoices (project_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON public.invoices (status);
CREATE INDEX IF NOT EXISTS idx_invoices_due_date ON public.invoices (due_date);
CREATE INDEX IF NOT EXISTS idx_invoice_payments_invoice_id ON public.invoice_payments (invoice_id);
CREATE INDEX IF NOT EXISTS idx_invoice_follow_ups_invoice_id ON public.invoice_follow_ups (invoice_id);
CREATE INDEX IF NOT EXISTS idx_invoice_follow_ups_date_status ON public.invoice_follow_ups (follow_up_date, status);

-- ====================================================================
-- STEP 2: ATOMIC RATE-LIMIT FUNCTIONS (service_role ONLY)
-- ====================================================================
CREATE OR REPLACE FUNCTION public.record_invoice_auth_failure(
  p_attempt_key TEXT,
  p_max_attempts INTEGER DEFAULT 5,
  p_window_seconds INTEGER DEFAULT 900,
  p_lockout_seconds INTEGER DEFAULT 900
)
RETURNS TABLE(is_locked BOOLEAN, retry_after_seconds INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_row public.invoice_auth_attempts%ROWTYPE;
BEGIN
  INSERT INTO public.invoice_auth_attempts (attempt_key, failed_count, window_start, locked_until)
  VALUES (p_attempt_key, 1, v_now, NULL)
  ON CONFLICT (attempt_key) DO UPDATE SET
    failed_count = CASE
      WHEN invoice_auth_attempts.locked_until IS NOT NULL AND invoice_auth_attempts.locked_until > v_now
        THEN invoice_auth_attempts.failed_count
      WHEN invoice_auth_attempts.window_start + make_interval(secs => p_window_seconds) <= v_now
        THEN 1
      ELSE invoice_auth_attempts.failed_count + 1
    END,
    window_start = CASE
      WHEN invoice_auth_attempts.locked_until IS NOT NULL AND invoice_auth_attempts.locked_until > v_now
        THEN invoice_auth_attempts.window_start
      WHEN invoice_auth_attempts.window_start + make_interval(secs => p_window_seconds) <= v_now
        THEN v_now
      ELSE invoice_auth_attempts.window_start
    END,
    locked_until = CASE
      WHEN invoice_auth_attempts.locked_until IS NOT NULL AND invoice_auth_attempts.locked_until > v_now
        THEN invoice_auth_attempts.locked_until
      WHEN (
        CASE
          WHEN invoice_auth_attempts.window_start + make_interval(secs => p_window_seconds) <= v_now THEN 1
          ELSE invoice_auth_attempts.failed_count + 1
        END
      ) >= p_max_attempts
        THEN v_now + make_interval(secs => p_lockout_seconds)
      ELSE NULL
    END
  RETURNING * INTO v_row;

  IF v_row.locked_until IS NOT NULL AND v_row.locked_until > v_now THEN
    RETURN QUERY SELECT true, CEIL(EXTRACT(EPOCH FROM (v_row.locked_until - v_now)))::INTEGER;
  ELSE
    RETURN QUERY SELECT false, 0;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_invoice_auth_locked(p_attempt_key TEXT)
RETURNS TABLE(is_locked BOOLEAN, retry_after_seconds INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_locked_until TIMESTAMPTZ;
BEGIN
  SELECT locked_until INTO v_locked_until
  FROM public.invoice_auth_attempts
  WHERE attempt_key = p_attempt_key;

  IF v_locked_until IS NOT NULL AND v_locked_until > v_now THEN
    RETURN QUERY SELECT true, CEIL(EXTRACT(EPOCH FROM (v_locked_until - v_now)))::INTEGER;
  ELSE
    RETURN QUERY SELECT false, 0;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.clear_invoice_auth_attempt(p_attempt_key TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.invoice_auth_attempts
  WHERE attempt_key = p_attempt_key;
END;
$$;

REVOKE ALL ON FUNCTION public.record_invoice_auth_failure(TEXT, INTEGER, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_invoice_auth_failure(TEXT, INTEGER, INTEGER, INTEGER) TO service_role;

REVOKE ALL ON FUNCTION public.is_invoice_auth_locked(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_invoice_auth_locked(TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.clear_invoice_auth_attempt(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.clear_invoice_auth_attempt(TEXT) TO service_role;

-- Atomic server-side invoice number allocator (service_role ONLY)
CREATE OR REPLACE FUNCTION public.allocate_next_invoice_number()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prefix TEXT;
  v_seq INTEGER;
  v_candidate TEXT;
BEGIN
  INSERT INTO public.invoice_settings (id)
  VALUES ('default')
  ON CONFLICT (id) DO NOTHING;

  LOOP
    UPDATE public.invoice_settings
    SET next_sequence_number = next_sequence_number + 1,
        updated_at = NOW()
    WHERE id = 'default'
    RETURNING invoice_prefix, next_sequence_number - 1
    INTO v_prefix, v_seq;

    v_candidate := COALESCE(NULLIF(v_prefix, ''), 'TW-INV-') || v_seq::TEXT;

    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM public.invoices WHERE lower(invoice_number) = lower(v_candidate)
    );
  END LOOP;

  RETURN v_candidate;
END;
$$;

REVOKE ALL ON FUNCTION public.allocate_next_invoice_number() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.allocate_next_invoice_number() TO service_role;

-- Atomic one-time global local-to-cloud migration with status tracking (service_role ONLY)
CREATE OR REPLACE FUNCTION public.migrate_local_invoice_data(
  p_invoices JSONB DEFAULT '[]'::jsonb,
  p_payments JSONB DEFAULT '[]'::jsonb,
  p_follow_ups JSONB DEFAULT '[]'::jsonb
)
RETURNS TABLE(migrated BOOLEAN, already_completed BOOLEAN, migration_status TEXT, error_message TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status TEXT;
  v_done BOOLEAN;
  v_has_cloud BOOLEAN;
BEGIN
  INSERT INTO public.invoice_settings (id) VALUES ('default') ON CONFLICT (id) DO NOTHING;

  SELECT local_migration_status, local_migration_completed
  INTO v_status, v_done
  FROM public.invoice_settings
  WHERE id = 'default'
  FOR UPDATE;

  IF v_done OR v_status = 'COMPLETED' THEN
    RETURN QUERY SELECT false, true, 'COMPLETED'::TEXT, ''::TEXT;
    RETURN;
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.invoices) INTO v_has_cloud;
  IF v_has_cloud THEN
    UPDATE public.invoice_settings
    SET local_migration_status = 'COMPLETED',
        local_migration_error = '',
        local_migration_completed = true,
        local_migration_completed_at = NOW(),
        updated_at = NOW()
    WHERE id = 'default';
    RETURN QUERY SELECT false, true, 'COMPLETED'::TEXT, ''::TEXT;
    RETURN;
  END IF;

  UPDATE public.invoice_settings
  SET local_migration_status = 'IN_PROGRESS',
      local_migration_error = '',
      updated_at = NOW()
  WHERE id = 'default';

  BEGIN
    IF jsonb_typeof(p_invoices) = 'array' AND jsonb_array_length(p_invoices) > 0 THEN
      INSERT INTO public.invoices (
        id, invoice_number, project_id, client_name, company_name,
        billing_address, gstin, state, contact_number, email,
        invoice_date, due_date, reference_number, payment_terms, place_of_supply,
        items, subtotal, total_discount, total_tax, total_amount,
        paid_amount, outstanding_amount, status, payment_status,
        notes, terms_and_conditions, created_by_id, created_by_name,
        created_at, updated_at
      )
      SELECT
        r->>'id',
        r->>'invoice_number',
        NULLIF(r->>'project_id', ''),
        r->>'client_name',
        COALESCE(r->>'company_name', ''),
        COALESCE(r->>'billing_address', ''),
        COALESCE(r->>'gstin', ''),
        COALESCE(r->>'state', ''),
        COALESCE(r->>'contact_number', ''),
        COALESCE(r->>'email', ''),
        (r->>'invoice_date')::DATE,
        (r->>'due_date')::DATE,
        COALESCE(r->>'reference_number', ''),
        COALESCE(r->>'payment_terms', ''),
        COALESCE(r->>'place_of_supply', ''),
        COALESCE(r->'items', '[]'::jsonb),
        COALESCE((r->>'subtotal')::NUMERIC, 0),
        COALESCE((r->>'total_discount')::NUMERIC, 0),
        COALESCE((r->>'total_tax')::NUMERIC, 0),
        COALESCE((r->>'total_amount')::NUMERIC, 0),
        COALESCE((r->>'paid_amount')::NUMERIC, 0),
        COALESCE((r->>'outstanding_amount')::NUMERIC, 0),
        COALESCE(r->>'status', 'SENT'),
        COALESCE(r->>'payment_status', 'UNPAID'),
        COALESCE(r->>'notes', ''),
        COALESCE(r->>'terms_and_conditions', ''),
        NULLIF(r->>'created_by_id', ''),
        NULLIF(r->>'created_by_name', ''),
        COALESCE((r->>'created_at')::TIMESTAMPTZ, NOW()),
        COALESCE((r->>'updated_at')::TIMESTAMPTZ, NOW())
      FROM jsonb_array_elements(p_invoices) AS r
      ON CONFLICT (id) DO NOTHING;
    END IF;

    IF jsonb_typeof(p_payments) = 'array' AND jsonb_array_length(p_payments) > 0 THEN
      INSERT INTO public.invoice_payments (
        id, payment_number, invoice_id, invoice_number, project_id,
        client_name, amount, payment_date, payment_method, reference_id,
        notes, recorded_by_name, created_at
      )
      SELECT
        r->>'id',
        r->>'payment_number',
        r->>'invoice_id',
        r->>'invoice_number',
        NULLIF(r->>'project_id', ''),
        r->>'client_name',
        COALESCE((r->>'amount')::NUMERIC, 0),
        (r->>'payment_date')::DATE,
        r->>'payment_method',
        COALESCE(r->>'reference_id', ''),
        COALESCE(r->>'notes', ''),
        NULLIF(r->>'recorded_by_name', ''),
        COALESCE((r->>'created_at')::TIMESTAMPTZ, NOW())
      FROM jsonb_array_elements(p_payments) AS r
      ON CONFLICT (id) DO NOTHING;
    END IF;

    IF jsonb_typeof(p_follow_ups) = 'array' AND jsonb_array_length(p_follow_ups) > 0 THEN
      INSERT INTO public.invoice_follow_ups (
        id, invoice_id, invoice_number, project_id, client_name,
        outstanding_amount, follow_up_date, channel, notes, status,
        completed_at, created_at, updated_at
      )
      SELECT
        r->>'id',
        r->>'invoice_id',
        r->>'invoice_number',
        NULLIF(r->>'project_id', ''),
        r->>'client_name',
        COALESCE((r->>'outstanding_amount')::NUMERIC, 0),
        (r->>'follow_up_date')::DATE,
        r->>'channel',
        COALESCE(r->>'notes', ''),
        COALESCE(r->>'status', 'PENDING'),
        NULLIF(r->>'completed_at', '')::TIMESTAMPTZ,
        COALESCE((r->>'created_at')::TIMESTAMPTZ, NOW()),
        COALESCE((r->>'updated_at')::TIMESTAMPTZ, NOW())
      FROM jsonb_array_elements(p_follow_ups) AS r
      ON CONFLICT (id) DO NOTHING;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    UPDATE public.invoice_settings
    SET local_migration_status = 'FAILED',
        local_migration_error = LEFT(SQLERRM, 500),
        local_migration_completed = false,
        updated_at = NOW()
    WHERE id = 'default';
    RETURN QUERY SELECT false, false, 'FAILED'::TEXT, LEFT(SQLERRM, 500);
    RETURN;
  END;

  UPDATE public.invoice_settings
  SET local_migration_status = 'COMPLETED',
      local_migration_error = '',
      local_migration_completed = true,
      local_migration_completed_at = NOW(),
      updated_at = NOW()
  WHERE id = 'default';

  RETURN QUERY SELECT true, false, 'COMPLETED'::TEXT, ''::TEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.migrate_local_invoice_data(JSONB, JSONB, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.migrate_local_invoice_data(JSONB, JSONB, JSONB) TO service_role;

-- ====================================================================
-- STEP 3: ENABLE RLS (Zero anon/authenticated policies)
-- ====================================================================
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_follow_ups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_auth_attempts ENABLE ROW LEVEL SECURITY;

-- ====================================================================
-- STEP 4: POST-MIGRATION VERIFICATION
-- ====================================================================
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN (
    'invoices',
    'invoice_payments',
    'invoice_follow_ups',
    'invoice_settings',
    'invoice_auth_attempts'
  );

SELECT tablename, policyname
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN (
    'invoices',
    'invoice_payments',
    'invoice_follow_ups',
    'invoice_settings',
    'invoice_auth_attempts'
  );
