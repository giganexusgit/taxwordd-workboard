import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ISSUER = 'ledgerline-invoice-api';
const AUDIENCE = 'ledgerline-admin';
const TOKEN_VERSION = 1;
const TOKEN_TTL_SECONDS = 8 * 60 * 60; // 8 hours
const BROADCAST_CHANNEL = 'ledgerline:invoice-sync';

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') || '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-invoice-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200): Response {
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

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

async function hmacSha256Hex(secret: string, input: string): Promise<string> {
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(input));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

interface TokenClaims {
  iss: string;
  aud: string;
  ver: number;
  sub: string;
  iat: number;
  exp: number;
}

async function signSessionToken(userId: string, secret: string): Promise<{ token: string; exp: number }> {
  const now = Math.floor(Date.now() / 1000);
  const exp = now + TOKEN_TTL_SECONDS;
  const headerB64 = toBase64Url(new TextEncoder().encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const claims: TokenClaims = {
    iss: ISSUER,
    aud: AUDIENCE,
    ver: TOKEN_VERSION,
    sub: userId,
    iat: now,
    exp,
  };
  const payloadB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(claims)));
  const signingInput = `${headerB64}.${payloadB64}`;
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signingInput));
  const sigB64 = toBase64Url(new Uint8Array(sig));
  return { token: `${signingInput}.${sigB64}`, exp };
}

async function verifySessionToken(token: string, secret: string): Promise<TokenClaims | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  const headerBytes = fromBase64Url(headerB64);
  const payloadBytes = fromBase64Url(payloadB64);
  const providedSig = fromBase64Url(sigB64);
  if (!headerBytes || !payloadBytes || !providedSig) return null;

  try {
    const header = JSON.parse(new TextDecoder().decode(headerBytes));
    if (header?.alg !== 'HS256') return null;

    const key = await importHmacKey(secret);
    const expectedSig = new Uint8Array(
      await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${headerB64}.${payloadB64}`))
    );
    if (!timingSafeEqualBytes(expectedSig, providedSig)) return null;

    const claims = JSON.parse(new TextDecoder().decode(payloadBytes)) as TokenClaims;
    const now = Math.floor(Date.now() / 1000);
    if (
      claims.iss !== ISSUER ||
      claims.aud !== AUDIENCE ||
      claims.ver !== TOKEN_VERSION ||
      typeof claims.sub !== 'string' ||
      !claims.sub ||
      typeof claims.exp !== 'number' ||
      claims.exp <= now
    ) {
      return null;
    }
    return claims;
  } catch {
    return null;
  }
}

function getTrustedClientIp(req: Request, connInfo?: { remoteAddr?: { hostname?: string } }): string {
  // Prefer platform-injected edge header (overwritten by Cloudflare/Supabase Edge proxy),
  // then Deno socket remoteAddr. Never trust spoofable client x-forwarded-for prefixes.
  const cfIp = req.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;
  const remoteHost = connInfo?.remoteAddr?.hostname?.trim();
  if (remoteHost) return remoteHost;
  return 'unknown';
}

async function broadcastSyncPing(
  supabaseUrl: string,
  serviceRoleKey: string
): Promise<boolean> {
  try {
    const resp = await fetch(`${supabaseUrl}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
      body: JSON.stringify({
        messages: [
          {
            topic: BROADCAST_CHANNEL,
            event: 'sync_required',
            payload: { event: 'sync_required', ts: Date.now() },
          },
        ],
      }),
    });
    if (!resp.ok) {
      if (resp.status === 401 || resp.status === 403) {
        console.warn(`[invoice-api] Broadcast unauthorized (${resp.status}).`);
      } else if (resp.status === 429) {
        console.warn('[invoice-api] Broadcast rate-limited (429).');
      } else if (resp.status >= 500) {
        console.warn(`[invoice-api] Broadcast server error (${resp.status}).`);
      } else {
        console.warn(`[invoice-api] Broadcast failed (${resp.status}).`);
      }
      return false;
    }
    return true;
  } catch {
    console.warn('[invoice-api] Broadcast network error.');
    return false;
  }
}

