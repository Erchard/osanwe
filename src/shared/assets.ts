export interface CryptoAsset {
  id: number;
  net_type: number;
  chain_code: number;
  token_id: number;
  symbol: string;
  description: string;
  decimals: number;
  network_name: string;
}

export const NET_TYPE_LABELS: Record<number, string> = {
  1: 'EVM Mainnet',
  2: 'EVM Testnet',
  3: 'Non-EVM Mainnet',
  4: 'Non-EVM Testnet',
};

export function decodeAssetId(id: number) {
  const netType = (id >>> 24) & 0xff;
  const chainCode = (id >>> 16) & 0xff;
  const tokenId = id & 0xffff;
  return {
    netType,
    chainCode,
    tokenId,
    netLabel: NET_TYPE_LABELS[netType] ?? 'Custom Network',
  };
}

export const CRYPTO_ASSETS: CryptoAsset[] = [
  // 1) EVM MAINNET (net_type = 1)
  { id: 16842752, net_type: 1, chain_code: 1, token_id: 0, symbol: 'ETH', description: 'Ethereum', decimals: 18, network_name: 'Ethereum Mainnet' },
  { id: 16842753, net_type: 1, chain_code: 1, token_id: 1, symbol: 'USDT', description: 'ERC20 Tether', decimals: 6, network_name: 'Ethereum Mainnet' },
  { id: 16842754, net_type: 1, chain_code: 1, token_id: 2, symbol: 'USDC', description: 'ERC20 USD Coin', decimals: 6, network_name: 'Ethereum Mainnet' },
  { id: 16842755, net_type: 1, chain_code: 1, token_id: 3, symbol: 'DAI', description: 'ERC20 Dai', decimals: 18, network_name: 'Ethereum Mainnet' },
  { id: 16842756, net_type: 1, chain_code: 1, token_id: 4, symbol: 'WBTC', description: 'Wrapped BTC (ERC20)', decimals: 8, network_name: 'Ethereum Mainnet' },
  { id: 16842757, net_type: 1, chain_code: 1, token_id: 5, symbol: 'LINK', description: 'Chainlink Token', decimals: 18, network_name: 'Ethereum Mainnet' },
  { id: 16842758, net_type: 1, chain_code: 1, token_id: 6, symbol: 'SHIB', description: 'Shiba Inu', decimals: 18, network_name: 'Ethereum Mainnet' },
  { id: 16842759, net_type: 1, chain_code: 1, token_id: 7, symbol: 'UNI', description: 'Uniswap Token', decimals: 18, network_name: 'Ethereum Mainnet' },

  // 1.2 BNB Chain (chain_code = 2)
  { id: 16908288, net_type: 1, chain_code: 2, token_id: 0, symbol: 'BNB', description: 'BNB Chain', decimals: 18, network_name: 'BNB Smart Chain' },
  { id: 16908289, net_type: 1, chain_code: 2, token_id: 1, symbol: 'USDT', description: 'BEP20 Tether', decimals: 18, network_name: 'BNB Smart Chain' },
  { id: 16908290, net_type: 1, chain_code: 2, token_id: 2, symbol: 'USDC', description: 'BEP20 USD Coin', decimals: 18, network_name: 'BNB Smart Chain' },
  { id: 16908291, net_type: 1, chain_code: 2, token_id: 3, symbol: 'BUSD', description: 'Binance USD (BEP20)', decimals: 18, network_name: 'BNB Smart Chain' },
  { id: 16908292, net_type: 1, chain_code: 2, token_id: 4, symbol: 'CAKE', description: 'PancakeSwap Token', decimals: 18, network_name: 'BNB Smart Chain' },

  // 1.3 Polygon mainnet (chain_code = 3)
  { id: 16973824, net_type: 1, chain_code: 3, token_id: 0, symbol: 'MATIC', description: 'Polygon', decimals: 18, network_name: 'Polygon PoS' },
  { id: 16973825, net_type: 1, chain_code: 3, token_id: 1, symbol: 'USDT', description: 'USDT for Polygon', decimals: 6, network_name: 'Polygon PoS' },
  { id: 16973826, net_type: 1, chain_code: 3, token_id: 2, symbol: 'USDC', description: 'USDC for Polygon', decimals: 6, network_name: 'Polygon PoS' },
  { id: 16973827, net_type: 1, chain_code: 3, token_id: 3, symbol: 'DAI', description: 'DAI for Polygon', decimals: 18, network_name: 'Polygon PoS' },

  // 1.4 Avalanche C-Chain (chain_code = 4)
  { id: 17039360, net_type: 1, chain_code: 4, token_id: 0, symbol: 'AVAX', description: 'Avalanche C-Chain', decimals: 18, network_name: 'Avalanche C-Chain' },
  { id: 17039361, net_type: 1, chain_code: 4, token_id: 1, symbol: 'USDT', description: 'USDT for Avalanche', decimals: 6, network_name: 'Avalanche C-Chain' },
  { id: 17039362, net_type: 1, chain_code: 4, token_id: 2, symbol: 'USDC', description: 'USDC for Avalanche', decimals: 6, network_name: 'Avalanche C-Chain' },

  // 1.5 Arbitrum One (chain_code = 5)
  { id: 17104896, net_type: 1, chain_code: 5, token_id: 0, symbol: 'ETH', description: 'Bridged ETH for Arbitrum', decimals: 18, network_name: 'Arbitrum One' },
  { id: 17104897, net_type: 1, chain_code: 5, token_id: 1, symbol: 'USDT', description: 'USDT for Arbitrum', decimals: 6, network_name: 'Arbitrum One' },
  { id: 17104898, net_type: 1, chain_code: 5, token_id: 2, symbol: 'USDC', description: 'USDC for Arbitrum', decimals: 6, network_name: 'Arbitrum One' },

  // 1.6 Optimism (chain_code = 6)
  { id: 17170432, net_type: 1, chain_code: 6, token_id: 0, symbol: 'ETH', description: 'Bridged ETH for Optimism', decimals: 18, network_name: 'OP Mainnet' },
  { id: 17170433, net_type: 1, chain_code: 6, token_id: 1, symbol: 'USDT', description: 'USDT for Optimism', decimals: 6, network_name: 'OP Mainnet' },
  { id: 17170434, net_type: 1, chain_code: 6, token_id: 2, symbol: 'USDC', description: 'USDC for Optimism', decimals: 6, network_name: 'OP Mainnet' },

  // 1.7 Fantom (chain_code = 7)
  { id: 17235968, net_type: 1, chain_code: 7, token_id: 0, symbol: 'FTM', description: 'Fantom mainnet token', decimals: 18, network_name: 'Fantom Opera' },
  { id: 17235969, net_type: 1, chain_code: 7, token_id: 1, symbol: 'USDT', description: 'USDT for Fantom', decimals: 6, network_name: 'Fantom Opera' },
  { id: 17235970, net_type: 1, chain_code: 7, token_id: 2, symbol: 'USDC', description: 'USDC for Fantom', decimals: 6, network_name: 'Fantom Opera' },

  // Additional EVM mainnets
  { id: 17301504, net_type: 1, chain_code: 8, token_id: 0, symbol: 'CRO', description: 'Cronos mainnet', decimals: 18, network_name: 'Cronos' },
  { id: 17367040, net_type: 1, chain_code: 9, token_id: 0, symbol: 'KCS', description: 'KuCoin Community Chain mainnet', decimals: 18, network_name: 'KCC' },
  { id: 17432576, net_type: 1, chain_code: 10, token_id: 0, symbol: 'XDAI', description: 'Gnosis Chain (ex xDai)', decimals: 18, network_name: 'Gnosis Chain' },
  { id: 17498112, net_type: 1, chain_code: 11, token_id: 0, symbol: 'ETH', description: 'Base mainnet of Coinbase', decimals: 18, network_name: 'Base' },

  // 2) EVM TESTNET (net_type = 2)
  { id: 33619968, net_type: 2, chain_code: 1, token_id: 0, symbol: 'ETH', description: 'Goerli ETH', decimals: 18, network_name: 'Goerli Testnet' },
  { id: 33619969, net_type: 2, chain_code: 1, token_id: 1, symbol: 'USDT', description: 'Goerli USDT', decimals: 6, network_name: 'Goerli Testnet' },
  { id: 33619970, net_type: 2, chain_code: 1, token_id: 2, symbol: 'USDC', description: 'Goerli USDC', decimals: 6, network_name: 'Goerli Testnet' },
  { id: 33685504, net_type: 2, chain_code: 2, token_id: 0, symbol: 'ETH', description: 'Sepolia ETH', decimals: 18, network_name: 'Sepolia Testnet' },
  { id: 33751040, net_type: 2, chain_code: 3, token_id: 0, symbol: 'BNB', description: 'BNB testnet', decimals: 18, network_name: 'BSC Testnet' },
  { id: 33816576, net_type: 2, chain_code: 4, token_id: 0, symbol: 'MATIC', description: 'Polygon Mumbai', decimals: 18, network_name: 'Polygon Mumbai' },
  { id: 33882112, net_type: 2, chain_code: 5, token_id: 0, symbol: 'AVAX', description: 'Avalanche Fuji test', decimals: 18, network_name: 'Avalanche Fuji' },
  { id: 33947648, net_type: 2, chain_code: 6, token_id: 0, symbol: 'ETH', description: 'Arbitrum testnet ETH', decimals: 18, network_name: 'Arbitrum Sepolia' },
  { id: 34013184, net_type: 2, chain_code: 7, token_id: 0, symbol: 'ETH', description: 'Optimism testnet ETH', decimals: 18, network_name: 'Optimism Sepolia' },

  // 3) NON-EVM MAINNET (net_type = 3)
  { id: 50331648, net_type: 3, chain_code: 1, token_id: 0, symbol: 'BTC', description: 'Bitcoin mainnet', decimals: 8, network_name: 'Bitcoin' },
  { id: 50397184, net_type: 3, chain_code: 2, token_id: 0, symbol: 'TRX', description: 'Tron mainnet', decimals: 6, network_name: 'Tron' },
  { id: 50462720, net_type: 3, chain_code: 3, token_id: 0, symbol: 'XRP', description: 'Ripple mainnet', decimals: 6, network_name: 'XRP Ledger' },
  { id: 50528256, net_type: 3, chain_code: 4, token_id: 0, symbol: 'SOL', description: 'Solana mainnet', decimals: 9, network_name: 'Solana' },
  { id: 50593792, net_type: 3, chain_code: 5, token_id: 0, symbol: 'DOT', description: 'Polkadot mainnet', decimals: 10, network_name: 'Polkadot' },
  { id: 50659328, net_type: 3, chain_code: 6, token_id: 0, symbol: 'DOGE', description: 'Dogecoin', decimals: 8, network_name: 'Dogecoin' },
  { id: 50724864, net_type: 3, chain_code: 7, token_id: 0, symbol: 'ADA', description: 'Cardano', decimals: 6, network_name: 'Cardano' },
  { id: 50790400, net_type: 3, chain_code: 8, token_id: 0, symbol: 'XTZ', description: 'Tezos', decimals: 6, network_name: 'Tezos' },
  { id: 50855936, net_type: 3, chain_code: 9, token_id: 0, symbol: 'XLM', description: 'Stellar', decimals: 7, network_name: 'Stellar' },
  { id: 50921472, net_type: 3, chain_code: 10, token_id: 0, symbol: 'NEO', description: 'NEO mainnet', decimals: 8, network_name: 'NEO' },
  { id: 50987008, net_type: 3, chain_code: 11, token_id: 0, symbol: 'LTC', description: 'Litecoin', decimals: 8, network_name: 'Litecoin' },
  { id: 51052544, net_type: 3, chain_code: 12, token_id: 0, symbol: 'BCH', description: 'Bitcoin Cash', decimals: 8, network_name: 'Bitcoin Cash' },

  // 4) NON-EVM TESTNET (net_type = 4)
  { id: 67108864, net_type: 4, chain_code: 1, token_id: 0, symbol: 'tBTC', description: 'Bitcoin testnet', decimals: 8, network_name: 'Bitcoin Testnet' },
  { id: 67174400, net_type: 4, chain_code: 2, token_id: 0, symbol: 'TRX', description: 'Tron Shasta testnet', decimals: 6, network_name: 'Tron Shasta' },
  { id: 67239936, net_type: 4, chain_code: 3, token_id: 0, symbol: 'SOL', description: 'Solana devnet/testnet', decimals: 9, network_name: 'Solana Devnet' },
];

export const ASSET_BY_ID = new Map<number, CryptoAsset>(
  CRYPTO_ASSETS.map((asset) => [asset.id, asset])
);

export function getAssetById(currencyId: number): CryptoAsset | undefined {
  return ASSET_BY_ID.get(currencyId);
}
