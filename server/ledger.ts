import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Wallet, formatUnits } from 'ethers';
import { CRYPTO_ASSETS, getAssetById } from '../src/shared/assets.ts';
import {
  TX_TYPE_REPLENISH,
  TX_TYPE_TRANSFER,
  type TransactionDb,
  amountToBytes32Hex,
  bytes32HexToBigInt,
  createReplenishTransaction,
  createSignedTransferTransaction,
  formatAmountHex,
  isValidHexLength,
  normalizeAddress,
  verifyTransactionCrypto,
} from '../src/shared/protocol.ts';

export const TEST_PHRASE = 'interchange of thought';

export interface VaultRecord {
  id: string;
  label: string;
  address: string;
  salt: string;
  iv: string;
  authTag: string;
  encryptedPhrase: string;
  keyIv: string;
  keyAuthTag: string;
  encryptedPrivateKey: string;
  createdAt: number;
  isDemo?: boolean;
}

export interface PublicVaultInfo {
  id: string;
  label: string;
  address: string;
  createdAt: number;
  isDemo: boolean;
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

interface PersistedState {
  vaults: VaultRecord[];
  transactions: TransactionDb[];
  invoices: MerchantInvoice[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STATE_FILE = path.join(DATA_DIR, 'osanwe-ledger.json');

function deriveAesKey(password: string, saltHex: string): Buffer {
  return crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 32);
}

function aesGcmEncrypt(plaintext: string, key: Buffer): { iv: string; authTag: string; ciphertext: string } {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    iv: iv.toString('hex'),
    authTag: authTag.toString('hex'),
    ciphertext: encrypted.toString('hex'),
  };
}

function aesGcmDecrypt(ciphertextHex: string, ivHex: string, authTagHex: string, key: Buffer): string {
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(ciphertextHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

function buildEncryptedVault(label: string, password: string, existingPrivateKey?: string, isDemo = false): VaultRecord {
  const wallet = existingPrivateKey ? new Wallet(existingPrivateKey) : Wallet.createRandom();
  const salt = crypto.randomBytes(16).toString('hex');
  const key = deriveAesKey(password, salt);

  const phraseEnc = aesGcmEncrypt(TEST_PHRASE, key);
  const privEnc = aesGcmEncrypt(wallet.privateKey, key);

  return {
    id: crypto.randomUUID(),
    label: label.trim() || 'Osanwe Vault',
    address: wallet.address.toLowerCase(),
    salt,
    iv: phraseEnc.iv,
    authTag: phraseEnc.authTag,
    encryptedPhrase: phraseEnc.ciphertext,
    keyIv: privEnc.iv,
    keyAuthTag: privEnc.authTag,
    encryptedPrivateKey: privEnc.ciphertext,
    createdAt: Date.now(),
    isDemo,
  };
}

function unlockVaultPrivateKey(vault: VaultRecord, password: string): string {
  const key = deriveAesKey(password, vault.salt);
  try {
    const phrase = aesGcmDecrypt(vault.encryptedPhrase, vault.iv, vault.authTag, key);
    if (phrase !== TEST_PHRASE) {
      throw new Error('Incorrect vault password');
    }
    return aesGcmDecrypt(vault.encryptedPrivateKey, vault.keyIv, vault.keyAuthTag, key);
  } catch {
    throw new Error('Incorrect vault password');
  }
}

function createInitialSeedState(): PersistedState {
  // Deterministic demo keys so balances and signatures are 100% genuine Secp256k1
  const personalWallet = new Wallet('0x4c0883a69102937d6231471b5dbb6204fe5129617082792ae468d01a3f362318');
  const merchantWallet = new Wallet('0x6370fd033278c143179d81c5526140625662b8daa446c22ee2d73db3707e620c');
  const counterpartyWallet = new Wallet('0x90f8bf6a479f320ead074411a4b0e7944ea8c9c13192875dba0f17a32b15d23d');

  const personalVault = buildEncryptedVault('Personal Wallet (Demo)', 'osanwe', personalWallet.privateKey, true);
  const merchantVault = buildEncryptedVault('Kyiv Roast Merchant', 'osanwe', merchantWallet.privateKey, true);
  const counterpartyVault = buildEncryptedVault('Elena Counterparty', 'osanwe', counterpartyWallet.privateKey, true);

  const now = Date.now();

  const tx1 = createReplenishTransaction({
    recipientAddress: personalVault.address,
    amountHuman: '4.5',
    currencyId: 16842752, // ETH Mainnet
    sourceTransactionHash: '0x53004c1174523fb5b3ec8809c36dadf4c9300297a002d160f85c9b5eca73ca89',
    timestamp: now - 1000 * 60 * 140,
  });

  const tx2 = createReplenishTransaction({
    recipientAddress: personalVault.address,
    amountHuman: '2500',
    currencyId: 16842753, // ERC20 USDT
    sourceTransactionHash: '0x9a41f013e8a712c9a6e82b47c1130e8a4bc8123f44d0f1d3f22b7130a81c4501',
    timestamp: now - 1000 * 60 * 95,
  });

  const tx3 = createReplenishTransaction({
    recipientAddress: personalVault.address,
    amountHuman: '0.185',
    currencyId: 50331648, // BTC Mainnet
    sourceTransactionHash: '0x3f88d120ab47c9012e88b54f7120e3aa119055bc87de10042f9a3c12e88d4109',
    timestamp: now - 1000 * 60 * 65,
  });

  const tx4 = createSignedTransferTransaction({
    privateKeyHex: personalWallet.privateKey,
    recipientAddress: counterpartyVault.address,
    amountHuman: '0.35',
    currencyId: 16842752, // ETH
    senderOutputIndex: 1,
    timestamp: now - 1000 * 60 * 40,
  });

  const tx5 = createSignedTransferTransaction({
    privateKeyHex: personalWallet.privateKey,
    recipientAddress: merchantVault.address,
    amountHuman: '125',
    currencyId: 16842753, // USDT
    senderOutputIndex: 2,
    timestamp: now - 1000 * 60 * 18,
  });

  const invoices: MerchantInvoice[] = [
    {
      id: 'inv-1042',
      order_ref: 'ORD-2026-1042',
      merchant_name: 'Kyiv Roast Merchant',
      merchant_address: merchantVault.address,
      item_description: 'Hardware Security Key + Espresso Subscription',
      amount_human: '125',
      amount_hex: amountToBytes32Hex('125', 6),
      currency_id: 16842753,
      status: 'Settled',
      created_at: now - 1000 * 60 * 22,
      settled_at: now - 1000 * 60 * 18,
      transaction_hash: tx5.transaction_hash,
    },
    {
      id: 'inv-1043',
      order_ref: 'ORD-2026-1043',
      merchant_name: 'Kyiv Roast Merchant',
      merchant_address: merchantVault.address,
      item_description: 'Single-Origin Reserve Box (Zero-Fee Instant Checkout)',
      amount_human: '48.50',
      amount_hex: amountToBytes32Hex('48.50', 6),
      currency_id: 16842753,
      status: 'Pending',
      created_at: now - 1000 * 60 * 8,
      settled_at: null,
      transaction_hash: null,
    },
    {
      id: 'inv-1044',
      order_ref: 'ORD-2026-1044',
      merchant_name: 'Kyiv Roast Merchant',
      merchant_address: merchantVault.address,
      item_description: 'Annual API Relay Node Pass',
      amount_human: '0.12',
      amount_hex: amountToBytes32Hex('0.12', 18),
      currency_id: 16842752,
      status: 'Pending',
      created_at: now - 1000 * 60 * 3,
      settled_at: null,
      transaction_hash: null,
    },
  ];

  return {
    vaults: [personalVault, merchantVault, counterpartyVault],
    transactions: [tx1, tx2, tx3, tx4, tx5],
    invoices,
  };
}

class OsanweLedgerStore {
  private state: PersistedState;

  constructor() {
    this.state = this.loadState();
  }

  private loadState(): PersistedState {
    try {
      if (fs.existsSync(STATE_FILE)) {
        const raw = fs.readFileSync(STATE_FILE, 'utf8');
        const parsed = JSON.parse(raw) as PersistedState;
        if (Array.isArray(parsed.vaults) && Array.isArray(parsed.transactions) && Array.isArray(parsed.invoices)) {
          return parsed;
        }
      }
    } catch (err) {
      console.warn('[Osanwe] Failed to load ledger file, creating fresh state:', err);
    }

    const seeded = createInitialSeedState();
    this.persist(seeded);
    return seeded;
  }

  private persist(nextState: PersistedState = this.state): void {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${STATE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(nextState, null, 2), 'utf8');
    fs.renameSync(tmpFile, STATE_FILE);
  }

  listVaults(): PublicVaultInfo[] {
    return this.state.vaults.map((v) => ({
      id: v.id,
      label: v.label,
      address: v.address,
      createdAt: v.createdAt,
      isDemo: Boolean(v.isDemo),
    }));
  }

  getVaultById(vaultId: string): VaultRecord | undefined {
    return this.state.vaults.find((v) => v.id === vaultId);
  }

  createVault(label: string, password: string): PublicVaultInfo {
    if (!password || password.length < 4) {
      throw new Error('Password must be at least 4 characters');
    }
    const vault = buildEncryptedVault(label, password, undefined, false);
    this.state.vaults.unshift(vault);
    this.persist();
    return {
      id: vault.id,
      label: vault.label,
      address: vault.address,
      createdAt: vault.createdAt,
      isDemo: false,
    };
  }

  verifyVaultPassword(vaultId: string, password: string): PublicVaultInfo {
    const vault = this.getVaultById(vaultId);
    if (!vault) {
      throw new Error('Vault not found');
    }
    unlockVaultPrivateKey(vault, password);
    return {
      id: vault.id,
      label: vault.label,
      address: vault.address,
      createdAt: vault.createdAt,
      isDemo: Boolean(vault.isDemo),
    };
  }

  getNextSenderOutputIndex(senderAddress: string): number {
    const normalized = normalizeAddress(senderAddress);
    let maxIdx = 0;
    for (const tx of this.state.transactions) {
      if (tx.sender_address && tx.sender_address.toLowerCase() === normalized && tx.sender_output_index) {
        if (tx.sender_output_index > maxIdx) {
          maxIdx = tx.sender_output_index;
        }
      }
    }
    return maxIdx + 1;
  }

  getBalanceWeiForCurrency(address: string, currencyId: number): bigint {
    const normalized = normalizeAddress(address);
    let total = 0n;
    for (const tx of this.state.transactions) {
      if (tx.currency_id !== currencyId) continue;
      const amt = bytes32HexToBigInt(tx.amount);
      if (tx.recipient_address.toLowerCase() === normalized) {
        total += amt;
      }
      if (tx.sender_address && tx.sender_address.toLowerCase() === normalized) {
        total -= amt;
      }
    }
    return total;
  }

  getWalletBalances(address: string): AssetBalance[] {
    const normalized = normalizeAddress(address);
    const byCurrency = new Map<
      number,
      { raw: bigint; incomingCount: number; outgoingCount: number }
    >();

    for (const tx of this.state.transactions) {
      const isRecipient = tx.recipient_address.toLowerCase() === normalized;
      const isSender = Boolean(tx.sender_address && tx.sender_address.toLowerCase() === normalized);
      if (!isRecipient && !isSender) continue;

      const entry = byCurrency.get(tx.currency_id) ?? {
        raw: 0n,
        incomingCount: 0,
        outgoingCount: 0,
      };
      const amt = bytes32HexToBigInt(tx.amount);
      if (isRecipient) {
        entry.raw += amt;
        entry.incomingCount += 1;
      }
      if (isSender) {
        entry.raw -= amt;
        entry.outgoingCount += 1;
      }
      byCurrency.set(tx.currency_id, entry);
    }

    const result: AssetBalance[] = [];
    for (const [currencyId, stats] of byCurrency.entries()) {
      const asset = getAssetById(currencyId);
      const decimals = asset?.decimals ?? 18;
      const formattedRaw = formatUnits(stats.raw, decimals);
      const formatted = formattedRaw.endsWith('.0') ? formattedRaw.slice(0, -2) : formattedRaw;
      result.push({
        currency_id: currencyId,
        symbol: asset?.symbol ?? `ID:${currencyId}`,
        description: asset?.description ?? 'Custom Asset',
        network_name: asset?.network_name ?? 'Unknown',
        decimals,
        raw_wei: stats.raw.toString(),
        formatted,
        incoming_count: stats.incomingCount,
        outgoing_count: stats.outgoingCount,
      });
    }

    return result.sort((a, b) => a.symbol.localeCompare(b.symbol));
  }

  listTransactions(filters?: {
    address?: string;
    currencyId?: number;
    type?: number;
    search?: string;
  }): TransactionDb[] {
    let items = [...this.state.transactions].sort((a, b) => b.timestamp - a.timestamp);
    if (filters?.address) {
      const addr = normalizeAddress(filters.address);
      items = items.filter(
        (tx) =>
          tx.recipient_address.toLowerCase() === addr ||
          (tx.sender_address && tx.sender_address.toLowerCase() === addr)
      );
    }
    if (filters?.currencyId) {
      items = items.filter((tx) => tx.currency_id === filters.currencyId);
    }
    if (filters?.type) {
      items = items.filter((tx) => tx.transaction_type === filters.type);
    }
    if (filters?.search) {
      const q = filters.search.trim().toLowerCase();
      items = items.filter(
        (tx) =>
          tx.transaction_hash.toLowerCase().includes(q) ||
          tx.recipient_address.toLowerCase().includes(q) ||
          (tx.sender_address && tx.sender_address.toLowerCase().includes(q)) ||
          (tx.source_transaction_hash && tx.source_transaction_hash.toLowerCase().includes(q))
      );
    }
    return items;
  }

  submitTransaction(rawTx: TransactionDb): TransactionDb {
    const tx: TransactionDb = {
      ...rawTx,
      transaction_hash: rawTx.transaction_hash.toLowerCase(),
      amount: rawTx.amount.toLowerCase(),
      recipient_address: rawTx.recipient_address.toLowerCase(),
      sender_address: rawTx.sender_address ? rawTx.sender_address.toLowerCase() : null,
      sender_signature: rawTx.sender_signature ? rawTx.sender_signature.toLowerCase() : null,
      source_transaction_hash: rawTx.source_transaction_hash ? rawTx.source_transaction_hash.toLowerCase() : null,
    };

    if (this.state.transactions.some((t) => t.transaction_hash === tx.transaction_hash)) {
      throw new Error('Duplicate transaction_hash: already recorded in ledger');
    }

    const verification = verifyTransactionCrypto(tx);
    if (!verification.valid) {
      throw new Error(verification.error ?? 'Cryptographic verification failed');
    }

    if (tx.transaction_type === TX_TYPE_REPLENISH) {
      const duplicateSource = this.state.transactions.some(
        (t) =>
          t.transaction_type === TX_TYPE_REPLENISH &&
          t.currency_id === tx.currency_id &&
          t.source_transaction_hash === tx.source_transaction_hash
      );
      if (duplicateSource) {
        throw new Error('Source blockchain transaction hash has already been replenished for this asset');
      }
    } else if (tx.transaction_type === TX_TYPE_TRANSFER) {
      const sender = tx.sender_address!;
      const expectedNonce = this.getNextSenderOutputIndex(sender);
      if (tx.sender_output_index !== expectedNonce) {
        throw new Error(
          `Invalid sender_output_index: expected ${expectedNonce}, got ${tx.sender_output_index}`
        );
      }

      const balance = this.getBalanceWeiForCurrency(sender, tx.currency_id);
      const requested = bytes32HexToBigInt(tx.amount);
      if (balance < requested) {
        const asset = getAssetById(tx.currency_id);
        const formattedBal = formatUnits(balance, asset?.decimals ?? 18);
        throw new Error(
          `Insufficient ${asset?.symbol ?? 'asset'} balance: wallet holds ${formattedBal}, requested ${formatAmountHex(tx.amount, tx.currency_id)}`
        );
      }
    }

    this.state.transactions.push(tx);
    this.persist();
    return tx;
  }

  replenish(params: {
    recipientAddress: string;
    amountHuman: string;
    currencyId: number;
    sourceTransactionHash: string;
  }): TransactionDb {
    const tx = createReplenishTransaction(params);
    return this.submitTransaction(tx);
  }

  signAndTransfer(params: {
    vaultId: string;
    password: string;
    recipientAddress: string;
    amountHuman: string;
    currencyId: number;
  }): TransactionDb {
    const vault = this.getVaultById(params.vaultId);
    if (!vault) {
      throw new Error('Sender vault not found');
    }
    const privateKey = unlockVaultPrivateKey(vault, params.password);
    const nextNonce = this.getNextSenderOutputIndex(vault.address);
    const tx = createSignedTransferTransaction({
      privateKeyHex: privateKey,
      recipientAddress: params.recipientAddress,
      amountHuman: params.amountHuman,
      currencyId: params.currencyId,
      senderOutputIndex: nextNonce,
    });
    return this.submitTransaction(tx);
  }

  listInvoices(): MerchantInvoice[] {
    return [...this.state.invoices].sort((a, b) => b.created_at - a.created_at);
  }

  createInvoice(params: {
    merchantName: string;
    merchantAddress: string;
    itemDescription: string;
    amountHuman: string;
    currencyId: number;
  }): MerchantInvoice {
    const asset = getAssetById(params.currencyId);
    if (!asset) {
      throw new Error(`Unknown currency_id: ${params.currencyId}`);
    }
    if (!isValidHexLength(params.merchantAddress, 20)) {
      throw new Error('Merchant address must be a valid 20-byte 0x hex address');
    }
    const amountHex = amountToBytes32Hex(params.amountHuman, asset.decimals);
    const idNum = 1042 + this.state.invoices.length + 1;
    const invoice: MerchantInvoice = {
      id: `inv-${idNum}`,
      order_ref: `ORD-2026-${idNum}`,
      merchant_name: params.merchantName.trim() || 'Osanwe Merchant',
      merchant_address: normalizeAddress(params.merchantAddress),
      item_description: params.itemDescription.trim() || 'Digital Goods Payment',
      amount_human: params.amountHuman.trim(),
      amount_hex: amountHex,
      currency_id: params.currencyId,
      status: 'Pending',
      created_at: Date.now(),
      settled_at: null,
      transaction_hash: null,
    };
    this.state.invoices.unshift(invoice);
    this.persist();
    return invoice;
  }

  payInvoiceWithVault(invoiceId: string, vaultId: string, password: string): { invoice: MerchantInvoice; transaction: TransactionDb } {
    const invoice = this.state.invoices.find((i) => i.id === invoiceId);
    if (!invoice) {
      throw new Error('Invoice not found');
    }
    if (invoice.status === 'Settled') {
      throw new Error('Invoice is already settled');
    }

    const tx = this.signAndTransfer({
      vaultId,
      password,
      recipientAddress: invoice.merchant_address,
      amountHuman: invoice.amount_human,
      currencyId: invoice.currency_id,
    });

    invoice.status = 'Settled';
    invoice.settled_at = Date.now();
    invoice.transaction_hash = tx.transaction_hash;
    this.persist();
    return { invoice, transaction: tx };
  }

  payInvoiceWithSignedTx(invoiceId: string, rawTx: TransactionDb): { invoice: MerchantInvoice; transaction: TransactionDb } {
    const invoice = this.state.invoices.find((i) => i.id === invoiceId);
    if (!invoice) {
      throw new Error('Invoice not found');
    }
    if (invoice.status === 'Settled') {
      throw new Error('Invoice is already settled');
    }
    if (rawTx.recipient_address.toLowerCase() !== invoice.merchant_address.toLowerCase()) {
      throw new Error('Signed transaction recipient_address does not match merchant invoice address');
    }
    if (rawTx.currency_id !== invoice.currency_id) {
      throw new Error('Signed transaction currency_id does not match invoice currency');
    }
    if (bytes32HexToBigInt(rawTx.amount) < bytes32HexToBigInt(invoice.amount_hex)) {
      throw new Error('Signed transaction amount is less than required invoice amount');
    }

    const tx = this.submitTransaction(rawTx);
    invoice.status = 'Settled';
    invoice.settled_at = Date.now();
    invoice.transaction_hash = tx.transaction_hash;
    this.persist();
    return { invoice, transaction: tx };
  }

  getOverviewMetrics() {
    const uniqueAddresses = new Set<string>();
    const activeCurrencies = new Set<number>();
    let replenishCount = 0;
    let transferCount = 0;

    for (const tx of this.state.transactions) {
      uniqueAddresses.add(tx.recipient_address.toLowerCase());
      if (tx.sender_address) uniqueAddresses.add(tx.sender_address.toLowerCase());
      activeCurrencies.add(tx.currency_id);
      if (tx.transaction_type === TX_TYPE_REPLENISH) replenishCount += 1;
      if (tx.transaction_type === TX_TYPE_TRANSFER) transferCount += 1;
    }

    return {
      totalTransactions: this.state.transactions.length,
      replenishCount,
      transferCount,
      activeAddresses: uniqueAddresses.size,
      activeCurrencies: activeCurrencies.size,
      supportedAssetsCount: CRYPTO_ASSETS.length,
      totalVaults: this.state.vaults.length,
      settledInvoices: this.state.invoices.filter((i) => i.status === 'Settled').length,
      pendingInvoices: this.state.invoices.filter((i) => i.status === 'Pending').length,
    };
  }

  resetDemoState(): void {
    this.state = createInitialSeedState();
    this.persist();
  }
}

export const ledgerStore = new OsanweLedgerStore();