function isIsoDate(val: unknown): boolean {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val);
}

function isNonNegNumber(val: unknown): boolean {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0;
}

const VALID_INVOICE_STATUSES = new Set(['DRAFT', 'SENT', 'PARTIAL', 'PAID', 'OVERDUE', 'CANCELLED']);
const VALID_PAYMENT_STATUSES = new Set(['UNPAID', 'PARTIAL', 'PAID']);
const VALID_CHANNELS = new Set(['CALL', 'EMAIL', 'WHATSAPP', 'MEETING']);
const VALID_FOLLOWUP_STATUSES = new Set(['PENDING', 'COMPLETED', 'CANCELLED']);

function validateInvoiceRow(row: Record<string, unknown>, allocateNumber: boolean): string | null {
  if (!row || typeof row.id !== 'string' || !row.id.trim()) return 'Invalid invoice ID.';
  if (!allocateNumber && (typeof row.invoice_number !== 'string' || !row.invoice_number.trim())) {
    return 'Invoice number is required.';
  }
  if (typeof row.client_name !== 'string' || !row.client_name.trim()) {
    return 'Client name is required.';
  }
  if (!isIsoDate(row.invoice_date) || !isIsoDate(row.due_date)) {
    return 'Valid invoice_date and due_date (YYYY-MM-DD) are required.';
  }
  if (
    !isNonNegNumber(row.subtotal) ||
    !isNonNegNumber(row.total_discount) ||
    !isNonNegNumber(row.total_tax) ||
    !isNonNegNumber(row.total_amount) ||
    !isNonNegNumber(row.paid_amount) ||
    !isNonNegNumber(row.outstanding_amount)
  ) {
    return 'Invoice numeric totals must be valid non-negative numbers.';
  }
  if (!VALID_INVOICE_STATUSES.has(String(row.status))) return 'Invalid invoice status.';
  if (!VALID_PAYMENT_STATUSES.has(String(row.payment_status))) return 'Invalid payment status.';
  return null;
}

function validatePaymentRow(row: Record<string, unknown>): string | null {
  if (!row || typeof row.id !== 'string' || !row.id.trim()) return 'Invalid payment ID.';
  if (typeof row.invoice_id !== 'string' || !row.invoice_id.trim()) return 'Invoice ID is required.';
  if (typeof row.amount !== 'number' || !Number.isFinite(row.amount) || row.amount <= 0) {
    return 'Payment amount must be greater than zero.';
  }
  if (!isIsoDate(row.payment_date)) return 'Valid payment_date (YYYY-MM-DD) is required.';
  return null;
}

function validateFollowUpRow(row: Record<string, unknown>): string | null {
  if (!row || typeof row.id !== 'string' || !row.id.trim()) return 'Invalid follow-up ID.';
  if (typeof row.invoice_id !== 'string' || !row.invoice_id.trim()) return 'Invoice ID is required.';
  if (!isIsoDate(row.follow_up_date)) return 'Valid follow_up_date (YYYY-MM-DD) is required.';
  if (!VALID_CHANNELS.has(String(row.channel))) return 'Invalid follow-up channel.';
  if (!VALID_FOLLOWUP_STATUSES.has(String(row.status))) return 'Invalid follow-up status.';
  return null;
}

const LLP_REQUIRED_SUBSERVICES = [
  { id: 'sub-llp-1', name: 'Form 11 (Annual Return of LLP)' },
  { id: 'sub-llp-2', name: 'Form 8 (Statement of Account & Solvency)' },
  { id: 'sub-llp-3', name: 'Director / Designated Partner KYC (DIR-3 KYC)' },
];

