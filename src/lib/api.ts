import type { CryptoAsset } from '../shared/assets';
import { encodeTransactionPb, type TransactionDb, type VerificationResult } from '../shared/protocol';

export interface PublicVaultInfo {
  id: string;
  label: string;
  address: string;
  createdAt: number;
  isDemo: boolean;
}

export interface AssetBalance {
  currency_id: number;
  symbol: string;
  description: string;
  network_name: string;
  decimals: number;
  raw_wei: string;
  formatted: string;
  incoming_count: number;
  outgoing_count: number;
}

export interface MerchantInvoice {
  id: string;
  order_ref: string;
  merchant_name: string;
  merchant_address: string;
  item_description: string;
  amount_human: string;
  amount_hex: string;
  currency_id: number;
  status: 'Pending' | 'Settled';
  created_at: number;
  settled_at: number | null;
  transaction_hash: string | null;
}

export interface OverviewMetrics {
  totalTransactions: number;
  replenishCount: number;
  transferCount: number;
  activeAddresses: number;
  activeCurrencies: number;
  supportedAssetsCount: number;
  totalVaults: number;
  settledInvoices: number;
  pendingInvoices: number;
}

export interface InspectResponse {
  transaction: TransactionDb;
  verification: VerificationResult;
  pbBase64: string;
  pbHex: string;
  pbByteLength: number;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getOverview: () => requestJson<{ metrics: OverviewMetrics; assetsCount: number }>('/api/overview'),
  getAssets: () => requestJson<{ assets: CryptoAsset[] }>('/api/assets'),
  getVaults: () => requestJson<{ vaults: PublicVaultInfo[] }>('/api/vaults'),
  createVault: (label: string, password: string) =>
    requestJson<{ vault: PublicVaultInfo }>('/api/vaults', {
      method: 'POST',
      body: JSON.stringify({ label, password }),
    }),
  unlockVault: (vaultId: string, password: string) =>
    requestJson<{ unlocked: boolean; vault: PublicVaultInfo }>(`/api/vaults/${vaultId}/unlock`, {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),
  getBalances: (address: string) =>
    requestJson<{ address: string; nextOutputIndex: number; balances: AssetBalance[] }>(
      `/api/wallets/${address}/balances`
    ),
  getTransactions: (params?: { address?: string; currencyId?: number; type?: number; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.address) qs.set('address', params.address);
    if (params?.currencyId) qs.set('currencyId', String(params.currencyId));
    if (params?.type) qs.set('type', String(params.type));
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<{ transactions: TransactionDb[] }>(`/api/transactions${suffix}`);
  },
  replenish: (payload: {
    recipientAddress: string;
    amountHuman: string;
    currencyId: number;
    sourceTransactionHash: string;
  }) =>
    requestJson<{ transaction: TransactionDb }>('/api/transactions/replenish', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  transfer: (payload: {
    vaultId: string;
    password: string;
    recipientAddress: string;
    amountHuman: string;
    currencyId: number;
  }) =>
    requestJson<{ transaction: TransactionDb }>('/api/transactions/transfer', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  submitEnvelope: (payload: { transaction?: TransactionDb; pbBase64?: string }) =>
    requestJson<{ transaction: TransactionDb }>('/api/transactions/submit', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  inspectEnvelope: (payload: { transaction?: TransactionDb; pbBase64?: string }) =>
    requestJson<InspectResponse>('/api/transactions/inspect', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getInvoices: () => requestJson<{ invoices: MerchantInvoice[] }>('/api/merchant/invoices'),
  createInvoice: (payload: {
    merchantName: string;
    merchantAddress: string;
    itemDescription: string;
    amountHuman: string;
    currencyId: number;
  }) =>
    requestJson<{ invoice: MerchantInvoice }>('/api/merchant/invoices', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  payInvoice: (
    invoiceId: string,
    payload: { vaultId?: string; password?: string; transaction?: TransactionDb }
  ) =>
    requestJson<{ invoice: MerchantInvoice; transaction: TransactionDb }>(
      `/api/merchant/invoices/${invoiceId}/pay`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  resetLedger: () =>
    requestJson<{ reset: boolean }>('/api/ledger/reset', {
      method: 'POST',
    }),
};

export function shortHex(hex: string | null | undefined, head = 8, tail = 6): string {
  if (!hex) return '—';
  if (hex.length <= head + tail + 3) return hex;
  return `${hex.slice(0, head)}...${hex.slice(-tail)}`;
}

export function formatTimestamp(ts: number): string {
  return new Date(ts).toLocaleString('en-US', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function downloadOsnjs(tx: TransactionDb): void {
  const json = JSON.stringify(tx, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${tx.transaction_hash.replace(/^0x/, '')}.osnjs`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function downloadOsnpb(tx: TransactionDb): void {
  const bytes = encodeTransactionPb(tx);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const blob = new Blob([buffer], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${tx.transaction_hash.replace(/^0x/, '')}.osnpb`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function generateRandomTxHash(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return '0x' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
