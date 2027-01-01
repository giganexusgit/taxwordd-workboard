import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ISSUER = 'taxworld-gst-api';
const TOKEN_VERSION = 1;
const TOKEN_TTL_SECONDS = 8 * 60 * 60; // 8 hours
const MAX_PIN_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;
const ALLOWED_ROLES = new Set(['ADMIN', 'MANAGER']);

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-gst-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const byteA = i < a.length ? a[i] : 0;
    const byteB = i < b.length ? b[i] : 0;
    diff |= byteA ^ byteB;
  }
  return diff === 0;
}

function timingSafeEqualString(a: string, b: string): boolean {
  const enc = new TextEncoder();
  return timingSafeEqualBytes(enc.encode(a), enc.encode(b));
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array | null {
  try {
    const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(str: string): Uint8Array {
  const binary = atob(str);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

const MAX_NUMERIC_14_2 = 999999999999.99;

function parseValidatedMoney(val: unknown, label: string): number {
  if (val === undefined || val === null || val === '') return 0;
  const str = String(val).trim();
  if (str.startsWith('-')) {
    throw new Error(`${label} cannot be negative.`);
  }
  if (!/^\d+(\.\d{1,2})?$/.test(str)) {
    throw new Error(`${label} must have at most 2 decimal places.`);
  }
  const num = Number(str);
  if (!Number.isFinite(num) || num > MAX_NUMERIC_14_2) {
    throw new Error(`${label} exceeds NUMERIC(14,2) precision.`);
  }
  return num;
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`;
}

// ==================== HMAC-SHA256 SESSION TOKENS ====================
export interface GstTokenClaims {
  iss: string;
  ver: number;
  sub: string;
  role: string;
  iat: number;
  exp: number;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function signGstToken(
  userId: string,
  role: string,
  secret: string,
  ttlSeconds = TOKEN_TTL_SECONDS
): Promise<{ token: string; exp: number }> {
  const now = Math.floor(Date.now() / 1000);
  const exp = now + ttlSeconds;
  const claims: GstTokenClaims = {
    iss: ISSUER,
    ver: TOKEN_VERSION,
    sub: userId,
    role,
    iat: now,
    exp,
  };
  const payloadB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(claims)));
  const key = await importHmacKey(secret);
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
  const sigB64 = toBase64Url(new Uint8Array(sigBuf));
  return { token: `${payloadB64}.${sigB64}`, exp };
}

export async function verifyGstToken(
  token: string,
  secret: string
): Promise<GstTokenClaims | null> {
  if (!token || !token.includes('.')) return null;
  const [payloadB64, sigB64] = token.split('.');
  if (!payloadB64 || !sigB64) return null;

  const sigBytes = fromBase64Url(sigB64);
  if (!sigBytes) return null;

  const key = await importHmacKey(secret);
  const expectedBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
  if (!timingSafeEqualBytes(sigBytes, new Uint8Array(expectedBuf))) {
    return null;
  }

  const payloadBytes = fromBase64Url(payloadB64);
  if (!payloadBytes) return null;

  try {
    const claims = JSON.parse(new TextDecoder().decode(payloadBytes)) as GstTokenClaims;
    const now = Math.floor(Date.now() / 1000);
    if (claims.iss !== ISSUER || claims.ver !== TOKEN_VERSION || !claims.sub) {
      return null;
    }
    if (typeof claims.exp !== 'number' || claims.exp <= now) {
      return null;
    }
    return claims;
  } catch {
    return null;
  }
}

// ==================== AES-256-GCM CREDENTIAL ENCRYPTION ====================
async function importAes256Key(keyBase64: string): Promise<CryptoKey> {
  if (!keyBase64) {
    throw new Error('GST_CREDENTIAL_KEY is not configured');
  }
  const raw = fromBase64(keyBase64.trim());
  if (raw.length !== 32) {
    throw new Error('GST_CREDENTIAL_KEY must decode to exactly 32 bytes (256 bits)');
  }
  return await crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
}

export async function encryptPortalPassword(
  plaintext: string,
  keyBase64: string
): Promise<{ ciphertext: string; iv: string; alg: string; keyVersion: number }> {
  const key = await importAes256Key(keyBase64);
  const iv = crypto.getRandomValues(new Uint8Array(12)); // 96-bit random IV per encryption
  const encoded = new TextEncoder().encode(plaintext);
  const encryptedBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  return {
    ciphertext: toBase64(new Uint8Array(encryptedBuf)),
    iv: toBase64(iv),
    alg: 'AES-256-GCM',
    keyVersion: 1,
  };
}

export async function decryptPortalPassword(
  ciphertextBase64: string,
  ivBase64: string,
  keyBase64: string
): Promise<string> {
  const key = await importAes256Key(keyBase64);
  const iv = fromBase64(ivBase64);
  const ciphertext = fromBase64(ciphertextBase64);
  const decryptedBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
  return new TextDecoder().decode(decryptedBuf);
}

// ==================== RUNTIME CONFIG & HANDLER ====================
export interface GstApiRuntime {
  supabaseClient: any;
  tokenSecret: string;
  credentialKey: string;
}

function getDefaultRuntime(): GstApiRuntime {
  const url = Deno.env.get('SUPABASE_URL') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const tokenSecret = Deno.env.get('GST_TOKEN_SECRET') || '';
  const credentialKey = Deno.env.get('GST_CREDENTIAL_KEY') || '';
  const supabaseClient = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return { supabaseClient, tokenSecret, credentialKey };
}

export async function handleGstApiRequest(
  req: Request,
  runtimeOverride?: GstApiRuntime
): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  let body: Record<string, any>;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body' }, 400);
  }

  const action = typeof body?.action === 'string' ? body.action.trim() : '';
  if (!action) {
    return jsonResponse({ error: 'Missing action' }, 400);
  }

  const rt = runtimeOverride || getDefaultRuntime();
  if (!rt.tokenSecret) {
    return jsonResponse({ error: 'Server configuration error: GST_TOKEN_SECRET missing' }, 500);
  }

  const sb = rt.supabaseClient;

  // ---------- 1. AUTH LOGIN (PIN verification + throttling) ----------
  if (action === 'auth-login') {
    const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
    const pin = typeof body.pin === 'string' ? body.pin.trim() : '';

    if (!userId || !pin) {
      return jsonResponse({ error: 'userId and pin are required' }, 400);
    }

    // Check PIN attempt throttling
    const { data: attemptRow } = await sb
      .from('gst_auth_attempts')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (attemptRow?.locked_until && new Date(attemptRow.locked_until).getTime() > Date.now()) {
      return jsonResponse(
        { error: 'Too many failed PIN attempts. Account temporarily locked.' },
        429
      );
    }

    const { data: dbUser, error: userErr } = await sb
      .from('users')
      .select('id, name, email, role, pin, active')
      .eq('id', userId)
      .maybeSingle();

    if (userErr) {
      return jsonResponse({ error: 'Authentication lookup failed' }, 500);
    }

    if (!dbUser || !dbUser.active) {
      return jsonResponse({ error: 'Invalid or inactive user account' }, 401);
    }

    if (!timingSafeEqualString(String(dbUser.pin || ''), pin)) {
      const nextCount = (attemptRow?.failed_count || 0) + 1;
      const lockedUntil =
        nextCount >= MAX_PIN_ATTEMPTS
          ? new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000).toISOString()
          : null;
      await sb.from('gst_auth_attempts').upsert({
        user_id: userId,
        failed_count: nextCount,
        locked_until: lockedUntil,
        updated_at: new Date().toISOString(),
      });
      return jsonResponse({ error: 'Invalid PIN' }, 401);
    }

    if (!ALLOWED_ROLES.has(dbUser.role)) {
      return jsonResponse(
        { error: 'Forbidden: Only ADMIN and MANAGER roles can access GST Monthly Summary' },
        403
      );
    }

    // Clear failed attempts on success
    await sb.from('gst_auth_attempts').delete().eq('user_id', userId);

    const { token, exp } = await signGstToken(dbUser.id, dbUser.role, rt.tokenSecret);
    return jsonResponse({
      token,
      expiresAt: exp,
      user: { id: dbUser.id, name: dbUser.name, role: dbUser.role },
    });
  }

  // ---------- 2. VERIFY SESSION TOKEN FOR ALL PROTECTED ACTIONS ----------
  const token =
    req.headers.get('x-gst-token') ||
    (typeof body.token === 'string' ? body.token : '');

  const claims = await verifyGstToken(token, rt.tokenSecret);
  if (!claims) {
    return jsonResponse({ error: 'Unauthorized: Invalid or expired GST session token' }, 401);
  }

  // Resolve trusted actor directly from public.users (ignore any client-supplied actor/employeeId)
  const { data: actor, error: actorErr } = await sb
    .from('users')
    .select('id, name, role, active')
    .eq('id', claims.sub)
    .maybeSingle();

  if (actorErr || !actor || !actor.active) {
    return jsonResponse({ error: 'Unauthorized: User account inactive or not found' }, 401);
  }

  if (!ALLOWED_ROLES.has(actor.role)) {
    return jsonResponse(
      { error: 'Forbidden: Insufficient role permissions for GST operations' },
      403
    );
  }

  const now = new Date().toISOString();

  async function writeAudit(input: {
    summaryId?: string;
    clientName?: string;
    gstin?: string;
    action: string;
    fieldChanged?: string;
    oldValue?: string;
    newValue?: string;
    details: string;
  }) {
    await sb.from('gst_monthly_audit_logs').insert({
      id: makeId('gst_aud'),
      summary_id: input.summaryId || null,
      client_name: input.clientName || null,
      gstin: input.gstin || null,
      action: input.action,
      field_changed: input.fieldChanged || null,
      old_value: input.oldValue || null,
      new_value: input.newValue || null,
      details: input.details,
      performed_by_id: actor.id,
      performed_by_name: actor.name,
      performed_by_role: actor.role,
      created_at: now,
    });
  }

  // ---------- 3. SUMMARIES LIST ----------
  if (action === 'summaries-list') {
    let query = sb
      .from('gst_monthly_summaries')
      .select('*')
      .eq('is_archived', false)
      .order('updated_at', { ascending: false });

    if (typeof body.reportingMonth === 'string' && body.reportingMonth.trim()) {
      query = query.eq('reporting_month', body.reportingMonth.trim());
    }

    const { data, error } = await query;
    if (error) return jsonResponse({ error: error.message }, 500);
    return jsonResponse({ summaries: data || [] });
  }

  // ---------- 4. SUMMARY UPSERT ----------
  if (action === 'summary-upsert') {
    const p = body.payload;
    if (!p || typeof p !== 'object' || !p.clientName || !p.gstin || !p.reportingMonth) {
      return jsonResponse({ error: 'clientName, gstin, and reportingMonth are required' }, 400);
    }

    const normalizedGstin = String(p.gstin).toUpperCase().trim();
    const reportingMonth = String(p.reportingMonth).trim();

    try {
      parseValidatedMoney(p.cgst, 'CGST');
      parseValidatedMoney(p.sgst, 'SGST');
      parseValidatedMoney(p.igst, 'IGST');
      parseValidatedMoney(p.lateFees, 'Late Fees');
      parseValidatedMoney(p.taxableValue, 'Taxable Value');
      if (p.gstr3bSummary) {
        parseValidatedMoney(p.gstr3bSummary.salesTaxable, 'Sales Taxable');
        parseValidatedMoney(p.gstr3bSummary.purchaseTaxable, 'Purchase Taxable');
        parseValidatedMoney(p.gstr3bSummary.totalTaxPayable, 'Total Tax Payable');
      }
    } catch (valErr: any) {
      return jsonResponse({ error: valErr?.message || 'Invalid monetary input' }, 400);
    }

    // Check duplicate (gstin, reporting_month)
    const { data: dupRow } = await sb
      .from('gst_monthly_summaries')
      .select('id')
      .eq('gstin', normalizedGstin)
      .eq('reporting_month', reportingMonth)
      .maybeSingle();

    if (dupRow && dupRow.id !== p.id) {
      return jsonResponse(
        {
          error: `A GST monthly summary for ${normalizedGstin} in ${reportingMonth} already exists.`,
        },
        409
      );
    }

    let existing: any = null;
    if (p.id) {
      const { data } = await sb
        .from('gst_monthly_summaries')
        .select('*')
        .eq('id', p.id)
        .maybeSingle();
      existing = data;
    }

    const summaryId = existing ? existing.id : makeId('gst_sum');
    const nextVersion = existing ? Number(existing.version || 1) + 1 : 1;

    const gstr1Changed =
      !existing ||
      existing.gstr1_status !== p.gstr1Status ||
      Number(existing.gstr1_amount || 0) !== Number(p.gstr1Amount || 0) ||
      (existing.gstr1_filed_date || '') !== (p.gstr1FiledDate || '') ||
      (existing.gstr1_arn || '') !== (p.gstr1Arn || '');

    const gstr2bChanged =
      !existing ||
      existing.gstr2b_status !== p.gstr2bStatus ||
      Number(existing.gstr2b_amount || 0) !== Number(p.gstr2bAmount || 0) ||
      Number(existing.gstr2b_itc_amount || 0) !== Number(p.gstr2bItcAmount || 0) ||
      (existing.gstr2b_reconciled_date || '') !== (p.gstr2bReconciledDate || '');

    const gstr2aChanged =
      !existing ||
      existing.gstr2a_status !== p.gstr2aStatus ||
      Number(existing.gstr2a_amount || 0) !== Number(p.gstr2aAmount || 0) ||
      (existing.gstr2a_reviewed_date || '') !== (p.gstr2aReviewedDate || '');

    const gstr3bChanged =
      !existing ||
      existing.gstr3b_status !== p.gstr3bStatus ||
      Number(existing.gstr3b_amount || 0) !== Number(p.gstr3bAmount || 0) ||
      (existing.gstr3b_filed_date || '') !== (p.gstr3bFiledDate || '') ||
      (existing.gstr3b_arn || '') !== (p.gstr3bArn || '');

    const row = {
      id: summaryId,
      client_id: p.clientId || null,
      client_name: String(p.clientName).trim(),
      gstin: normalizedGstin,
      trade_name: p.tradeName || null,
      state: p.state || null,
      reporting_month: reportingMonth,
      reporting_year: Number(p.reportingYear),
      month_number: Number(p.monthNumber),

      gstr1_status: p.gstr1Status || 'PENDING',
      gstr1_amount: Number(p.gstr1Amount || 0),
      gstr1_filed_date: p.gstr1FiledDate || null,
      gstr1_arn: p.gstr1Arn || null,
      gstr1_updated_by_id: gstr1Changed ? actor.id : existing?.gstr1_updated_by_id || null,
      gstr1_updated_by_name: gstr1Changed ? actor.name : existing?.gstr1_updated_by_name || null,
      gstr1_updated_at: gstr1Changed ? now : existing?.gstr1_updated_at || null,

      gstr2b_status: p.gstr2bStatus || 'PENDING',
      gstr2b_amount: Number(p.gstr2bAmount || 0),
      gstr2b_reconciled_date: p.gstr2bReconciledDate || null,
      gstr2b_itc_amount: Number(p.gstr2bItcAmount || 0),
      gstr2b_updated_by_id: gstr2bChanged ? actor.id : existing?.gstr2b_updated_by_id || null,
      gstr2b_updated_by_name: gstr2bChanged ? actor.name : existing?.gstr2b_updated_by_name || null,
      gstr2b_updated_at: gstr2bChanged ? now : existing?.gstr2b_updated_at || null,

      gstr2a_status: p.gstr2aStatus || 'PENDING',
      gstr2a_amount: Number(p.gstr2aAmount || 0),
      gstr2a_reviewed_date: p.gstr2aReviewedDate || null,
      gstr2a_updated_by_id: gstr2aChanged ? actor.id : existing?.gstr2a_updated_by_id || null,
      gstr2a_updated_by_name: gstr2aChanged ? actor.name : existing?.gstr2a_updated_by_name || null,
      gstr2a_updated_at: gstr2aChanged ? now : existing?.gstr2a_updated_at || null,

      gstr3b_status: p.gstr3bStatus || 'PENDING',
      gstr3b_amount: Number(p.gstr3bAmount || 0),
      gstr3b_filed_date: p.gstr3bFiledDate || null,
      gstr3b_arn: p.gstr3bArn || null,
      gstr3b_updated_by_id: gstr3bChanged ? actor.id : existing?.gstr3b_updated_by_id || null,
      gstr3b_updated_by_name: gstr3bChanged ? actor.name : existing?.gstr3b_updated_by_name || null,
      gstr3b_updated_at: gstr3bChanged ? now : existing?.gstr3b_updated_at || null,

      gstr3b_summary: p.gstr3bSummary || existing?.gstr3b_summary || {
        salesTaxable: Number(p.taxableValue || 0),
        purchaseTaxable: 0,
        totalTaxPayable: Number(p.netTaxPayable || 0),
      },

      taxable_value: Number(p.taxableValue || 0),
      cgst: Number(p.cgst || 0),
      sgst: Number(p.sgst || 0),
      igst: Number(p.igst || 0),
      cess: Number(p.cess || 0),
      late_fees: Number(p.lateFees || 0),
      interest: Number(p.interest || 0),
      itc_claimed: Number(p.itcClaimed || 0),
      net_tax_payable: Number(p.netTaxPayable || 0),

      tds_applicable: Boolean(p.tdsApplicable),
      tds_amount: p.tdsApplicable ? Number(p.tdsAmount || 0) : 0,
      f7_applicable: Boolean(p.f7Applicable),
      f7_remarks: p.f7Applicable ? p.f7Remarks || null : null,

      assigned_employee_id: p.assignedEmployeeId || actor.id,
      assigned_employee_name: p.assignedEmployeeName || actor.name,
      last_updated_by_id: actor.id,
      last_updated_by_name: actor.name,
      current_remark: p.currentRemark || null,
      version: nextVersion,
      is_archived: false,
      created_at: existing ? existing.created_at : now,
      updated_at: now,
    };

    const { error: upsertErr } = existing
      ? await sb.from('gst_monthly_summaries').update(row).eq('id', summaryId)
      : await sb.from('gst_monthly_summaries').insert(row);

    if (upsertErr) {
      if (upsertErr.code === '23505') {
        return jsonResponse(
          { error: `Duplicate record rejected for ${normalizedGstin} (${reportingMonth}).` },
          409
        );
      }
      return jsonResponse({ error: upsertErr.message }, 500);
    }

    if (existing) {
      // Auto-record sequential amendments + structured audit entries for tracked field diffs
      const tracked: Array<{ col: string; label: string; rt: string }> = [
        { col: 'gstr1_status', label: 'GSTR-1 Status', rt: 'GSTR-1' },
        { col: 'gstr1_amount', label: 'GSTR-1 Amount', rt: 'GSTR-1' },
        { col: 'gstr2b_status', label: 'GSTR-2B Status', rt: 'GSTR-2B' },
        { col: 'gstr2b_amount', label: 'GSTR-2B Amount', rt: 'GSTR-2B' },
        { col: 'gstr2a_status', label: 'GSTR-2A Status', rt: 'GSTR-2A' },
        { col: 'gstr2a_amount', label: 'GSTR-2A Amount', rt: 'GSTR-2A' },
        { col: 'gstr3b_status', label: 'GSTR-3B Status', rt: 'GSTR-3B' },
        { col: 'gstr3b_amount', label: 'GSTR-3B Amount', rt: 'GSTR-3B' },
        { col: 'taxable_value', label: 'Taxable Value', rt: 'GSTR-3B' },
        { col: 'cgst', label: 'CGST', rt: 'GSTR-3B' },
        { col: 'sgst', label: 'SGST', rt: 'GSTR-3B' },
        { col: 'igst', label: 'IGST', rt: 'GSTR-3B' },
        { col: 'late_fees', label: 'Late Fees', rt: 'GSTR-3B' },
        { col: 'tds_applicable', label: 'TDS Applicable', rt: 'GENERAL' },
        { col: 'f7_applicable', label: 'F7 Applicable', rt: 'GENERAL' },
      ];

      const { data: latestAmd } = await sb
        .from('gst_monthly_amendments')
        .select('version')
        .eq('summary_id', summaryId)
        .order('version', { ascending: false })
        .limit(1)
        .maybeSingle();

      let amdVer = Number(latestAmd?.version || 0);
      for (const t of tracked) {
        const prevVal = String((existing as any)[t.col] ?? '');
        const newVal = String((row as any)[t.col] ?? '');
        if (prevVal !== newVal) {
          amdVer += 1;
          await sb.from('gst_monthly_amendments').insert({
            id: makeId('gst_amd'),
            summary_id: summaryId,
            version: amdVer,
            return_type: t.rt,
            field_changed: t.label,
            previous_value: prevVal,
            new_value: newVal,
            reason: p.amendmentReason || `Updated ${t.label} in v${nextVersion}`,
            amended_by_id: actor.id,
            amended_by_name: actor.name,
            created_at: now,
          });
          await writeAudit({
            summaryId,
            clientName: row.client_name,
            gstin: row.gstin,
            action: 'UPDATED',
            fieldChanged: t.label,
            oldValue: prevVal,
            newValue: newVal,
            details: `${t.label} changed from "${prevVal}" to "${newVal}"`,
          });
        }
      }
    } else {
      await writeAudit({
        summaryId,
        clientName: row.client_name,
        gstin: row.gstin,
        action: 'CREATED',
        details: `Created GST monthly summary for ${row.client_name} (${row.gstin}) - ${row.reporting_month}`,
      });
    }

    return jsonResponse({ summary: row });
  }

  // ---------- 5. SUMMARY ARCHIVE (SOFT-DELETE) ----------
  if (action === 'summary-archive') {
    const summaryId = typeof body.summaryId === 'string' ? body.summaryId.trim() : '';
    if (!summaryId) return jsonResponse({ error: 'summaryId is required' }, 400);

    const { data: existing } = await sb
      .from('gst_monthly_summaries')
      .select('id, client_name, gstin, reporting_month')
      .eq('id', summaryId)
      .maybeSingle();

    if (!existing) return jsonResponse({ error: 'Summary not found' }, 404);

    const { error } = await sb
      .from('gst_monthly_summaries')
      .update({
        is_archived: true,
        archived_at: now,
        archived_by_id: actor.id,
        updated_at: now,
      })
      .eq('id', summaryId);

    if (error) return jsonResponse({ error: error.message }, 500);

    await writeAudit({
      summaryId,
      clientName: existing.client_name,
      gstin: existing.gstin,
      action: 'DELETED',
      details: `Archived GST monthly summary for ${existing.client_name} (${existing.reporting_month})`,
    });

    return jsonResponse({ archived: true, summaryId });
  }

  // ---------- 6. AMENDMENT ADD (APPEND-ONLY) ----------
  if (action === 'amendment-add') {
    const { summaryId, returnType, fieldChanged, previousValue, newValue, reason } = body;
    if (!summaryId || !fieldChanged || !reason) {
      return jsonResponse({ error: 'summaryId, fieldChanged, and reason are required' }, 400);
    }

    const { data: latest } = await sb
      .from('gst_monthly_amendments')
      .select('version')
      .eq('summary_id', summaryId)
      .order('version', { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextVer = Number(latest?.version || 0) + 1;
    const record = {
      id: makeId('gst_amd'),
      summary_id: summaryId,
      version: nextVer,
      return_type: returnType || 'GENERAL',
      field_changed: String(fieldChanged),
      previous_value: String(previousValue ?? ''),
      new_value: String(newValue ?? ''),
      reason: String(reason),
      amended_by_id: actor.id,
      amended_by_name: actor.name,
      created_at: now,
    };

    const { error } = await sb.from('gst_monthly_amendments').insert(record);
    if (error) return jsonResponse({ error: error.message }, 500);

    await writeAudit({
      summaryId,
      action: 'AMENDMENT_ADDED',
      fieldChanged: record.field_changed,
      oldValue: record.previous_value,
      newValue: record.new_value,
      details: `Logged amendment v${nextVer} (${record.return_type}): ${record.field_changed}`,
    });

    return jsonResponse({ amendment: record });
  }

  // ---------- 7. REMARK ADD (APPEND-ONLY) ----------
  if (action === 'remark-add') {
    const { summaryId, remark, category } = body;
    if (!summaryId || !remark) {
      return jsonResponse({ error: 'summaryId and remark are required' }, 400);
    }

    const { data: latest } = await sb
      .from('gst_monthly_remarks')
      .select('version')
      .eq('summary_id', summaryId)
      .order('version', { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextVer = Number(latest?.version || 0) + 1;
    const record = {
      id: makeId('gst_rmk'),
      summary_id: summaryId,
      version: nextVer,
      remark: String(remark),
      category: category || 'GENERAL',
      created_by_id: actor.id,
      created_by_name: actor.name,
      created_at: now,
    };

    const { error } = await sb.from('gst_monthly_remarks').insert(record);
    if (error) return jsonResponse({ error: error.message }, 500);

    await sb
      .from('gst_monthly_summaries')
      .update({ current_remark: record.remark, updated_at: now })
      .eq('id', summaryId);

    await writeAudit({
      summaryId,
      action: 'REMARK_ADDED',
      details: `Added remark v${nextVer} (${record.category})`,
    });

    return jsonResponse({ remark: record });
  }

  // ---------- 8. AUDIT & HISTORY LIST ----------
  if (action === 'audit-list') {
    const summaryId = typeof body.summaryId === 'string' ? body.summaryId.trim() : '';
    let auditQuery = sb
      .from('gst_monthly_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);
    if (summaryId) auditQuery = auditQuery.eq('summary_id', summaryId);

    const { data: logs, error } = await auditQuery;
    if (error) return jsonResponse({ error: error.message }, 500);

    let amendments: any[] = [];
    let remarks: any[] = [];
    if (summaryId) {
      const [amdRes, rmkRes] = await Promise.all([
        sb
          .from('gst_monthly_amendments')
          .select('*')
          .eq('summary_id', summaryId)
          .order('version', { ascending: false }),
        sb
          .from('gst_monthly_remarks')
          .select('*')
          .eq('summary_id', summaryId)
          .order('version', { ascending: false }),
      ]);
      amendments = amdRes.data || [];
      remarks = rmkRes.data || [];
    }

    return jsonResponse({ logs: logs || [], amendments, remarks });
  }

  // ---------- 9. CREDENTIALS LIST (NO SECRETS RETURNED) ----------
  if (action === 'credentials-list') {
    const { data, error } = await sb
      .from('gst_portal_credentials')
      .select(
        'id, client_id, client_name, gstin, username, encryption_alg, key_version, registered_mobile, registered_email, notes, last_verified_at, updated_by_id, updated_by_name, created_at, updated_at'
      )
      .order('updated_at', { ascending: false });

    if (error) return jsonResponse({ error: error.message }, 500);
    return jsonResponse({ credentials: data || [] });
  }

  // ---------- 10. CREDENTIAL SAVE (AES-256-GCM) ----------
  if (action === 'credential-save') {
    const {
      id,
      clientId,
      clientName,
      gstin,
      username,
      plainPassword,
      registeredMobile,
      registeredEmail,
      notes,
    } = body;

    if (!clientName || !gstin || !username) {
      return jsonResponse({ error: 'clientName, gstin, and username are required' }, 400);
    }

    const normalizedGstin = String(gstin).toUpperCase().trim();
    let existing: any = null;
    if (id) {
      const { data } = await sb
        .from('gst_portal_credentials')
        .select('id, password_encoded, encryption_iv, encryption_alg, key_version, created_at')
        .eq('id', id)
        .maybeSingle();
      existing = data;
    }

    if (!existing && !plainPassword) {
      return jsonResponse({ error: 'Portal password is required for new credentials' }, 400);
    }

    let encrypted = {
      ciphertext: existing?.password_encoded || '',
      iv: existing?.encryption_iv || '',
      alg: existing?.encryption_alg || 'AES-256-GCM',
      keyVersion: existing?.key_version || 1,
    };

    if (plainPassword && typeof plainPassword === 'string') {
      encrypted = await encryptPortalPassword(plainPassword, rt.credentialKey);
    }

    const credId = existing ? existing.id : makeId('gst_cred');
    const row = {
      id: credId,
      client_id: clientId || null,
      client_name: String(clientName).trim(),
      gstin: normalizedGstin,
      username: String(username).trim(),
      password_encoded: encrypted.ciphertext,
      encryption_iv: encrypted.iv,
      encryption_alg: encrypted.alg,
      key_version: encrypted.keyVersion,
      registered_mobile: registeredMobile || null,
      registered_email: registeredEmail || null,
      notes: notes || null,
      last_verified_at: now.slice(0, 10),
      updated_by_id: actor.id,
      updated_by_name: actor.name,
      created_at: existing ? existing.created_at : now,
      updated_at: now,
    };

    const { error } = await sb.from('gst_portal_credentials').upsert(row);
    if (error) return jsonResponse({ error: error.message }, 500);

    await writeAudit({
      clientName: row.client_name,
      gstin: row.gstin,
      action: existing ? 'CREDENTIAL_UPDATED' : 'CREDENTIAL_ADDED',
      details: `${existing ? 'Updated' : 'Added'} GST portal credentials for ${row.client_name} (${row.gstin})`,
    });

    // Return masked metadata only
    const { password_encoded: _p, encryption_iv: _iv, ...safeMeta } = row;
    return jsonResponse({ credential: safeMeta });
  }

  // ---------- 11. CREDENTIAL REVEAL (SERVER-SIDE DECRYPT + AUDIT) ----------
  if (action === 'credential-reveal') {
    const credentialId = typeof body.credentialId === 'string' ? body.credentialId.trim() : '';
    if (!credentialId) return jsonResponse({ error: 'credentialId is required' }, 400);

    const { data: cred, error } = await sb
      .from('gst_portal_credentials')
      .select('id, client_name, gstin, password_encoded, encryption_iv')
      .eq('id', credentialId)
      .maybeSingle();

    if (error || !cred) return jsonResponse({ error: 'Credential not found' }, 404);
    if (!cred.encryption_iv || !cred.password_encoded) {
      return jsonResponse({ error: 'Credential ciphertext or IV missing' }, 500);
    }

    const password = await decryptPortalPassword(
      cred.password_encoded,
      cred.encryption_iv,
      rt.credentialKey
    );

    await writeAudit({
      clientName: cred.client_name,
      gstin: cred.gstin,
      action: 'CREDENTIAL_VIEWED',
      details: `Revealed GST portal password for ${cred.client_name} (${cred.gstin})`,
    });

    return jsonResponse({ password });
  }

  return jsonResponse({ error: `Unknown action: ${action}` }, 400);
}

if (typeof Deno !== 'undefined' && typeof (Deno as any).serve === 'function') {
  (Deno as any).serve((req: Request) => handleGstApiRequest(req));
}