async function enforceLlpBundleOnInvoiceRow(
  supabaseAdmin: ReturnType<typeof createClient>,
  row: Record<string, unknown>
): Promise<void> {
  const rawItems = Array.isArray(row.items) ? (row.items as Record<string, unknown>[]) : [];
  const hasLlp = rawItems.some(
    (it) =>
      it.serviceId === 'srv-llp-compliance' ||
      String(it.serviceName || '').trim().toLowerCase() === 'llp compliance'
  );
  if (!hasLlp) return;

  let catalogServices: Record<string, unknown>[] = [];
  try {
    const { data, error } = await supabaseAdmin.from('services').select('*');
    if (!error && Array.isArray(data)) catalogServices = data;
  } catch {
    // services table optional
  }

  const llpCatalog = catalogServices.find(
    (s) => s.id === 'srv-llp-compliance' || String(s.name || '').trim().toLowerCase() === 'llp compliance'
  );
  const defaultTaxRate = 18;
  const subDefs =
    llpCatalog && Array.isArray(llpCatalog.sub_services) && llpCatalog.sub_services.length >= 3
      ? (llpCatalog.sub_services as { id: string; name: string }[])
      : LLP_REQUIRED_SUBSERVICES;

  const buildBundleItem = (sub: { id: string; name: string }, idx: number): Record<string, unknown> => {
    const normSub = sub.name.trim().toLowerCase();
    const prefix = normSub.split('(')[0].trim();
    const standalone = catalogServices.find((s) => {
      if (s.id === llpCatalog?.id) return false;
      const sName = String(s.name || '').trim().toLowerCase();
      return sName === normSub || (prefix.length >= 5 && sName.includes(prefix));
    });
    const rate =
      standalone && Number(standalone.rate) > 0
        ? Number(standalone.rate)
        : llpCatalog && Number(llpCatalog.rate) > 0
        ? Number(llpCatalog.rate)
        : 0;
    const taxRate =
      standalone?.gst_rate !== undefined
        ? Number(standalone.gst_rate)
        : llpCatalog?.gst_rate !== undefined
        ? Number(llpCatalog.gst_rate)
        : defaultTaxRate;
    const taxAmount = Math.round(rate * (taxRate / 100) * 100) / 100;
    return {
      id: `item-llp-${Date.now()}-${idx}`,
      serviceId: (llpCatalog?.id as string) || 'srv-llp-compliance',
      serviceName: (llpCatalog?.name as string) || 'LLP Compliance',
      subServiceId: sub.id,
      subServiceName: sub.name,
      sku: String(standalone?.sku || llpCatalog?.sku || ''),
      hsnSac: String(standalone?.hsn_sac || llpCatalog?.hsn_sac || ''),
      description: sub.name,
      quantity: 1,
      unit: String(standalone?.unit || llpCatalog?.unit || 'Service'),
      rate,
      discount: 0,
      taxRate,
      taxAmount,
      total: Math.round((rate + taxAmount) * 100) / 100,
    };
  };

  const bundle = subDefs.map((s, idx) => buildBundleItem(s, idx));
  const seenKeys = new Set<string>();
  const finalItems: Record<string, unknown>[] = [];

  for (const it of rawItems) {
    const isLlp =
      it.serviceId === 'srv-llp-compliance' ||
      String(it.serviceName || '').trim().toLowerCase() === 'llp compliance';
    if (!isLlp) {
      finalItems.push(it);
      continue;
    }
    const subKey = String(it.subServiceId || it.subServiceName || '').trim().toLowerCase();
    if (!subKey) {
      for (const b of bundle) {
        const k1 = String(b.subServiceId || '').trim().toLowerCase();
        const k2 = String(b.subServiceName || '').trim().toLowerCase();
        if (!seenKeys.has(k1) && !seenKeys.has(k2)) {
          seenKeys.add(k1);
          seenKeys.add(k2);
          finalItems.push(b);
        }
      }
    } else {
      const kName = String(it.subServiceName || '').trim().toLowerCase();
      if (!seenKeys.has(subKey) && (!kName || !seenKeys.has(kName))) {
        seenKeys.add(subKey);
        if (kName) seenKeys.add(kName);
        finalItems.push(it);
      }
    }
  }

  for (const b of bundle) {
    const k1 = String(b.subServiceId || '').trim().toLowerCase();
    const k2 = String(b.subServiceName || '').trim().toLowerCase();
    if (!seenKeys.has(k1) && !seenKeys.has(k2)) {
      seenKeys.add(k1);
      seenKeys.add(k2);
      finalItems.push(b);
    }
  }

  let subtotal = 0;
  let totalDiscount = 0;
  let totalTax = 0;
  let totalAmount = 0;
  for (const it of finalItems) {
    const qty = Math.max(0, Number(it.quantity) || 0);
    const rate = Math.max(0, Number(it.rate) || 0);
    const discount = Math.max(0, Number(it.discount) || 0);
    const taxRate = Math.max(0, Number(it.taxRate) || 0);
    const gross = qty * rate;
    const taxable = Math.max(0, gross - discount);
    const taxAmt = Math.round(taxable * (taxRate / 100) * 100) / 100;
    const lineTot = Math.round((taxable + taxAmt) * 100) / 100;
    it.taxAmount = taxAmt;
    it.total = lineTot;
    subtotal += gross;
    totalDiscount += Math.min(gross, discount);
    totalTax += taxAmt;
    totalAmount += lineTot;
  }

  row.items = finalItems;
  row.subtotal = Math.round(subtotal * 100) / 100;
  row.total_discount = Math.round(totalDiscount * 100) / 100;
  row.total_tax = Math.round(totalTax * 100) / 100;
  row.total_amount = Math.round(totalAmount * 100) / 100;
  const paid = Math.max(0, Number(row.paid_amount) || 0);
  row.outstanding_amount = Math.max(0, Math.round((Number(row.total_amount) - paid) * 100) / 100);
}

