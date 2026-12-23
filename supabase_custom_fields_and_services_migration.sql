-- ====================================================================
-- TAX WORLDD - Dynamic Custom Fields & Services/Products Migration
-- Non-destructive: safe to run on existing Supabase database.
-- RLS enabled with zero anon/authenticated policies (service_role via invoice-api).
-- ====================================================================

-- 1. Services / Products Catalog Table
CREATE TABLE IF NOT EXISTS public.services (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Other',
  icon TEXT DEFAULT 'layers',
  sub_services JSONB NOT NULL DEFAULT '[]'::jsonb,
  sku TEXT DEFAULT '',
  hsn_sac TEXT DEFAULT '',
  gst_rate NUMERIC(5, 2) DEFAULT 18,
  unit TEXT DEFAULT 'Service',
  rate NUMERIC(12, 2) DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Add product columns if table already existed
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS sku TEXT DEFAULT '';
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS hsn_sac TEXT DEFAULT '';
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS gst_rate NUMERIC(5, 2) DEFAULT 18;
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS unit TEXT DEFAULT 'Service';
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS rate NUMERIC(12, 2) DEFAULT 0;

-- 2. Dynamic Custom Field Configurations Table
CREATE TABLE IF NOT EXISTS public.custom_field_configs (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL DEFAULT 'INVOICE' CHECK (entity_type IN ('INVOICE')),
  field_key TEXT NOT NULL,
  label TEXT NOT NULL,
  field_type TEXT NOT NULL CHECK (field_type IN ('text', 'number', 'date', 'dropdown', 'checkbox', 'textarea')),
  required BOOLEAN NOT NULL DEFAULT false,
  enabled BOOLEAN NOT NULL DEFAULT true,
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  placeholder TEXT DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (entity_type, field_key)
);

-- 3. Add custom_fields JSONB column to public.invoices
ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;

-- 4. Indexes
CREATE INDEX IF NOT EXISTS idx_services_status ON public.services (status);
CREATE INDEX IF NOT EXISTS idx_custom_fields_entity_order ON public.custom_field_configs (entity_type, sort_order);

-- 5. Enable RLS (service_role only via invoice-api Edge Function)
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_field_configs ENABLE ROW LEVEL SECURITY;
