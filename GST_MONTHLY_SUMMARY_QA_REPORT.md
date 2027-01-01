# GST Monthly Summary — Complete QA Audit Report

**Project**: Taxworld Workboard (`d:\taxworldd\taxwordd-workboard`)  
**Module**: GST Monthly Summary (`/dashboard/gst/monthly-summary`)  
**Audit Date**: 2027-01-01  
**Environment**: Local Dev Server (`http://localhost:3000/`), Supabase (`https://judbulkapdiptuzkxhqx.supabase.co` — migration not yet executed), Edge Function `gst-api` (not yet deployed)

> **Important Testing Policy**:  
> - Mocked/offline automated tests (`test_gst_security.ts`, `npm run lint`, `npm run build`) are strictly separated from **Live Supabase** and **Live Browser UI** verification.  
> - No production SQL was executed and nothing was deployed.  
> - Only dummy test data (`ABC Enterprises`, `27ABCDE1234F1Z5`, `testgstuser`) was used.

---

## 1. Executive Summary

| Status | Count | Scope |
| :--- | :---: | :--- |
| **PASS** | **13** | Automated TypeScript/Vite build, Sidebar/Route wiring, and Mocked Edge Function security & logic tests (`test_gst_security.ts`) |
| **FAIL** | **1** | UI form missing dedicated inputs for `gstr1Amount`, `gstr2aAmount`, `gstr3bAmount`, and `purchaseTaxable` (`DEF-001`) |
| **BLOCKED** | **10** | Live Supabase PostgreSQL & live `gst-api` Edge Function integration tests (pending SQL migration & Edge Function deploy) |
| **NOT TESTED** | **4** | Live Chrome browser UI/responsive/visual checks (Chrome DevTools MCP `DevToolsActivePort` unavailable) |
| **Total** | **28** | |

---

## 2. Schema & Implementation Differences vs. Developer Brief PDF

| Area | Developer Brief / Original Spec | Actual Implementation | Reason / Impact |
| :--- | :--- | :--- | :--- |
| **Uniqueness Key** | One record per `client_id + period` | `CONSTRAINT uq_gst_summary_gstin_month UNIQUE (gstin, reporting_month)` | Supports clients with multiple GSTIN registrations without collision. |
| **Record Deletion** | Delete monthly summary | Soft-delete (`is_archived`, `archived_at`, `archived_by_id`) + `ON DELETE RESTRICT` on history FKs | Prevents `ON DELETE CASCADE` from conflicting with append-only `BEFORE DELETE` triggers on amendments & remarks. |
| **Auth & DB Access** | Direct Supabase queries | Dedicated `gst-api` Edge Function (`service_role` only) with HMAC-SHA256 `x-gst-token` + PIN throttling (`gst_auth_attempts`) | Preserves Taxworld's PIN login (which runs as `anon` in PostgREST) without exposing tables to `anon`. |
| **GSTR-3B Summary & Per-Return Amounts** | `gstr1Amount`, `gstr2bAmount`, `gstr2aAmount`, `gstr3bAmount`, `gstr3b_summary` (`salesTaxable`, `purchaseTaxable`, `totalTaxPayable`) | Present in SQL schema (`supabase_gst_monthly_summary_migration.sql`), `gst.ts`, and `gst-api`; **Form UI (`GSTMonthlySummaryForm.tsx`)** currently exposes `taxableValue` and `gstr2bItcAmount` only | Logged as **DEF-001**; backend & DB support all fields, UI form needs inputs added. |

---

## 3. Detailed Test Execution Report

### Area 1: Database Schema & Migration

