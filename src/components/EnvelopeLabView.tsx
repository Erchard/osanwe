import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileUp,
  Send,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { getAssetById } from '../shared/assets';
import { decodeTransactionPb, formatAmountHex, type TransactionDb } from '../shared/protocol';
import { api, downloadOsnjs, downloadOsnpb, type InspectResponse } from '../lib/api';

interface EnvelopeLabViewProps {
  initialTx: TransactionDb | null;
  recentTransactions: TransactionDb[];
  onImportedToLedger: (tx: TransactionDb) => void;
}

export const EnvelopeLabView: React.FC<EnvelopeLabViewProps> = ({
  initialTx,
  recentTransactions,
  onImportedToLedger,
}) => {
  const [jsonInput, setJsonInput] = useState<string>(() =>
    initialTx
      ? JSON.stringify(initialTx, null, 2)
      : recentTransactions[0]
      ? JSON.stringify(recentTransactions[0], null, 2)
      : ''
  );
  const [inspectResult, setInspectResult] = useState<InspectResponse | null>(null);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (initialTx) {
      const formatted = JSON.stringify(initialTx, null, 2);
      setJsonInput(formatted);
      runInspect(initialTx);
    }
  }, [initialTx]);

  useEffect(() => {
    if (!inspectResult && jsonInput.trim()) {
      try {
        const parsed = JSON.parse(jsonInput) as TransactionDb;
        runInspect(parsed);
      } catch {
        // Ignore initial parse error
      }
    }
  }, []);

  async function runInspect(txObj: TransactionDb) {
    setInspectError(null);
    setSubmitMessage(null);
    setSubmitError(null);
    try {
      const res = await api.inspectEnvelope({ transaction: txObj });
      setInspectResult(res);
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : 'Inspection failed');
    }
  }

  function handleInspectText() {
    try {
      const parsed = JSON.parse(jsonInput) as TransactionDb;
      runInspect(parsed);
    } catch {
      setInspectError('Invalid JSON syntax in .osnjs payload.');
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setInspectError(null);
    setSubmitMessage(null);
    setSubmitError(null);

    try {
      if (file.name.endsWith('.osnpb')) {
        const buf = new Uint8Array(await file.arrayBuffer());
        const decoded = decodeTransactionPb(buf);
        setJsonInput(JSON.stringify(decoded, null, 2));
        await runInspect(decoded);
      } else {
        const text = await file.text();
        const parsed = JSON.parse(text) as TransactionDb;
        setJsonInput(JSON.stringify(parsed, null, 2));
        await runInspect(parsed);
      }
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : 'Failed to parse uploaded envelope file');
    }
    e.target.value = '';
  }

  function handleTamperTest() {
    try {
      const parsed = JSON.parse(jsonInput) as TransactionDb;
      const modified: TransactionDb = {
        ...parsed,
        amount:
          parsed.amount.slice(0, -1) + (parsed.amount.endsWith('0') ? '1' : '0'),
      };
      setJsonInput(JSON.stringify(modified, null, 2));
      runInspect(modified);
    } catch {
      setInspectError('Load a valid JSON transaction first before tampering.');
    }
  }

  async function handleSubmitToLedger() {
    setSubmitError(null);
    setSubmitMessage(null);
    setBusy(true);
    try {
      const parsed = JSON.parse(jsonInput) as TransactionDb;
      const { transaction } = await api.submitEnvelope({ transaction: parsed });
      setSubmitMessage(`Imported & recorded in ledger (${transaction.transaction_hash})`);
      onImportedToLedger(transaction);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Ledger rejected transaction');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Portable Envelope Lab (.osnjs &amp; .osnpb)
          </h2>
          <p className="text-sm text-slate-600">
            Inspect, verify, decode Protobuf3 wire frames, and import offline Osanwe transaction files.
          </p>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0">
          <FileUp className="h-4 w-4" />
          Import .osnjs / .osnpb
          <input
            type="file"
            accept=".osnjs,.osnpb,.json"
            onChange={handleFileUpload}
            className="hidden"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Editor */}
        <section className="xl:col-span-6 rounded-lg border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="env-json" className="text-sm font-semibold text-slate-900">
              .osnjs JSON Payload
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {recentTransactions.length > 0 && (
                <select
                  aria-label="Load transaction from ledger"
                  onChange={(e) => {
                    const found = recentTransactions.find(
                      (t) => t.transaction_hash === e.target.value
                    );
                    if (found) {
                      setJsonInput(JSON.stringify(found, null, 2));
                      runInspect(found);
                    }
                  }}
                  defaultValue=""
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700 outline-none focus:border-blue-700"
                >
                  <option value="" disabled>
                    Load ledger tx...
                  </option>
                  {recentTransactions.slice(0, 8).map((tx) => (
                    <option key={tx.transaction_hash} value={tx.transaction_hash}>
                      {tx.transaction_type === 2 ? 'Transfer' : 'Deposit'} ·{' '}
                      {formatAmountHex(tx.amount, tx.currency_id)}{' '}
                      {getAssetById(tx.currency_id)?.symbol} ({tx.transaction_hash.slice(0, 10)}...)
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={handleTamperTest}
                className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100 whitespace-nowrap shrink-0"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Tamper 1 Wei
              </button>
            </div>
          </div>

          <textarea
            id="env-json"
            rows={15}
            value={jsonInput}
            onChange={(e) => setJsonInput(e.target.value)}
            spellCheck={false}
            className="w-full rounded-md border border-slate-300 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-900 outline-none focus:border-blue-700 focus:bg-white"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleInspectText}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="h-4 w-4" />
                Verify &amp; Decode
              </button>
              <button
                type="button"
                onClick={handleSubmitToLedger}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Send className="h-4 w-4" />
                {busy ? 'Submitting...' : 'Submit to Ledger'}
              </button>
            </div>

            {inspectResult && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadOsnjs(inspectResult.transaction)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  .osnjs
                </button>
                <button
                  type="button"
                  onClick={() => downloadOsnpb(inspectResult.transaction)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  .osnpb
                </button>
              </div>
            )}
          </div>

          {submitMessage && (
            <div className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-800">
              {submitMessage}
            </div>
          )}
          {submitError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {submitError}
            </div>
          )}
        </section>

        {/* Verification & Protobuf Output */}
        <section className="xl:col-span-6 rounded-lg border border-slate-200 bg-white p-6 space-y-5">
          <h3 className="text-base font-semibold text-slate-900">
            Cryptographic &amp; Protobuf3 Wire Audit
          </h3>

          {inspectError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {inspectError}
            </div>
          )}

          {inspectResult ? (
            <div className="space-y-4">
              <div
                className={`rounded-md border p-4 ${
                  inspectResult.verification.valid
                    ? 'border-green-200 bg-green-50'
                    : 'border-red-200 bg-red-50'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-semibold">
                  {inspectResult.verification.valid ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-green-700" />
                      <span className="text-green-800">
                        Cryptographic Integrity &amp; Signature Valid
                      </span>
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="h-4 w-4 text-red-700" />
                      <span className="text-red-800">Cryptographic Verification Failed</span>
                    </>
                  )}
                </div>
                {inspectResult.verification.error && (
                  <p className="mt-1.5 font-mono text-xs text-red-800">
                    {inspectResult.verification.error}
                  </p>
                )}
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <div className="font-medium text-slate-500">
                    Recomputed Keccak-256 Hash
                  </div>
                  <div className="mt-1 rounded border border-slate-200 bg-slate-50 p-2.5 font-mono text-slate-800 break-all">
                    {inspectResult.verification.computedHash || '—'}
                  </div>
                </div>

                {inspectResult.verification.recoveredSigner && (
                  <div>
                    <div className="font-medium text-slate-500">
                      ECDSA ecrecover Signer Address
                    </div>
                    <div className="mt-1 rounded border border-slate-200 bg-slate-50 p-2.5 font-mono text-slate-800 break-all">
                      {inspectResult.verification.recoveredSigner}
                    </div>
                  </div>
                )}

                <div>
                  <div className="font-medium text-slate-500">
                    tx_to_bytes() Canonical Preimage
                  </div>
                  <div className="mt-1 rounded border border-slate-200 bg-slate-50 p-2.5 font-mono text-[11px] text-slate-700 break-all">
                    {inspectResult.verification.preimageHex || '—'}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-500">
                      Protobuf3 .osnpb Wire Frame (transaction_pb.proto)
                    </span>
                    <span className="font-mono tabular-nums text-slate-600">
                      {inspectResult.pbByteLength} bytes
                    </span>
                  </div>
                  <div className="mt-1 rounded border border-slate-200 bg-slate-50 p-2.5 font-mono text-[11px] text-slate-700 break-all">
                    {inspectResult.pbHex}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              Paste a JSON transaction or import a .osnjs / .osnpb file to inspect its cryptographic proof.
            </p>
          )}
        </section>
      </div>
    </div>
  );
};
