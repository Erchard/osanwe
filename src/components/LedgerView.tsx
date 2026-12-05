import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  RotateCcw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { getAssetById } from '../shared/assets';
import {
  TX_TYPE_REPLENISH,
  TX_TYPE_TRANSFER,
  formatAmountHex,
  verifyTransactionCrypto,
  type TransactionDb,
} from '../shared/protocol';
import {
  downloadOsnjs,
  downloadOsnpb,
  formatTimestamp,
  shortHex,
  type OverviewMetrics,
} from '../lib/api';

interface LedgerViewProps {
  transactions: TransactionDb[];
  metrics: OverviewMetrics | null;
  loading: boolean;
  onInspectInLab: (tx: TransactionDb) => void;
  onResetSandbox: () => void;
}

export const LedgerView: React.FC<LedgerViewProps> = ({
  transactions,
  metrics,
  loading,
  onInspectInLab,
  onResetSandbox,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | '1' | '2'>('all');
  const [selectedTx, setSelectedTx] = useState<TransactionDb | null>(null);
  const [copiedHash, setCopiedHash] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (typeFilter === '1' && tx.transaction_type !== TX_TYPE_REPLENISH) return false;
      if (typeFilter === '2' && tx.transaction_type !== TX_TYPE_TRANSFER) return false;
      if (!q) return true;
      const asset = getAssetById(tx.currency_id);
      return (
        tx.transaction_hash.toLowerCase().includes(q) ||
        tx.recipient_address.toLowerCase().includes(q) ||
        (tx.sender_address && tx.sender_address.toLowerCase().includes(q)) ||
        (asset && asset.symbol.toLowerCase().includes(q))
      );
    });
  }, [transactions, search, typeFilter]);

  const selectedVerification = useMemo(
    () => (selectedTx ? verifyTransactionCrypto(selectedTx) : null),
    [selectedTx]
  );

  function copyText(text: string) {
    navigator.clipboard?.writeText(text);
    setCopiedHash(text);
    setTimeout(() => setCopiedHash(null), 1500);
  }

  return (
    <div className="space-y-6">
      {/* 4-Column Flat Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white px-5 py-4">
          <div className="text-xs font-medium text-slate-500">Ledger Transactions</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {metrics?.totalTransactions ?? transactions.length}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-5 py-4">
          <div className="text-xs font-medium text-slate-500">Type 2 P2P Transfers</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {metrics?.transferCount ??
              transactions.filter((t) => t.transaction_type === TX_TYPE_TRANSFER).length}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-5 py-4">
          <div className="text-xs font-medium text-slate-500">Type 1 Deposits</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {metrics?.replenishCount ??
              transactions.filter((t) => t.transaction_type === TX_TYPE_REPLENISH).length}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-5 py-4">
          <div className="text-xs font-medium text-slate-500">Active Addresses</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {metrics?.activeAddresses ?? 0}
          </div>
        </div>
      </div>

      {/* Filter Toolbar + Table */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search hash, address, or symbol..."
                className="w-72 rounded-md border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-blue-700"
              />
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {[
                { key: 'all', label: 'All' },
                { key: '2', label: 'Transfers' },
                { key: '1', label: 'Deposits' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setTypeFilter(tab.key as 'all' | '1' | '2')}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    typeFilter === tab.key
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onResetSandbox}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo Ledger
          </button>
        </div>

        {loading ? (
          <div className="space-y-2 p-6">
            {[1, 2, 3, 4].map((r) => (
              <div key={r} className="h-10 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-900">No matching transactions</p>
            <p className="mt-1 text-sm text-slate-500">
              Try clearing your search query or switching the transaction type filter.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-6 py-3">Timestamp</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">From / Source</th>
                  <th className="px-4 py-3">Recipient</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Tx Hash</th>
                  <th className="px-6 py-3 text-right">Proof</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((tx) => {
                  const asset = getAssetById(tx.currency_id);
                  const isTransfer = tx.transaction_type === TX_TYPE_TRANSFER;
                  const isSelected = selectedTx?.transaction_hash === tx.transaction_hash;

                  return (
                    <tr
                      key={tx.transaction_hash}
                      onClick={() => setSelectedTx(tx)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="px-6 py-3 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                        {formatTimestamp(tx.timestamp)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`text-xs font-medium ${
                            isTransfer ? 'text-blue-700' : 'text-slate-700'
                          }`}
                        >
                          {isTransfer ? `Type 2 · #${tx.sender_output_index ?? 1}` : 'Type 1 · Replenish'}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {isTransfer ? shortHex(tx.sender_address, 8, 5) : 'External Chain'}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {shortHex(tx.recipient_address, 8, 5)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-medium tabular-nums text-slate-900 whitespace-nowrap">
                        {formatAmountHex(tx.amount, tx.currency_id)} {asset?.symbol ?? tx.currency_id}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {shortHex(tx.transaction_hash, 10, 6)}
                      </td>
                      <td className="px-6 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTx(tx);
                          }}
                          className="text-xs font-medium text-blue-700 hover:text-blue-800"
                        >
                          Details
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Selected Transaction Cryptographic Proof Panel */}
      {selectedTx && selectedVerification && (
        <section className="rounded-lg border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold text-slate-900">
                  Cryptographic Settlement Record
                </h3>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                {selectedVerification.valid ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Keccak-256 &amp; ECDSA Verified
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Verification Error
                  </span>
                )}
              </div>
              <p className="mt-1 font-mono text-xs text-slate-600 break-all">
                {selectedTx.transaction_hash}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => downloadOsnjs(selectedTx)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                .osnjs
              </button>
              <button
                type="button"
                onClick={() => downloadOsnpb(selectedTx)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                .osnpb
              </button>
              <button
                type="button"
                onClick={() => onInspectInLab(selectedTx)}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                <FileCode2 className="h-3.5 w-3.5" />
                Open in Envelope Lab
              </button>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                aria-label="Close details"
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
            <div className="space-y-2">
              <div className="flex justify-between gap-4 border-b border-slate-100 pb-2">
                <span className="text-slate-500">Asset / Currency ID</span>
                <span className="font-mono font-medium text-slate-900">
                  {getAssetById(selectedTx.currency_id)?.symbol} ({selectedTx.currency_id})
                </span>
              </div>
              <div className="flex justify-between gap-4 border-b border-slate-100 pb-2">
                <span className="text-slate-500">Human Amount</span>
                <span className="font-mono font-medium tabular-nums text-slate-900">
                  {formatAmountHex(selectedTx.amount, selectedTx.currency_id)}{' '}
                  {getAssetById(selectedTx.currency_id)?.symbol}
                </span>
              </div>
              <div className="flex justify-between gap-4 border-b border-slate-100 pb-2">
                <span className="text-slate-500">Sender Address</span>
                <span className="font-mono text-slate-900 break-all text-right">
                  {selectedTx.sender_address ?? 'None (External Bridge Deposit)'}
                </span>
              </div>
              <div className="flex justify-between gap-4 border-b border-slate-100 pb-2">
                <span className="text-slate-500">Recipient Address</span>
                <span className="font-mono text-slate-900 break-all text-right">
                  {selectedTx.recipient_address}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between gap-4 border-b border-slate-100 pb-2">
                <span className="text-slate-500">Sender Output Index</span>
                <span className="font-mono text-slate-900">
                  {selectedTx.sender_output_index ?? 'N/A'}
                </span>
              </div>
              <div className="flex justify-between gap-4 border-b border-slate-100 pb-2">
                <span className="text-slate-500">Recovered ECDSA Signer</span>
                <span className="font-mono text-slate-900 break-all text-right">
                  {selectedVerification.recoveredSigner ?? 'N/A (Type 1)'}
                </span>
              </div>
              <div className="flex flex-col gap-1 border-b border-slate-100 pb-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">
                    {selectedTx.sender_signature ? '65-Byte Signature (r, s, v)' : 'Source Tx Hash'}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(selectedTx.sender_signature ?? selectedTx.source_transaction_hash ?? '')
                    }
                    className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                  >
                    <Copy className="h-3 w-3" />
                    {copiedHash ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <span className="font-mono text-[11px] text-slate-700 break-all">
                  {selectedTx.sender_signature ?? selectedTx.source_transaction_hash ?? '—'}
                </span>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