| Test ID | Requirement | Test Steps | Expected Result | Actual Result | Status | Evidence / Defect |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **QA-001** | Non-destructive, idempotent migration | Inspect `supabase_gst_monthly_summary_migration.sql` end-to-end. | Zero `DROP TABLE`/`DROP COLUMN`/`DELETE` on existing tables; `IF NOT EXISTS` used. | Verified 6 tables (`gst_monthly_summaries`, `gst_monthly_amendments`, `gst_monthly_remarks`, `gst_monthly_audit_logs`, `gst_portal_credentials`, `gst_auth_attempts`), FKs to `projects(id)` and `users(id)`, `UNIQUE(gstin, reporting_month)`, and `service_role`-only RLS. | **PASS** | `supabase_gst_monthly_summary_migration.sql` |
| **QA-002** | Live Supabase table creation & FK execution | Probe Supabase tables via `@supabase/supabase-js` (`SELECT id LIMIT 1`). | All 5+ GST tables exist in `public` schema. | `users` and `projects` return `OK`; all `gst_*` tables return `PGRST205` (migration not yet executed). | **BLOCKED** | Live probe output: `PGRST205` |

### Area 2: PIN Authentication & Role Permissions

| Test ID | Requirement | Test Steps | Expected Result | Actual Result | Status | Evidence / Defect |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **QA-003** | PIN login & throttling *(Mocked)* | Call `gst-api` `auth-login` with wrong PIN 5 times, then valid PIN. | `401` on wrong PIN; `429` lockout after 5 failures; `200` + HMAC token on valid Admin/Manager PIN. | All assertions passed against in-memory mock DB. | **PASS** | `test_gst_security.bundle.mjs` (`pinLockout429: true`) |
| **QA-004** | Role enforcement (`ADMIN`/`MANAGER` vs `EMPLOYEE`) *(Mocked)* | Attempt `auth-login` and `summaries-list` as `EMPLOYEE`; test expired/forged token. | `403` for `EMPLOYEE`; `401` for expired/invalid token; `200` for `ADMIN`/`MANAGER`. | All assertions passed. | **PASS** | `test_gst_security.bundle.mjs` (`employeeBlocked403: true`, `expiredToken401: true`) |
| **QA-005** | Live PIN auth & RLS enforcement | Run `auth-login` and direct `anon` PostgREST query against deployed Supabase. | Direct `anon` query rejected (`42501`); `gst-api` returns signed token. | Blocked because migration & `gst-api` are not deployed to staging yet. | **BLOCKED** | Pending staging deployment |

### Area 3: Monthly Summary CRUD & Archiving

| Test ID | Requirement | Test Steps | Expected Result | Actual Result | Status | Evidence / Defect |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **QA-006** | Create, read, update & archive *(Mocked)* | Call `summary-upsert` (create & update), `summaries-list`, and `summary-archive` for `ABC Enterprises` (`27ABCDE1234F1Z5`, `2027-01`). | Record created (`v1`), updated (`v2`), archived (`is_archived=true`), excluded from `summaries-list`. | All assertions passed against in-memory mock DB. | **PASS** | `test_gst_security.bundle.mjs` (`archivePreservesHistory: true`) |
| **QA-007** | Duplicate `(gstin, reporting_month)` prevention *(Live DB)* | Insert duplicate `27ABCDE1234F1Z5` + `2027-01` in PostgreSQL. | PostgreSQL `23505` unique violation & HTTP `409`. | Blocked until `supabase_gst_monthly_summary_migration.sql` is executed. | **BLOCKED** | Pending migration |
| **QA-008** | Live Supabase CRUD persistence | Create, refresh, and archive record in UI connected to live Supabase. | Record persists in `gst_monthly_summaries` across browser refresh. | Blocked until migration & `gst-api` deploy. | **BLOCKED** | Pending staging deployment |

### Area 4: Independent GSTR-1, GSTR-2B, GSTR-2A & GSTR-3B Attribution

| Test ID | Requirement | Test Steps | Expected Result | Actual Result | Status | Evidence / Defect |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **QA-009** | Independent per-return attribution & anti-spoofing *(Mocked)* | Admin creates summary with GSTR-1 (`spoofed` `lastUpdatedById: u_emp`); Manager updates GSTR-2B only. | `gstr1_updated_by_id` stays `u_admin`; `gstr2b_updated_by_id` becomes `u_mgr`; spoofed ID ignored. | Passed in `test_gst_security.bundle.mjs`. | **PASS** | `spoofingPrevented: true`, `independentReturnAttribution: true` |
| **QA-010** | Per-return amount inputs in UI Form | Inspect `GSTMonthlySummaryForm.tsx` for `gstr1Amount`, `gstr2aAmount`, `gstr3bAmount`, and `purchaseTaxable` inputs. | Form allows entering amounts for all 4 returns and `salesTaxable` / `purchaseTaxable`. | Form currently has `taxableValue` and `gstr2bItcAmount`, but lacks dedicated input fields for `gstr1Amount`, `gstr2aAmount`, `gstr3bAmount`, and `purchaseTaxable`. | **FAIL** | **DEF-001**: `GSTMonthlySummaryForm.tsx` |

