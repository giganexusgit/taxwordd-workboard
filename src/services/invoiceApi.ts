import { supabase, isSupabaseConfigured } from './supabaseClient';

const TOKEN_STORAGE_KEY = 'ledgerline_invoice_token';
const TOKEN_EXP_KEY = 'ledgerline_invoice_token_exp';

export interface InvoiceApiResponse<T = any> {
  ok: boolean;
  error?: string;
  schemaPending?: boolean;
  token?: string;
  expiresAt?: number;
  invoiceNumber?: string;
  migrationCompleted?: boolean;
  migrationStatus?: string;
  migrated?: boolean;
  alreadyCompleted?: boolean;
  conflict?: boolean;
  broadcastDelivered?: boolean;
  invoices?: any[];
  payments?: any[] | null;
  followUps?: any[] | null;
  settings?: any | null;
  services?: any[] | null;
  customFieldConfigs?: any[] | null;
  data?: T;
}

class InvoiceApiClient {
  public getToken(): string | null {
    try {
      const token = sessionStorage.getItem(TOKEN_STORAGE_KEY);
      const expStr = sessionStorage.getItem(TOKEN_EXP_KEY);
      if (!token) return null;
      if (expStr) {
        const exp = Number(expStr);
        const now = Math.floor(Date.now() / 1000);
        if (Number.isFinite(exp) && exp <= now) {
          this.clearToken();
          return null;
        }
      }
      return token;
    } catch {
      return null;
    }
  }

  public getTokenWithExpiry(): { token: string; expiresAt: number } | null {
    const token = this.getToken();
    if (!token) return null;
    const expStr = sessionStorage.getItem(TOKEN_EXP_KEY);
    return { token, expiresAt: expStr ? Number(expStr) : 0 };
  }

  public setToken(token: string, expiresAt?: number): void {
    try {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
      if (expiresAt) {
        sessionStorage.setItem(TOKEN_EXP_KEY, String(expiresAt));
      }
    } catch {
      // ignore storage quota errors
    }
  }

  public clearToken(): void {
    try {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      sessionStorage.removeItem(TOKEN_EXP_KEY);
    } catch {
      // ignore
    }
  }

  public hasValidToken(): boolean {
    return Boolean(this.getToken());
  }

  public async checkHealth(): Promise<{ ok: boolean; schemaPending?: boolean; error?: string }> {
    if (!isSupabaseConfigured) {
      return { ok: false, error: 'Supabase not configured' };
    }
    try {
      const { data, error } = await supabase.functions.invoke('invoice-api', {
        body: { action: 'health' },
      });
      if (error) {
        return { ok: false, error: error.message };
      }
      return data || { ok: false, error: 'No response from invoice-api' };
    } catch (e: any) {
      return { ok: false, error: e?.message || 'Edge Function unreachable' };
    }
  }

  public async authenticate(userId: string, pin?: string): Promise<boolean> {
    if (!isSupabaseConfigured || !userId) return false;
    try {
      let accessToken: string | null = null;
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        accessToken = sessionData?.session?.access_token || null;
      } catch {
        accessToken = null;
      }

      if (!accessToken && !pin) {
        return false;
      }

      const headers: Record<string, string> = {};
      if (accessToken) {
        headers['Authorization'] = `Bearer ${accessToken}`;
      }

      const { data, error } = await supabase.functions.invoke('invoice-api', {
        headers,
        body: { action: 'authenticate', userId, pin: pin || '' },
      });
      if (error || !data?.ok || !data?.token) {
        this.clearToken();
        return false;
      }
      this.setToken(data.token, data.expiresAt);
      return true;
    } catch {
      this.clearToken();
      return false;
    }
  }

  public async invoke<T extends InvoiceApiResponse = InvoiceApiResponse>(
    action: string,
    payload: Record<string, unknown> = {}
  ): Promise<T> {
    if (!isSupabaseConfigured) {
      return { ok: false, error: 'Supabase is not configured.' } as T;
    }
    const token = this.getToken();
    if (!token) {
      return {
        ok: false,
        error: 'Invoice session expired or missing. Please sign in again.',
      } as T;
    }

    try {
      const { data, error } = await supabase.functions.invoke('invoice-api', {
        headers: {
          'x-invoice-token': token,
        },
        body: { action, ...payload },
      });

      if (error) {
        const ctx = (error as any)?.context;
        const status = ctx?.status;
        let serverErrorMsg = '';
        if (ctx && typeof ctx.json === 'function') {
          try {
            const errBody = await ctx.json();
            if (errBody && typeof errBody.error === 'string') {
              serverErrorMsg = errBody.error;
            }
          } catch {
            // ignore body parse failure
          }
        }
        if (status === 401 || status === 403) {
          this.clearToken();
          return {
            ok: false,
            error: serverErrorMsg || 'Unauthorized or session expired. Please sign in again.',
          } as T;
        }
        return {
          ok: false,
          error: serverErrorMsg || error.message || 'Invoice server request failed.',
        } as T;
      }

      if (!data || data.ok === false) {
        return {
          ok: false,
          error: data?.error || 'Invoice operation failed.',
        } as T;
      }

      return data as T;
    } catch (e: any) {
      return {
        ok: false,
        error: e?.message || 'Network error while contacting invoice server.',
      } as T;
    }
  }
}

export const invoiceApi = new InvoiceApiClient();
