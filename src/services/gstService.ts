export interface GstLookupResult {
  ok: boolean;
  gstin: string;
  legalName?: string;
  tradeName?: string;
  state?: string;
  billingAddress?: string;
  gstStatus?: string;
  pan?: string;
  entityType?: string;
  source: 'api' | 'local';
  message: string;
}

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

const GST_STATE_MAP: Record<string, string> = {
  '01': 'Jammu & Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '26': 'Dadra & Nagar Haveli and Daman & Diu',
  '27': 'Maharashtra',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman & Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
  '97': 'Other Territory',
};

const PAN_ENTITY_TYPES: Record<string, string> = {
  P: 'Proprietorship / Individual',
  C: 'Company',
  F: 'Partnership Firm / LLP',
  H: 'Hindu Undivided Family (HUF)',
  A: 'Association of Persons (AOP)',
  B: 'Body of Individuals (BOI)',
  T: 'Trust',
  G: 'Government',
  L: 'Local Authority',
  J: 'Artificial Juridical Person',
};

export function sanitizeGstinInput(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15);
}

function formatGstAddress(addr?: Record<string, any>): string {
  if (!addr || typeof addr !== 'object') return '';
  const parts = [
    addr.bno,
    addr.flno,
    addr.bnm,
    addr.st,
    addr.loc,
    addr.dst,
    addr.stcd,
    addr.pncd,
  ]
    .map((p) => (typeof p === 'string' ? p.trim() : ''))
    .filter(Boolean);
  return Array.from(new Set(parts)).join(', ');
}

/**
 * Looks up GSTIN details. Uses VITE_GST_LOOKUP_URL or VITE_GST_API_KEY when configured,
 * and always extracts State, PAN, and Entity Type locally from the 15-character GSTIN.
 */
export async function lookupGstinDetails(rawGstin: string): Promise<GstLookupResult> {
  const gstin = sanitizeGstinInput(rawGstin);
  if (!GSTIN_REGEX.test(gstin)) {
    return {
      ok: false,
      gstin,
      source: 'local',
      message: 'Enter a valid 15-character GSTIN (e.g. 27AABCU9603R1ZM).',
    };
  }

  const stateCode = gstin.slice(0, 2);
  const pan = gstin.slice(2, 12);
  const state = GST_STATE_MAP[stateCode] || '';
  const entityType = PAN_ENTITY_TYPES[pan[3]] || 'Registered Business';

  const customUrl = import.meta.env.VITE_GST_LOOKUP_URL as string | undefined;
  const apiKey = import.meta.env.VITE_GST_API_KEY as string | undefined;

  let endpoint = '';
  let fetchOptions: RequestInit | undefined;
  if (customUrl && customUrl.trim()) {
    endpoint = customUrl.includes('{gstin}')
      ? customUrl.replace('{gstin}', gstin)
      : `${customUrl.replace(/\/$/, '')}/${gstin}`;
    if (apiKey && apiKey.trim()) {
      fetchOptions = { headers: { 'x-api-key': apiKey.trim() } };
    }
  } else if (apiKey && apiKey.trim()) {
    const trimmedKey = apiKey.trim();
    if (trimmedKey.startsWith('gak_')) {
      endpoint = `https://www.gstinapi.in/v1/gstin/${gstin}`;
      fetchOptions = { headers: { 'x-api-key': trimmedKey } };
    } else {
      endpoint = `https://sheet.gstincheck.co.in/check/${trimmedKey}/${gstin}`;
    }
  }

  if (endpoint) {
    try {
      const response = await fetch(endpoint, fetchOptions);
      if (response.ok) {
        const json = await response.json();
        const data = json?.data || json;
        const legalName = (data?.legal_name || data?.lgnm || data?.legalName || '').trim();
        const tradeName = (data?.trade_name || data?.tradeNam || data?.tradeName || legalName).trim();
        const addr = data?.pradr?.addr;
        const rawAddr = typeof data?.address === 'string' ? data.address.trim() : '';
        const pincode = typeof data?.pincode === 'string' ? data.pincode.trim() : '';
        const combinedRawAddr =
          rawAddr && pincode && !rawAddr.includes(pincode) ? `${rawAddr}, ${pincode}` : rawAddr;
        const billingAddress =
          (typeof data?.billingAddress === 'string' ? data.billingAddress : '') ||
          combinedRawAddr ||
          formatGstAddress(addr);
        const apiState = (addr?.stcd || data?.state || state).trim();
        const gstStatus = (data?.status || data?.sts || '').trim();

        if (legalName || tradeName || billingAddress) {
          return {
            ok: true,
            gstin,
            legalName: legalName || tradeName,
            tradeName: tradeName || legalName,
            state: apiState || state,
            billingAddress,
            gstStatus,
            pan,
            entityType,
            source: 'api',
            message: `Fetched live GST details for ${tradeName || legalName}.`,
          };
        }
      }
    } catch {
      // Fall back to local GSTIN parsing below
    }
  }

  return {
    ok: true,
    gstin,
    state,
    pan,
    entityType,
    source: 'local',
    message: state
      ? `GSTIN verified (${entityType}, ${state}). Add VITE_GST_API_KEY in .env for automatic legal name & address lookup, or enter Party Name below.`
      : `GSTIN verified (${entityType}). Add VITE_GST_API_KEY in .env for automatic legal name & address lookup, or enter Party Name below.`,
  };
}