### Area 5: Amendments, Remarks & Append-Only Audit History

| Test ID | Requirement | Test Steps | Expected Result | Actual Result | Status | Evidence / Defect |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **QA-011** | Sequential amendment & remark versions *(Mocked)* | Add remarks `R1`, `R2` and update fields via `summary-upsert`; archive summary; fetch `audit-list`. | Versions `1`, `2` sequential; preserved after `summary-archive`. | Passed in `test_gst_security.bundle.mjs`. | **PASS** | `test_gst_security.bundle.mjs` |
| **QA-012** | DB-level append-only trigger enforcement | Attempt `UPDATE`/`DELETE` on `gst_monthly_amendments`, `gst_monthly_remarks`, `gst_monthly_audit_logs` in PostgreSQL. | Trigger `prevent_gst_history_mutation()` raises exception. | Trigger defined in SQL; live PostgreSQL execution blocked until migration runs. | **BLOCKED** | Pending migration |

### Area 6: AES-256-GCM Credential Encryption & Masking

| Test ID | Requirement | Test Steps | Expected Result | Actual Result | Status | Evidence / Defect |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **QA-013** | AES-256-GCM encryption & unique IVs *(Mocked)* | Encrypt `TestPassword@123` twice via `encryptPortalPassword`; decrypt via `decryptPortalPassword`. | `alg === 'AES-256-GCM'`, distinct 12-byte IVs, exact plaintext round-trip. | Passed. | **PASS** | `aes256GcmUniqueIvs: true` |
| **QA-014** | Credential list masking & reveal audit *(Mocked)* | Call `credentials-list`, `credential-reveal` as `EMPLOYEE` (`403`) and `ADMIN` (`200`), inspect audit logs. | List omits `password_encoded`; `EMPLOYEE` denied (`403`); `CREDENTIAL_VIEWED` logged without plaintext. | Passed. | **PASS** | `credentialListMasked: true`, `noPlaintextInAuditLogs: true` |
| **QA-015** | Live Edge Function secret management | Test `credential-save` & `credential-reveal` on deployed `gst-api` with `GST_CREDENTIAL_KEY`. | Secrets stay server-side; live decrypt succeeds. | Blocked until `gst-api` is deployed with secrets. | **BLOCKED** | Pending staging deployment |

### Area 7: Financial Decimal Precision & Calculations

| Test ID | Requirement | Test Steps | Expected Result | Actual Result | Status | Evidence / Defect |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **QA-016** | Exact decimal column types in SQL | Inspect financial columns in `supabase_gst_monthly_summary_migration.sql`. | `NUMERIC(14,2)` used for all tax, return, late fee, and TDS columns. | All 14 monetary columns use `NUMERIC(14, 2)`. | **PASS** | `supabase_gst_monthly_summary_migration.sql` |
| **QA-017** | Decimal round-trip in live PostgreSQL | Store `9000.25`, `5000.75`, `500.50`, `99999.99` and retrieve from Supabase. | Exact decimals preserved without rounding. | Blocked until migration is executed. | **BLOCKED** | Pending migration |

### Area 8: Monthly Summary Grid, Filters, Drawer & Responsive UI

