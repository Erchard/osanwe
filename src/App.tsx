import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Coins,
  FileCode2,
  Menu,
  Plus,
  Store,
  Wallet,
  X,
} from 'lucide-react';
import { type TransactionDb } from './shared/protocol';
import {
  api,
  shortHex,
  type AssetBalance,
  type MerchantInvoice,
  type OverviewMetrics,
  type PublicVaultInfo,
} from './lib/api';
import { WalletView } from './components/WalletView';
import { LedgerView } from './components/LedgerView';
import { MerchantView } from './components/MerchantView';
import { EnvelopeLabView } from './components/EnvelopeLabView';
import { AssetsView } from './components/AssetsView';
import { CreateVaultModal } from './components/CreateVaultModal';

type NavKey = 'wallet' | 'ledger' | 'merchant' | 'envelope' | 'assets';

const NAV_ITEMS: Array<{ key: NavKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'wallet', label: 'Wallet & Send', icon: Wallet },
  { key: 'ledger', label: 'Ledger Explorer', icon: ArrowLeftRight },
  { key: 'merchant', label: 'Merchant Checkout', icon: Store },
  { key: 'envelope', label: 'Envelope Lab', icon: FileCode2 },
  { key: 'assets', label: 'Asset Registry', icon: Coins },
];

export default function App() {
  const [activeNav, setActiveNav] = useState<NavKey>('wallet');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [createVaultOpen, setCreateVaultOpen] = useState(false);

  const [vaults, setVaults] = useState<PublicVaultInfo[]>([]);
  const [activeVaultId, setActiveVaultId] = useState<string>('');
  const [unlockedPasswords, setUnlockedPasswords] = useState<Record<string, string>>({});

  const [balances, setBalances] = useState<AssetBalance[]>([]);
  const [nextOutputIndex, setNextOutputIndex] = useState<number>(1);
  const [loadingBalances, setLoadingBalances] = useState(false);

  const [transactions, setTransactions] = useState<TransactionDb[]>([]);
  const [metrics, setMetrics] = useState<OverviewMetrics | null>(null);
  const [loadingLedger, setLoadingLedger] = useState(true);

  const [invoices, setInvoices] = useState<MerchantInvoice[]>([]);
  const [labInitialTx, setLabInitialTx] = useState<TransactionDb | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const activeVault = vaults.find((v) => v.id === activeVaultId) ?? vaults[0] ?? null;

  const loadBalances = useCallback(async (address: string) => {
    setLoadingBalances(true);
    try {
      const res = await api.getBalances(address);
      setBalances(res.balances);
      setNextOutputIndex(res.nextOutputIndex);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to load wallet balances');
    } finally {
      setLoadingBalances(false);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setGlobalError(null);
    setLoadingLedger(true);
    try {
      const [vaultsRes, txRes, overviewRes, invRes] = await Promise.all([
        api.getVaults(),
        api.getTransactions(),
        api.getOverview(),
        api.getInvoices(),
      ]);
      setVaults(vaultsRes.vaults);
      setTransactions(txRes.transactions);
      setMetrics(overviewRes.metrics);
      setInvoices(invRes.invoices);

      const chosenId = activeVaultId && vaultsRes.vaults.some((v) => v.id === activeVaultId)
        ? activeVaultId
        : vaultsRes.vaults[0]?.id ?? '';
      if (chosenId) {
        setActiveVaultId(chosenId);
        const chosen = vaultsRes.vaults.find((v) => v.id === chosenId);
        if (chosen) {
          await loadBalances(chosen.address);
        }
      }
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to load Osanwe workspace');
    } finally {
      setLoadingLedger(false);
    }
  }, [activeVaultId, loadBalances]);

  useEffect(() => {
    loadAll();
  }, []);

  async function handleSelectVault(vaultId: string) {
    setActiveVaultId(vaultId);
    const v = vaults.find((item) => item.id === vaultId);
    if (v) {
      await loadBalances(v.address);
    }
  }

  function handleVaultCreated(vault: PublicVaultInfo, password: string) {
    setVaults((prev) => [vault, ...prev]);
    setActiveVaultId(vault.id);
    setUnlockedPasswords((prev) => ({ ...prev, [vault.id]: password }));
    loadBalances(vault.address);
    api.getOverview().then((r) => setMetrics(r.metrics)).catch(() => {});
  }

  function handleVaultUnlocked(vaultId: string, password: string) {
    setUnlockedPasswords((prev) => ({ ...prev, [vaultId]: password }));
  }

  function handleLockVault(vaultId: string) {
    setUnlockedPasswords((prev) => {
      const next = { ...prev };
      delete next[vaultId];
      return next;
    });
  }

  async function refreshAfterMutation() {
    const [txRes, overviewRes, invRes] = await Promise.all([
      api.getTransactions(),
      api.getOverview(),
      api.getInvoices(),
    ]);
    setTransactions(txRes.transactions);
    setMetrics(overviewRes.metrics);
    setInvoices(invRes.invoices);
    if (activeVault) {
      await loadBalances(activeVault.address);
    }
  }

  function handleInspectTransaction(tx: TransactionDb) {
    setLabInitialTx(tx);
    setActiveNav('envelope');
  }

  function handleInspectTransactionHash(txHash: string) {
    const found = transactions.find((t) => t.transaction_hash === txHash);
    if (found) {
      setLabInitialTx(found);
      setActiveNav('envelope');
    }
  }

  async function handleResetSandbox() {
    await api.resetLedger();
    setUnlockedPasswords({});
    await loadAll();
  }

  const activeNavTitle = NAV_ITEMS.find((i) => i.key === activeNav)?.label ?? 'Wallet & Send';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Workspace Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-150 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-slate-200 px-6">
          <a
            href="#wallet"
            onClick={(e) => {
              e.preventDefault();
              setActiveNav('wallet');
              setMobileMenuOpen(false);
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Osanwe
          </a>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation"
            className="rounded p-1 text-slate-500 hover:bg-slate-100 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveNav(item.key);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-slate-100 text-slate-900'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-blue-700' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Active Vault Summary Footer */}
        {activeVault && (
          <div className="border-t border-slate-200 p-4">
            <div className="text-xs font-medium text-slate-500">Current Vault</div>
            <div className="mt-1 truncate text-sm font-medium text-slate-900">
              {activeVault.label}
            </div>
            <div className="mt-0.5 font-mono text-xs text-slate-500">
              {shortHex(activeVault.address, 10, 6)}
            </div>
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract */}
        <header className="flex h-14 items-center justify-between gap-8 border-b border-slate-200 bg-white px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-500">Osanwe</span>
              <span aria-hidden="true" className="text-slate-300">
                /
              </span>
              <span className="font-medium text-slate-900 truncate">{activeNavTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setCreateVaultOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Vault
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 lg:p-8">
          <div className="mx-auto max-w-6xl space-y-6">
            {globalError && (
              <div className="flex items-center justify-between rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                <span>{globalError}</span>
                <button
                  type="button"
                  onClick={() => setGlobalError(null)}
                  className="text-xs font-medium underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            {activeNav === 'wallet' && (
              <WalletView
                vaults={vaults}
                activeVault={activeVault}
                unlockedPasswords={unlockedPasswords}
                balances={balances}
                nextOutputIndex={nextOutputIndex}
                loadingBalances={loadingBalances}
                onSelectVault={handleSelectVault}
                onVaultUnlocked={handleVaultUnlocked}
                onLockVault={handleLockVault}
                onOpenCreateVault={() => setCreateVaultOpen(true)}
                onTransactionCreated={refreshAfterMutation}
                onInspectTransaction={handleInspectTransaction}
              />
            )}

            {activeNav === 'ledger' && (
              <LedgerView
                transactions={transactions}
                metrics={metrics}
                loading={loadingLedger}
                onInspectInLab={handleInspectTransaction}
                onResetSandbox={handleResetSandbox}
              />
            )}

            {activeNav === 'merchant' && (
              <MerchantView
                invoices={invoices}
                vaults={vaults}
                activeVault={activeVault}
                unlockedPasswords={unlockedPasswords}
                onInvoiceUpdated={refreshAfterMutation}
                onInspectTransactionHash={handleInspectTransactionHash}
              />
            )}

            {activeNav === 'envelope' && (
              <EnvelopeLabView
                initialTx={labInitialTx}
                recentTransactions={transactions}
                onImportedToLedger={refreshAfterMutation}
              />
            )}

            {activeNav === 'assets' && <AssetsView />}
          </div>
        </main>
      </div>

      <CreateVaultModal
        open={createVaultOpen}
        onClose={() => setCreateVaultOpen(false)}
        onCreated={handleVaultCreated}
      />
    </div>
  );
}
