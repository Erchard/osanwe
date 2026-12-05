import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { CRYPTO_ASSETS, NET_TYPE_LABELS, decodeAssetId } from '../shared/assets';

export const AssetsView: React.FC = () => {
  const [search, setSearch] = useState('');
  const [netFilter, setNetFilter] = useState<number>(0);

  // Bit-packing interactive decoder
  const [calcNetType, setCalcNetType] = useState(1);
  const [calcChainCode, setCalcChainCode] = useState(1);
  const [calcTokenId, setCalcTokenId] = useState(0);

  const computedCurrencyId =
    ((calcNetType & 0xff) << 24) + ((calcChainCode & 0xff) << 16) + (calcTokenId & 0xffff);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return CRYPTO_ASSETS.filter((asset) => {
      if (netFilter !== 0 && asset.net_type !== netFilter) return false;
      if (!q) return true;
      return (
        asset.symbol.toLowerCase().includes(q) ||
        asset.description.toLowerCase().includes(q) ||
        asset.network_name.toLowerCase().includes(q) ||
        String(asset.id).includes(q)
      );
    });
  }, [search, netFilter]);

  return (
    <div className="space-y-6">
      {/* Bit-Packed ID Calculator */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Bit-Packed Currency ID Encoder
            </h2>
            <p className="mt-1 font-mono text-xs text-slate-500">
              currency_id = (net_type &lt;&lt; 24) + (chain_code &lt;&lt; 16) + token_id
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label htmlFor="calc-net" className="block text-xs font-medium text-slate-600">
                net_type (1–4)
              </label>
              <input
                id="calc-net"
                type="number"
                min={1}
                max={255}
                value={calcNetType}
                onChange={(e) => setCalcNetType(Number(e.target.value) || 0)}
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-sm tabular-nums outline-none focus:border-blue-700"
              />
            </div>
            <div>
              <label htmlFor="calc-chain" className="block text-xs font-medium text-slate-600">
                chain_code
              </label>
              <input
                id="calc-chain"
                type="number"
                min={0}
                max={255}
                value={calcChainCode}
                onChange={(e) => setCalcChainCode(Number(e.target.value) || 0)}
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-sm tabular-nums outline-none focus:border-blue-700"
              />
            </div>
            <div>
              <label htmlFor="calc-token" className="block text-xs font-medium text-slate-600">
                token_id
              </label>
              <input
                id="calc-token"
                type="number"
                min={0}
                max={65535}
                value={calcTokenId}
                onChange={(e) => setCalcTokenId(Number(e.target.value) || 0)}
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-sm tabular-nums outline-none focus:border-blue-700"
              />
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5">
              <div className="text-[11px] font-medium text-slate-500">Encoded uint32</div>
              <div className="font-mono text-sm font-semibold tabular-nums text-blue-700">
                {computedCurrencyId >>> 0}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Catalog Table */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by symbol, network, or ID..."
                className="w-72 rounded-md border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-blue-700"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
              {[
                { id: 0, label: 'All' },
                { id: 1, label: 'EVM Mainnet' },
                { id: 2, label: 'EVM Testnet' },
                { id: 3, label: 'Non-EVM' },
                { id: 4, label: 'Non-EVM Test' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setNetFilter(tab.id)}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    netFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <span className="font-mono text-xs tabular-nums text-slate-500">
            {filtered.length} of {CRYPTO_ASSETS.length} assets
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="px-6 py-3 font-mono">Currency ID</th>
                <th className="px-4 py-3">Symbol</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Network</th>
                <th className="px-4 py-3">Class</th>
                <th className="px-4 py-3 font-mono text-right">Tuple (net/chain/token)</th>
                <th className="px-6 py-3 font-mono text-right">Decimals</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((asset) => {
                const decoded = decodeAssetId(asset.id);
                return (
                  <tr key={asset.id} className="hover:bg-slate-50">
                    <td className="px-6 py-3 font-mono text-xs tabular-nums text-slate-700">
                      {asset.id}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{asset.symbol}</td>
                    <td className="px-4 py-3 text-slate-600">{asset.description}</td>
                    <td className="px-4 py-3 text-slate-700">{asset.network_name}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {NET_TYPE_LABELS[asset.net_type]}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-600">
                      {decoded.netType} / {decoded.chainCode} / {decoded.tokenId}
                    </td>
                    <td className="px-6 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                      {asset.decimals}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
