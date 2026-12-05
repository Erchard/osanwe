import React, { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  FileCode2,
  Lock,
  Plus,
  Send,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { CRYPTO_ASSETS, getAssetById } from '../shared/assets';
import { formatAmountHex, type TransactionDb } from '../shared/protocol';
import {
  api,
  downloadOsnjs,
  downloadOsnpb,
  generateRandomTxHash,
  shortHex,
  type AssetBalance,
  type PublicVaultInfo,
} from '../lib/api';

interface WalletViewProps {
  vaults: PublicVaultInfo[];
  activeVault: PublicVaultInfo | null;
  unlockedPasswords: Record<string, string>;
  balances: AssetBalance[];
  nextOutputIndex: number;
  loadingBalances: boolean;
  onSelectVault: (vaultId: string) => void;
  onVaultUnlocked: (vaultId: string, password: string) => void;
  onLockVault: (vaultId: string) => void;
  onOpenCreateVault: () => void;
  onTransactionCreated: (tx: TransactionDb) => void;
  onInspectTransaction: (tx: TransactionDb) => void;
}

export const WalletView: React.FC<WalletViewProps> = ({
  vaults,
  activeVault,
  unlockedPasswords,
  balances,
  nextOutputIndex,
  loadingBalances,
  onSelectVault,
  onVaultUnlocked,
  onLockVault,
  onOpenCreateVault,
  onTransactionCreated,
  onInspectTransaction,
}) => {
  const [actionTab, setActionTab] = useState<'transfer' | 'replenish'>('transfer');
  const [unlockPass, setUnlockPass] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlockBusy, setUnlockBusy] = useState(false);

  // Transfer state
  const [recipientAddress, setRecipientAddress] = useState('');
  const [transferCurrencyId, setTransferCurrencyId] = useState<number>(16842752);
  const [transferAmount, setTransferAmount] = useState('');
  const [transferPass, setTransferPass] = useState('');
  const [transferBusy, setTransferBusy] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);

  // Replenish state
  const [repCurrencyId, setRepCurrencyId] = useState<number>(16842752);
  const [repAmount, setRepAmount] = useState('');
  const [repSourceHash, setRepSourceHash] = useState('');
  const [repBusy, setRepBusy] = useState(false);
  const [repError, setRepError] = useState<string | null>(null);

  const [lastTx, setLastTx] = useState<TransactionDb | null>(null);
  const [copiedAddr, setCopiedAddr] = useState(false);

  const isUnlocked = Boolean(activeVault && unlockedPasswords[activeVault.id]);
  const sessionPass = activeVault ? unlockedPasswords[activeVault.id] : undefined;

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    if (!activeVault) return;
    setUnlockError(null);
    setUnlockBusy(true);
    try {
      await api.unlockVault(activeVault.id, unlockPass);
      onVaultUnlocked(activeVault.id, unlockPass);
      setUnlockPass('');
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : 'Incorrect password');
    } finally {
      setUnlockBusy(false);
    }
  }

  async function handleTransfer(e: React.FormEvent) {
    e.preventDefault();
    if (!activeVault) return;
    setTransferError(null);
    const passwordToUse = sessionPass || transferPass;
    if (!passwordToUse) {
      setTransferError('Enter your vault passphrase or unlock the vault first.');
      return;
    }

    setTransferBusy(true);
    try {
      const { transaction } = await api.transfer({
        vaultId: activeVault.id,
        password: passwordToUse,
        recipientAddress: recipientAddress.trim(),
        amountHuman: transferAmount.trim(),
        currencyId: transferCurrencyId,
      });
      setLastTx(transaction);
      setTransferAmount('');
      setTransferPass('');
      onTransactionCreated(transaction);
    } catch (err) {
      setTransferError(err instanceof Error ? err.message : 'Transfer failed');
    } finally {
      setTransferBusy(false);
    }
  }

  async function handleReplenish(e: React.FormEvent) {
    e.preventDefault();
    if (!activeVault) return;
    setRepError(null);
    setRepBusy(true);
    try {
      const sourceHash = repSourceHash.trim() || generateRandomTxHash();
      const { transaction } = await api.replenish({
        recipientAddress: activeVault.address,
        amountHuman: repAmount.trim(),
        currencyId: repCurrencyId,
        sourceTransactionHash: sourceHash,
      });
      setLastTx(transaction);
      setRepAmount('');
      setRepSourceHash('');
      onTransactionCreated(transaction);
    } catch (err) {
      setRepError(err instanceof Error ? err.message : 'Replenish failed');
    } finally {
      setRepBusy(false);
    }
  }

  function handleCopyAddress() {
    if (!activeVault) return;
    navigator.clipboard?.writeText(activeVault.address);
    setCopiedAddr(true);
    setTimeout(() => setCopiedAddr(false), 1600);
  }

  const otherVaults = vaults.filter((v) => v.id !== activeVault?.id);

  return (
    <div className="space-y-6">
      {/* Active Vault Banner */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="vault-select" className="text-xs font-medium text-slate-500">
                Active Vault
              </label>
              <select
                id="vault-select"
                value={activeVault?.id ?? ''}
                onChange={(e) => onSelectVault(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-900 outline-none focus:border-blue-700"
              >
                {vaults.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label} ({shortHex(v.address, 6, 4)})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={onOpenCreateVault}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                New Vault
              </button>
            </div>

            {activeVault && (
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <span className="font-mono text-sm text-slate-800 break-all">{activeVault.address}</span>
                <button
                  type="button"
                  onClick={handleCopyAddress}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
                >
                  {copiedAddr ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedAddr ? 'Copied' : 'Copy Address'}
                </button>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="font-mono text-xs tabular-nums text-slate-600">
                  Next Output Index: #{nextOutputIndex}
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                {isUnlocked ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-green-700">
                    <Unlock className="h-3.5 w-3.5" />
                    Vault Unlocked
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                    <Lock className="h-3.5 w-3.5" />
                    Vault Locked
                  </span>
                )}
              </div>
            )}
          </div>

          {activeVault && (
            <div className="shrink-0">
              {isUnlocked ? (
                <button
                  type="button"
                  onClick={() => onLockVault(activeVault.id)}
                  className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Lock className="h-4 w-4" />
                  Lock Vault
                </button>
              ) : (
                <form onSubmit={handleUnlock} className="flex flex-wrap items-center gap-2">
                  <input
                    type="password"
                    value={unlockPass}
                    onChange={(e) => setUnlockPass(e.target.value)}
                    placeholder={activeVault.isDemo ? 'Passphrase (demo: osanwe)' : 'Vault passphrase'}
                    className="w-48 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-700"
                  />
                  {activeVault.isDemo && (
                    <button
                      type="button"
                      onClick={() => setUnlockPass('osanwe')}
                      className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      Fill Demo Key
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={unlockBusy}
                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Unlock className="h-4 w-4" />
                    {unlockBusy ? 'Verifying...' : 'Unlock'}
                  </button>
                </form>
              )}
              {unlockError && <p className="mt-1.5 text-xs text-red-700">{unlockError}</p>}
            </div>
          )}
        </div>
      </section>

      {/* Main Split: Per-Currency Balances + Transfer / Replenish Workbench */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Per-Currency Balances */}
        <section className="xl:col-span-7 rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Per-Asset Wallet Balances</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Isolated accounting per bit-packed currency ID across all supported chains
              </p>
            </div>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {balances.length} {balances.length === 1 ? 'asset' : 'assets'}
            </span>
          </div>

          {loadingBalances ? (
            <div className="space-y-3 p-6">
              {[1, 2, 3].map((row) => (
                <div key={row} className="h-10 animate-pulse rounded bg-slate-100" />
              ))}
            </div>
          ) : balances.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-slate-900">No funds deposited in this vault yet</p>
              <p className="mt-1 text-sm text-slate-500">
                Use the Replenish tab on the right to record an incoming blockchain deposit with zero fees.
              </p>
              <button
                type="button"
                onClick={() => setActionTab('replenish')}
                className="mt-4 inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                <ArrowDownLeft className="h-4 w-4" />
                Replenish Wallet
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="px-6 py-3">Asset</th>
                    <th className="px-4 py-3">Network</th>
                    <th className="px-4 py-3 font-mono">Currency ID</th>
                    <th className="px-4 py-3 text-right">In / Out</th>
                    <th className="px-4 py-3 text-right">Balance</th>
                    <th className="px-6 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {balances.map((bal) => (
                    <tr key={bal.currency_id} className="transition-colors hover:bg-slate-50">
                      <td className="px-6 py-3.5">
                        <div className="font-medium text-slate-900">{bal.symbol}</div>
                        <div className="text-xs text-slate-500">{bal.description}</div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">{bal.network_name}</td>
                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-slate-600">
                        {bal.currency_id}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-slate-600">
                        +{bal.incoming_count} / -{bal.outgoing_count}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-medium tabular-nums text-slate-900">
                        {bal.formatted} {bal.symbol}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setTransferCurrencyId(bal.currency_id);
                            setActionTab('transfer');
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
                        >
                          Send
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Send / Replenish Workbench */}
        <section className="xl:col-span-5 rounded-lg border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setActionTab('transfer')}
              className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                actionTab === 'transfer'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Send Transfer (Type 2)
            </button>
            <button
              type="button"
              onClick={() => setActionTab('replenish')}
              className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                actionTab === 'replenish'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Replenish Deposit (Type 1)
            </button>
          </div>

          {actionTab === 'transfer' ? (
            <form onSubmit={handleTransfer} className="mt-5 space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="tx-recipient" className="text-sm font-medium text-slate-700">
                    Recipient Address
                  </label>
                  {otherVaults.length > 0 && (
                    <div className="flex items-center gap-2 text-xs">
                      {otherVaults.slice(0, 2).map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setRecipientAddress(v.address)}
                          className="text-blue-700 hover:underline whitespace-nowrap shrink-0"
                        >
                          Use {v.label.split(' ')[0]}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <input
                  id="tx-recipient"
                  type="text"
                  required
                  value={recipientAddress}
                  onChange={(e) => setRecipientAddress(e.target.value)}
                  placeholder="0x..."
                  className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="tx-currency" className="block text-sm font-medium text-slate-700">
                    Asset
                  </label>
                  <select
                    id="tx-currency"
                    value={transferCurrencyId}
                    onChange={(e) => setTransferCurrencyId(Number(e.target.value))}
                    className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-700"
                  >
                    {CRYPTO_ASSETS.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.symbol} · {a.network_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="tx-amount" className="block text-sm font-medium text-slate-700">
                    Amount
                  </label>
                  <input
                    id="tx-amount"
                    type="text"
                    required
                    value={transferAmount}
                    onChange={(e) => setTransferAmount(e.target.value)}
                    placeholder="0.25"
                    className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15"
                  />
                </div>
              </div>

              {!isUnlocked && (
                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="tx-pass" className="text-sm font-medium text-slate-700">
                      Vault Passphrase (for ECDSA Signing)
                    </label>
                    {activeVault?.isDemo && (
                      <button
                        type="button"
                        onClick={() => setTransferPass('osanwe')}
                        className="text-xs font-medium text-blue-700 hover:underline"
                      >
                        Fill &ldquo;osanwe&rdquo;
                      </button>
                    )}
                  </div>
                  <input
                    id="tx-pass"
                    type="password"
                    required
                    value={transferPass}
                    onChange={(e) => setTransferPass(e.target.value)}
                    placeholder="Passphrase to decrypt Secp256k1 key"
                    className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-700"
                  />
                </div>
              )}

              <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span>Network Fee</span>
                <span className="font-mono font-medium text-green-700">0.00 (Zero-Fee Off-Chain)</span>
              </div>

              {transferError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {transferError}
                </div>
              )}

              <button
                type="submit"
                disabled={transferBusy || !activeVault}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Send className="h-4 w-4" />
                {transferBusy ? 'Signing & Verifying...' : 'Sign & Send Off-Chain Transfer'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleReplenish} className="mt-5 space-y-4">
              <div>
                <label htmlFor="rep-currency" className="block text-sm font-medium text-slate-700">
                  Deposit Asset
                </label>
                <select
                  id="rep-currency"
                  value={repCurrencyId}
                  onChange={(e) => setRepCurrencyId(Number(e.target.value))}
                  className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-700"
                >
                  {CRYPTO_ASSETS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.symbol} · {a.network_name} ({a.id})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="rep-amount" className="block text-sm font-medium text-slate-700">
                  Deposit Amount
                </label>
                <input
                  id="rep-amount"
                  type="text"
                  required
                  value={repAmount}
                  onChange={(e) => setRepAmount(e.target.value)}
                  placeholder="100.0"
                  className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 outline-none focus:border-blue-700"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="rep-hash" className="text-sm font-medium text-slate-700">
                    Source Blockchain Tx Hash
                  </label>
                  <button
                    type="button"
                    onClick={() => setRepSourceHash(generateRandomTxHash())}
                    className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
                  >
                    Generate Sample Hash
                  </button>
                </div>
                <input
                  id="rep-hash"
                  type="text"
                  required
                  value={repSourceHash}
                  onChange={(e) => setRepSourceHash(e.target.value)}
                  placeholder="0x... (32 bytes)"
                  className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-blue-700"
                />
              </div>

              {repError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {repError}
                </div>
              )}

              <button
                type="submit"
                disabled={repBusy || !activeVault}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <ArrowDownLeft className="h-4 w-4" />
                {repBusy ? 'Recording Deposit...' : 'Record Type 1 Replenish'}
              </button>
            </form>
          )}

          {/* Portable Receipt Export */}
          {lastTx && (
            <div className="mt-5 border-t border-slate-200 pt-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-green-700">
                  <ShieldCheck className="h-4 w-4" />
                  Transaction Verified &amp; Recorded
                </span>
                <span className="font-mono text-xs text-slate-500">
                  {formatAmountHex(lastTx.amount, lastTx.currency_id)}{' '}
                  {getAssetById(lastTx.currency_id)?.symbol}
                </span>
              </div>
              <p className="mt-1 font-mono text-xs text-slate-600 break-all">
                {lastTx.transaction_hash}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => downloadOsnjs(lastTx)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export .osnjs
                </button>
                <button
                  type="button"
                  onClick={() => downloadOsnpb(lastTx)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export .osnpb
                </button>
                <button
                  type="button"
                  onClick={() => onInspectTransaction(lastTx)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 whitespace-nowrap shrink-0"
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                  Inspect Proof
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
