import React, { useState } from 'react';
import { CheckCircle2, Clock, Plus, Receipt, Store } from 'lucide-react';
import { CRYPTO_ASSETS, getAssetById } from '../shared/assets';
import { type TransactionDb } from '../shared/protocol';
import { api, formatTimestamp, shortHex, type MerchantInvoice, type PublicVaultInfo } from '../lib/api';

interface MerchantViewProps {
  invoices: MerchantInvoice[];
  vaults: PublicVaultInfo[];
  activeVault: PublicVaultInfo | null;
  unlockedPasswords: Record<string, string>;
  onInvoiceUpdated: () => void;
  onInspectTransactionHash: (txHash: string) => void;
}

export const MerchantView: React.FC<MerchantViewProps> = ({
  invoices,
  vaults,
  activeVault,
  unlockedPasswords,
  onInvoiceUpdated,
  onInspectTransactionHash,
}) => {
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>(invoices[0]?.id ?? '');
  const [payVaultId, setPayVaultId] = useState<string>(activeVault?.id ?? vaults[0]?.id ?? '');
  const [payPass, setPayPass] = useState('');
  const [payBusy, setPayBusy] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [lastSettledTx, setLastSettledTx] = useState<TransactionDb | null>(null);

  // Create invoice state
  const [showCreate, setShowCreate] = useState(false);
  const [merchantName, setMerchantName] = useState('Kyiv Roast Merchant');
  const [merchantAddress, setMerchantAddress] = useState(
    vaults.find((v) => v.label.toLowerCase().includes('merchant'))?.address ??
      vaults[1]?.address ??
      ''
  );
  const [itemDesc, setItemDesc] = useState('');
  const [currencyId, setCurrencyId] = useState<number>(16842753); // ERC20 USDT
  const [amountHuman, setAmountHuman] = useState('');
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const selectedInvoice =
    invoices.find((i) => i.id === selectedInvoiceId) ?? invoices[0] ?? null;

  const effectivePayVaultId = payVaultId || activeVault?.id || vaults[0]?.id || '';
  const payVault = vaults.find((v) => v.id === effectivePayVaultId);
  const unlockedPass = payVault ? unlockedPasswords[payVault.id] : undefined;

  async function handlePayInvoice(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedInvoice) return;
    setPayError(null);
    const password = unlockedPass || payPass;
    if (!password) {
      setPayError('Enter the buyer vault passphrase to authorize ECDSA signature.');
      return;
    }

    setPayBusy(true);
    try {
      const res = await api.payInvoice(selectedInvoice.id, {
        vaultId: effectivePayVaultId,
        password,
      });
      setLastSettledTx(res.transaction);
      setPayPass('');
      onInvoiceUpdated();
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Checkout payment failed');
    } finally {
      setPayBusy(false);
    }
  }

  async function handleCreateInvoice(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreateBusy(true);
    try {
      const res = await api.createInvoice({
        merchantName,
        merchantAddress,
        itemDescription: itemDesc,
        amountHuman,
        currencyId,
      });
      setItemDesc('');
      setAmountHuman('');
      setShowCreate(false);
      setSelectedInvoiceId(res.invoice.id);
      onInvoiceUpdated();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create invoice');
    } finally {
      setCreateBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Merchant Payment Gateway</h2>
          <p className="text-sm text-slate-600">
            Accept zero-fee off-chain cryptocurrency invoices with instant cryptographic settlement.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          {showCreate ? 'Close Invoice Form' : 'New Merchant Invoice'}
        </button>
      </div>

      {showCreate && (
        <section className="rounded-lg border border-slate-200 bg-white p-6">
          <h3 className="text-base font-semibold text-slate-900">Issue New Payment Request</h3>
          <form onSubmit={handleCreateInvoice} className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="m-name" className="block text-sm font-medium text-slate-700">
                Store / Merchant Name
              </label>
              <input
                id="m-name"
                type="text"
                required
                value={merchantName}
                onChange={(e) => setMerchantName(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-700"
              />
            </div>

            <div>
              <label htmlFor="m-addr" className="block text-sm font-medium text-slate-700">
                Merchant Receiving Address
              </label>
              <input
                id="m-addr"
                type="text"
                required
                value={merchantAddress}
                onChange={(e) => setMerchantAddress(e.target.value)}
                placeholder="0x..."
                className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm outline-none focus:border-blue-700"
              />
            </div>

            <div>
              <label htmlFor="m-desc" className="block text-sm font-medium text-slate-700">
                Order / Item Description
              </label>
              <input
                id="m-desc"
                type="text"
                required
                value={itemDesc}
                onChange={(e) => setItemDesc(e.target.value)}
                placeholder="Cloud Hosting · 1 Month"
                className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-700"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="m-asset" className="block text-sm font-medium text-slate-700">
                  Currency
                </label>
                <select
                  id="m-asset"
                  value={currencyId}
                  onChange={(e) => setCurrencyId(Number(e.target.value))}
                  className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-700"
                >
                  {CRYPTO_ASSETS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.symbol} · {a.network_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="m-amt" className="block text-sm font-medium text-slate-700">
                  Amount
                </label>
                <input
                  id="m-amt"
                  type="text"
                  required
                  value={amountHuman}
                  onChange={(e) => setAmountHuman(e.target.value)}
                  placeholder="25.00"
                  className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-blue-700"
                />
              </div>
            </div>

            {createError && (
              <div className="md:col-span-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {createError}
              </div>
            )}

            <div className="md:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={createBusy}
                className="rounded-md bg-blue-700 px-5 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {createBusy ? 'Creating...' : 'Publish Invoice'}
              </button>
            </div>
          </form>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Invoices List */}
        <section className="lg:col-span-7 rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-6 py-4">
            <h3 className="text-base font-semibold text-slate-900">Store Invoices</h3>
          </div>
          <div className="divide-y divide-slate-100">
            {invoices.map((inv) => {
              const asset = getAssetById(inv.currency_id);
              const isSelected = selectedInvoice?.id === inv.id;
              return (
                <button
                  key={inv.id}
                  type="button"
                  onClick={() => {
                    setSelectedInvoiceId(inv.id);
                    setPayError(null);
                  }}
                  className={`w-full px-6 py-4 text-left transition-colors ${
                    isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-medium text-slate-700">{inv.order_ref}</span>
                        <span aria-hidden="true">·</span>
                        <span>{inv.merchant_name}</span>
                        <span aria-hidden="true">·</span>
                        {inv.status === 'Settled' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-green-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Settled
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                            <Clock className="h-3.5 w-3.5" />
                            Pending
                          </span>
                        )}
                      </div>
                      <p className="mt-1 truncate text-sm font-medium text-slate-900">
                        {inv.item_description}
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-slate-500">
                        Pay to {shortHex(inv.merchant_address, 8, 6)} · {formatTimestamp(inv.created_at)}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                        {inv.amount_human} {asset?.symbol ?? inv.currency_id}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">{asset?.network_name}</div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Checkout Terminal */}
        <section className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-6">
          {selectedInvoice ? (
            <>
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div className="flex items-center gap-2">
                  <Store className="h-4 w-4 text-slate-700" />
                  <h3 className="text-base font-semibold text-slate-900">
                    Checkout · {selectedInvoice.order_ref}
                  </h3>
                </div>
                <span className="font-mono text-xs text-slate-500">0.00 Gas Fee</span>
              </div>

              <div className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Merchant</span>
                  <span className="font-medium text-slate-900">{selectedInvoice.merchant_name}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Item</span>
                  <span className="text-right text-slate-900">{selectedInvoice.item_description}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Total Due</span>
                  <span className="font-mono text-lg font-semibold tabular-nums text-slate-900">
                    {selectedInvoice.amount_human}{' '}
                    {getAssetById(selectedInvoice.currency_id)?.symbol}
                  </span>
                </div>
                <div className="flex justify-between gap-4 text-xs">
                  <span className="text-slate-500">Destination</span>
                  <span className="font-mono text-slate-700 break-all text-right">
                    {selectedInvoice.merchant_address}
                  </span>
                </div>
              </div>

              {selectedInvoice.status === 'Settled' ? (
                <div className="mt-6 rounded-md border border-green-200 bg-green-50 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-green-800">
                    <CheckCircle2 className="h-4 w-4" />
                    Payment Settled Instantaneously
                  </div>
                  <p className="mt-1 font-mono text-xs text-green-900 break-all">
                    Tx: {selectedInvoice.transaction_hash}
                  </p>
                  {selectedInvoice.transaction_hash && (
                    <button
                      type="button"
                      onClick={() => onInspectTransactionHash(selectedInvoice.transaction_hash!)}
                      className="mt-3 text-xs font-medium text-green-800 underline hover:text-green-950"
                    >
                      Inspect Signed Proof in Envelope Lab
                    </button>
                  )}
                </div>
              ) : (
                <form onSubmit={handlePayInvoice} className="mt-6 space-y-4 border-t border-slate-200 pt-4">
                  <div>
                    <label htmlFor="buyer-vault" className="block text-sm font-medium text-slate-700">
                      Buyer Vault
                    </label>
                    <select
                      id="buyer-vault"
                      value={effectivePayVaultId}
                      onChange={(e) => setPayVaultId(e.target.value)}
                      className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-700"
                    >
                      {vaults.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label} ({shortHex(v.address, 6, 4)})
                        </option>
                      ))}
                    </select>
                  </div>

                  {!unlockedPass && (
                    <div>
                      <div className="flex items-center justify-between">
                        <label htmlFor="buyer-pass" className="text-sm font-medium text-slate-700">
                          Buyer Passphrase
                        </label>
                        {payVault?.isDemo && (
                          <button
                            type="button"
                            onClick={() => setPayPass('osanwe')}
                            className="text-xs font-medium text-blue-700 hover:underline"
                          >
                            Fill &ldquo;osanwe&rdquo;
                          </button>
                        )}
                      </div>
                      <input
                        id="buyer-pass"
                        type="password"
                        required
                        value={payPass}
                        onChange={(e) => setPayPass(e.target.value)}
                        placeholder="Passphrase to sign Type 2 payment"
                        className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-700"
                      />
                    </div>
                  )}

                  {payError && (
                    <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                      {payError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={payBusy}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Receipt className="h-4 w-4" />
                    {payBusy ? 'Settling Payment...' : 'Pay Zero-Fee Invoice'}
                  </button>
                </form>
              )}

              {lastSettledTx && selectedInvoice.transaction_hash === lastSettledTx.transaction_hash && (
                <p className="mt-3 text-xs text-slate-500">
                  Signed with Secp256k1 output index #{lastSettledTx.sender_output_index}.
                </p>
              )}
            </>
          ) : (
            <p className="text-sm text-slate-500">Select an invoice to inspect or settle.</p>
          )}
        </section>
      </div>
    </div>
  );
};