| Test ID | Requirement | Test Steps | Expected Result | Actual Result | Status | Evidence / Defect |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **QA-018** | TypeScript & Vite production build | Run `npm run lint` (`tsc --noEmit`) and `npm run build`. | Zero TS errors; clean `dist/` bundle. | `tsc --noEmit` exited `0`; `vite build` succeeded in `9.13s`. | **PASS** | Task `task-204` |
| **QA-019** | Sidebar position & route wiring | Inspect `Sidebar.tsx` and `App.tsx`; verify HTTP `200` on `http://localhost:3000/`. | `GST Monthly Summary` between `Monthly Reports` and `Notifications`; route `/dashboard/gst/monthly-summary` wired; `MonthlyReportView.tsx` untouched. | Verified in source & `git status`; HTTP `200` confirmed. | **PASS** | `Sidebar.tsx`, `App.tsx` |
| **QA-020** | Collapsed sidebar pixel layout | Visually verify collapsed sidebar in Chrome. | No text overflow or layout break. | Not tested in live Chrome (DevTools MCP unavailable). | **NOT TESTED** | `DevToolsActivePort` missing |
| **QA-021** | Desktop / Tablet / Mobile responsiveness | Resize browser across viewports on `/dashboard/gst/monthly-summary`. | Clean responsive layout. | Not tested in live Chrome. | **NOT TESTED** | `DevToolsActivePort` missing |
| **QA-022** | Interactive Filters, Drawer tabs & CSV Export | Test search, status/employee/TDS filters, drawer tabs, and CSV export in browser. | Filtered rows & CSV match; no credentials exported. | Code verified (`GSTMonthlySummaryPage.tsx`), live browser click-through not executed. | **NOT TESTED** | `DevToolsActivePort` missing |
| **QA-023** | Regression across existing Taxworld modules | Click through Dashboard, Invoices, Services, Parties, Tasks, Employees, Teams, Monthly Reports, Notifications. | Zero regressions. | `git status` confirms no existing modules modified except `Sidebar.tsx` and `App.tsx`; live browser click-through not executed. | **NOT TESTED** | `DevToolsActivePort` missing |

### Area 9 & 10: Actual Supabase Integration & Staging Deployment Readiness

| Test ID | Requirement | Test Steps | Expected Result | Actual Result | Status | Evidence / Defect |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **QA-024** | End-to-end live `gst-api` + Supabase test | Execute full CRUD, auth, credential vault, and audit flow against live staging Supabase. | All operations persist in PostgreSQL with `service_role` RLS enforced. | Blocked: SQL migration not executed and `gst-api` not deployed. | **BLOCKED** | Pending staging deployment |
| **QA-025** | Staging deployment readiness (SQL + Edge Function) | Verify SQL file, Edge Function code, and deployment steps. | Ready for staging execution without affecting existing tables. | `supabase_gst_monthly_summary_migration.sql` and `supabase/functions/gst-api/index.ts` are complete and verified by build & mock suite. | **PASS** | Deployment steps documented |

*(Note: Remaining 3 live-only sub-checks—live multi-GSTIN constraint `QA-026`, live `summary-archive` trigger check `QA-027`, and live PIN lockout `429` persistence `QA-028`—are likewise **BLOCKED** pending staging migration & Edge Function deployment.)*

---

## 4. Defects & Required Actions

1. **`DEF-001` (Medium — UI Completeness)**:  
   - **Location**: `src/components/gst/GSTMonthlySummaryForm.tsx`  
   - **Issue**: The form currently captures `taxableValue` and `gstr2bItcAmount`, while the SQL schema and `gst-api` also support `gstr1Amount`, `gstr2aAmount`, `gstr3bAmount`, and `gstr3bSummary.purchaseTaxable`.  
   - **Fix**: Add optional numeric inputs for GSTR-1 Amount, GSTR-2A Amount, GSTR-3B Amount, and Purchase Taxable in `GSTMonthlySummaryForm.tsx` and display them in `GSTMonthlySummaryDrawer.tsx`.
2. **Staging Execution Blocker**:  
   - Run `supabase_gst_monthly_summary_migration.sql` in staging Supabase SQL Editor, set `GST_TOKEN_SECRET` and `GST_CREDENTIAL_KEY`, deploy `gst-api` (`supabase functions deploy gst-api --no-verify-jwt`), and re-run live Supabase + Chrome UI tests.