Deno.serve(async (req: Request, connInfo?: { remoteAddr?: { hostname?: string } }) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed.' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const sessionSecret = Deno.env.get('INVOICE_SESSION_SECRET') || '';

  if (!supabaseUrl || !serviceRoleKey || !sessionSecret) {
    return jsonResponse({ ok: false, error: 'Server configuration incomplete.' }, 500);
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid request.' }, 400);
  }

  const action = typeof body.action === 'string' ? body.action : '';

  // Lightweight schema health ping (returns no invoice data)
  if (action === 'health') {
    const { error } = await supabaseAdmin.from('invoices').select('id').limit(1);
    if (error) {
      return jsonResponse({
        ok: false,
        schemaPending:
          error.code === '42P01' ||
          error.code === 'PGRST205' ||
          error.message?.includes('relation') ||
          error.message?.includes('schema cache'),
        error: 'Invoice tables not ready.',
      });
    }
    return jsonResponse({ ok: true });
  }

  // Credential verification & session token issuance
  if (action === 'authenticate') {
    const rawUserId = typeof body.userId === 'string' ? body.userId.trim() : '';
    const rawPin = typeof body.pin === 'string' ? body.pin.trim() : '';
    const trustedIp = getTrustedClientIp(req, connInfo);
    const ipHash = await hmacSha256Hex(sessionSecret, trustedIp);
    const ipKey = `ip:${ipHash}`;
    const normUser = rawUserId.toLowerCase();
    const userIpKey = `user:${normUser}:${ipHash}`;

    // Check dual-keyed lockouts before verifying credentials
    const [{ data: ipLock }, { data: userLock }] = await Promise.all([
      supabaseAdmin.rpc('is_invoice_auth_locked', { p_attempt_key: ipKey }),
      normUser
        ? supabaseAdmin.rpc('is_invoice_auth_locked', { p_attempt_key: userIpKey })
        : Promise.resolve({ data: null }),
    ]);

    if (ipLock?.[0]?.is_locked || userLock?.[0]?.is_locked) {
      return jsonResponse(
        { ok: false, error: 'Too many failed attempts. Please try again later.' },
        429
      );
    }

    // Optional Supabase Auth JWT verification if caller has an active Supabase Auth session
    const authHeader = req.headers.get('authorization') || '';
    const bearerJwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    let verifiedEmailFromJwt: string | null = null;
    if (bearerJwt && bearerJwt.split('.').length === 3) {
      const { data: authUserData } = await supabaseAdmin.auth.getUser(bearerJwt);
      if (authUserData?.user?.email) {
        verifiedEmailFromJwt = authUserData.user.email.toLowerCase();
      }
    }

    let matchedUser: { id: string; role: string; active: boolean; pin: string; email: string } | null =
      null;

    if (verifiedEmailFromJwt) {
      const { data } = await supabaseAdmin
        .from('users')
        .select('id, role, active, pin, email')
        .ilike('email', verifiedEmailFromJwt)
        .maybeSingle();
      matchedUser = data;
    } else if (rawUserId && rawPin) {
      const { data } = await supabaseAdmin
        .from('users')
        .select('id, role, active, pin, email')
        .eq('id', rawUserId)
        .maybeSingle();
      if (data && timingSafeEqualString(String(data.pin || ''), rawPin)) {
        matchedUser = data;
      }
    }

    if (!matchedUser || !matchedUser.active || matchedUser.role !== 'ADMIN') {
      const [{ data: ipFail }, { data: userFail }] = await Promise.all([
        supabaseAdmin.rpc('record_invoice_auth_failure', {
          p_attempt_key: ipKey,
          p_max_attempts: 15,
          p_window_seconds: 900,
          p_lockout_seconds: 900,
        }),
        normUser
          ? supabaseAdmin.rpc('record_invoice_auth_failure', {
              p_attempt_key: userIpKey,
              p_max_attempts: 5,
              p_window_seconds: 900,
              p_lockout_seconds: 900,
            })
          : Promise.resolve({ data: null }),
      ]);

      if (ipFail?.[0]?.is_locked || userFail?.[0]?.is_locked) {
        return jsonResponse(
          { ok: false, error: 'Too many failed attempts. Please try again later.' },
          429
        );
      }

      return jsonResponse({ ok: false, error: 'Invalid credentials.' }, 401);
    }

    if (normUser) {
      await supabaseAdmin.rpc('clear_invoice_auth_attempt', { p_attempt_key: userIpKey });
    }

    const { token, exp } = await signSessionToken(matchedUser.id, sessionSecret);
    return jsonResponse({ ok: true, token, expiresAt: exp });
  }

  // All other actions require a verified x-invoice-token AND active ADMIN status
  const invoiceToken = req.headers.get('x-invoice-token')?.trim() || '';
  if (!invoiceToken) {
    return jsonResponse({ ok: false, error: 'Unauthorized.' }, 401);
  }

  const claims = await verifySessionToken(invoiceToken, sessionSecret);
  if (!claims) {
    return jsonResponse({ ok: false, error: 'Unauthorized.' }, 401);
  }

  // Re-check active status and ADMIN role in DB on every request
  const { data: actorUser, error: actorErr } = await supabaseAdmin
    .from('users')
    .select('id, role, active')
    .eq('id', claims.sub)
    .maybeSingle();

  if (actorErr || !actorUser || !actorUser.active || actorUser.role !== 'ADMIN') {
    return jsonResponse({ ok: false, error: 'Forbidden.' }, 403);
  }

  // Execute authorized invoice operations
  try {
    switch (action) {
      case 'sync_all': {
        const [invRes, payRes, fuRes, setRes, srvRes, cfRes] = await Promise.all([
          supabaseAdmin.from('invoices').select('*').order('created_at', { ascending: false }),
          supabaseAdmin.from('invoice_payments').select('*').order('created_at', { ascending: false }),
          supabaseAdmin.from('invoice_follow_ups').select('*').order('follow_up_date', { ascending: true }),
          supabaseAdmin.from('invoice_settings').select('*').eq('id', 'default').maybeSingle(),
          supabaseAdmin.from('services').select('*').order('created_at', { ascending: false }),
          supabaseAdmin.from('custom_field_configs').select('*').order('sort_order', { ascending: true }),
        ]);

        if (invRes.error) {
          return jsonResponse({ ok: false, error: 'Failed to fetch invoices.' }, 500);
        }

        return jsonResponse({
          ok: true,
          invoices: invRes.data || [],
          payments: payRes.error ? null : payRes.data || [],
          followUps: fuRes.error ? null : fuRes.data || [],
          settings: setRes.error ? null : setRes.data || null,
          services: srvRes.error ? null : srvRes.data || [],
          customFieldConfigs: cfRes.error ? null : cfRes.data || [],
          migrationCompleted: Boolean(setRes.data?.local_migration_completed),
          migrationStatus: setRes.data?.local_migration_status || 'NOT_STARTED',
        });
      }

      case 'migrate_local_data': {
        const invoices = Array.isArray(body.invoices) ? body.invoices : [];
        const payments = Array.isArray(body.payments) ? body.payments : [];
        const followUps = Array.isArray(body.followUps) ? body.followUps : [];
        const { data, error } = await supabaseAdmin.rpc('migrate_local_invoice_data', {
          p_invoices: invoices,
          p_payments: payments,
          p_follow_ups: followUps,
        });
        if (error) {
          return jsonResponse({ ok: false, error: 'Failed to migrate local invoice data.' }, 500);
        }
        const row = Array.isArray(data) ? data[0] : data;
        const migrated = Boolean(row?.migrated);
        const alreadyCompleted = Boolean(row?.already_completed);
        const migrationStatus = row?.migration_status || (migrated || alreadyCompleted ? 'COMPLETED' : 'FAILED');
        let broadcastDelivered = false;
        if (migrated) {
          broadcastDelivered = await broadcastSyncPing(supabaseUrl, serviceRoleKey);
        }
        return jsonResponse({
          ok: migrationStatus !== 'FAILED',
          migrated,
          alreadyCompleted,
          migrationStatus,
          error: row?.error_message || undefined,
          broadcastDelivered,
        });
      }

      case 'upsert_invoice': {
        const row = body.row as Record<string, unknown>;
        const allocateNumber = body.allocateNumber === true;
        const expectedUpdatedAt =
          typeof body.expectedUpdatedAt === 'string' ? body.expectedUpdatedAt : null;

        const valErr = validateInvoiceRow(row, allocateNumber);
        if (valErr) {
          return jsonResponse({ ok: false, error: valErr }, 400);
        }

        if (expectedUpdatedAt) {
          const { data: existingRow } = await supabaseAdmin
            .from('invoices')
            .select('updated_at')
            .eq('id', String(row.id))
            .maybeSingle();
          if (
            existingRow?.updated_at &&
            new Date(existingRow.updated_at).getTime() !== new Date(expectedUpdatedAt).getTime()
          ) {
            return jsonResponse(
              {
                ok: false,
                conflict: true,
                error:
                  'This invoice was modified in another session. Please refresh to review the latest data before saving.',
              },
              409
            );
          }
        }

        await enforceLlpBundleOnInvoiceRow(supabaseAdmin, row);

        if (allocateNumber) {
          const { data: allocatedNum, error: allocErr } = await supabaseAdmin.rpc(
            'allocate_next_invoice_number'
          );
          if (allocErr || !allocatedNum) {
            return jsonResponse(
              { ok: false, error: 'Failed to allocate unique invoice number.' },
              500
            );
          }
          row.invoice_number = allocatedNum;
        }
        const { error } = await supabaseAdmin.from('invoices').upsert(row, { onConflict: 'id' });
        if (error) {
          if (error.code === '23505') {
            return jsonResponse(
              { ok: false, error: 'Duplicate invoice number. Please use a unique invoice number.' },
              409
            );
          }
          return jsonResponse({ ok: false, error: 'Failed to save invoice.' }, 400);
        }
        const broadcastDelivered = await broadcastSyncPing(supabaseUrl, serviceRoleKey);
        return jsonResponse({ ok: true, invoiceNumber: row.invoice_number, broadcastDelivered });
      }

      case 'upsert_invoices': {
        const rows = Array.isArray(body.rows) ? body.rows : [];
        if (rows.length === 0) return jsonResponse({ ok: true });
        const { error } = await supabaseAdmin.from('invoices').upsert(rows, { onConflict: 'id' });
        if (error) return jsonResponse({ ok: false, error: error.message }, 400);
        const broadcastDelivered = await broadcastSyncPing(supabaseUrl, serviceRoleKey);
        return jsonResponse({ ok: true, broadcastDelivered });
      }

      case 'delete_invoice': {
        const id = typeof body.id === 'string' ? body.id : '';
        if (!id) return jsonResponse({ ok: false, error: 'Invoice ID required.' }, 400);
        const { error } = await supabaseAdmin.from('invoices').delete().eq('id', id);
        if (error) return jsonResponse({ ok: false, error: error.message }, 400);
        const broadcastDelivered = await broadcastSyncPing(supabaseUrl, serviceRoleKey);
        return jsonResponse({ ok: true, broadcastDelivered });
      }

      case 'upsert_payment': {
        const row = body.row as Record<string, unknown>;
        const payErr = validatePaymentRow(row);
        if (payErr) {
          return jsonResponse({ ok: false, error: payErr }, 400);
        }
        const { data: parentInv } = await supabaseAdmin
          .from('invoices')
          .select('id, status')
          .eq('id', String(row.invoice_id))
          .maybeSingle();
        if (!parentInv) {
          return jsonResponse({ ok: false, error: 'Referenced invoice not found.' }, 404);
        }
        if (parentInv.status === 'CANCELLED') {
          return jsonResponse(
            { ok: false, error: 'Cannot record payment for a cancelled invoice.' },
            400
          );
        }
        const { error } = await supabaseAdmin
          .from('invoice_payments')
          .upsert(row, { onConflict: 'id' });
        if (error) return jsonResponse({ ok: false, error: 'Failed to save payment.' }, 400);
        const broadcastDelivered = await broadcastSyncPing(supabaseUrl, serviceRoleKey);
        return jsonResponse({ ok: true, broadcastDelivered });
      }

      case 'upsert_payments': {
        const rows = Array.isArray(body.rows) ? body.rows : [];
        if (rows.length === 0) return jsonResponse({ ok: true });
        const { error } = await supabaseAdmin
          .from('invoice_payments')
          .upsert(rows, { onConflict: 'id' });
        if (error) return jsonResponse({ ok: false, error: error.message }, 400);
        const broadcastDelivered = await broadcastSyncPing(supabaseUrl, serviceRoleKey);
        return jsonResponse({ ok: true, broadcastDelivered });
      }

      case 'delete_payment': {
        const id = typeof body.id === 'string' ? body.id : '';
        if (!id) return jsonResponse({ ok: false, error: 'Payment ID required.' }, 400);
        const { error } = await supabaseAdmin.from('invoice_payments').delete().eq('id', id);
        if (error) return jsonResponse({ ok: false, error: error.message }, 400);
        const broadcastDelivered = await broadcastSyncPing(supabaseUrl, serviceRoleKey);
        return jsonResponse({ ok: true, broadcastDelivered });
      }

      case 'upsert_followup': {
        const row = body.row as Record<string, unknown>;
        const fuErr = validateFollowUpRow(row);
        if (fuErr) {
          return jsonResponse({ ok: false, error: fuErr }, 400);
        }
        const { error } = await supabaseAdmin
          .from('invoice_follow_ups')
          .upsert(row, { onConflict: 'id' });
        if (error) return jsonResponse({ ok: false, error: 'Failed to save follow-up.' }, 400);
        const broadcastDelivered = await broadcastSyncPing(supabaseUrl, serviceRoleKey);
        return jsonResponse({ ok: true, broadcastDelivered });
      }

      case 'upsert_followups': {
        const rows = Array.isArray(body.rows) ? body.rows : [];
        if (rows.length === 0) return jsonResponse({ ok: true });
        const { error } = await supabaseAdmin
          .from('invoice_follow_ups')
          .upsert(rows, { onConflict: 'id' });
        if (error) return jsonResponse({ ok: false, error: error.message }, 400);
        const broadcastDelivered = await broadcastSyncPing(supabaseUrl, serviceRoleKey);
        return jsonResponse({ ok: true, broadcastDelivered });
      }

      case 'delete_followup': {
        const id = typeof body.id === 'string' ? body.id : '';
        if (!id) return jsonResponse({ ok: false, error: 'Follow-up ID required.' }, 400);
        const { error } = await supabaseAdmin.from('invoice_follow_ups').delete().eq('id', id);
        if (error) return jsonResponse({ ok: false, error: error.message }, 400);
        const broadcastDelivered = await broadcastSyncPing(supabaseUrl, serviceRoleKey);
        return jsonResponse({ ok: true, broadcastDelivered });
      }

      case 'save_settings': {
        const row = body.row as Record<string, unknown>;
        if (!row) return jsonResponse({ ok: false, error: 'Invalid settings payload.' }, 400);
        const { error } = await supabaseAdmin
          .from('invoice_settings')
          .upsert({ ...row, id: 'default' }, { onConflict: 'id' });
        if (error) return jsonResponse({ ok: false, error: error.message }, 400);
        const broadcastDelivered = await broadcastSyncPing(supabaseUrl, serviceRoleKey);
        return jsonResponse({ ok: true, broadcastDelivered });
      }

      case 'upsert_service': {
        const row = body.row as Record<string, unknown>;
        if (!row || typeof row.id !== 'string' || typeof row.name !== 'string' || !row.name.trim()) {
          return jsonResponse({ ok: false, error: 'Invalid service payload.' }, 400);
        }
        const { error } = await supabaseAdmin
          .from('services')
          .upsert(row, { onConflict: 'id' });
        if (error) return jsonResponse({ ok: false, error: error.message }, 400);
        const broadcastDelivered = await broadcastSyncPing(supabaseUrl, serviceRoleKey);
        return jsonResponse({ ok: true, broadcastDelivered });
      }

      case 'delete_service': {
        const id = typeof body.id === 'string' ? body.id : '';
        if (!id) return jsonResponse({ ok: false, error: 'Service ID required.' }, 400);
        const { error } = await supabaseAdmin.from('services').delete().eq('id', id);
        if (error) return jsonResponse({ ok: false, error: error.message }, 400);
        const broadcastDelivered = await broadcastSyncPing(supabaseUrl, serviceRoleKey);
        return jsonResponse({ ok: true, broadcastDelivered });
      }

      case 'save_custom_fields': {
        const entityType = typeof body.entityType === 'string' ? body.entityType : 'INVOICE';
        const rows = Array.isArray(body.rows) ? (body.rows as Record<string, unknown>[]) : [];
        const allowedTypes = new Set(['text', 'number', 'date', 'dropdown', 'checkbox', 'textarea']);
        for (const r of rows) {
          if (typeof r.id !== 'string' || typeof r.label !== 'string' || !r.label.trim() || !allowedTypes.has(String(r.field_type))) {
            return jsonResponse({ ok: false, error: 'Invalid custom field configuration.' }, 400);
          }
        }
        const { error: delErr } = await supabaseAdmin
          .from('custom_field_configs')
          .delete()
          .eq('entity_type', entityType);
        if (delErr) return jsonResponse({ ok: false, error: delErr.message }, 400);

        if (rows.length > 0) {
          const { error: insErr } = await supabaseAdmin
            .from('custom_field_configs')
            .insert(rows);
          if (insErr) return jsonResponse({ ok: false, error: insErr.message }, 400);
        }
        const broadcastDelivered = await broadcastSyncPing(supabaseUrl, serviceRoleKey);
        return jsonResponse({ ok: true, broadcastDelivered });
      }

      default:
        return jsonResponse({ ok: false, error: 'Unsupported action.' }, 400);
    }
  } catch {
    return jsonResponse({ ok: false, error: 'Internal server error.' }, 500);
  }
});
