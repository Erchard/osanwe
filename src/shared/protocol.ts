import {
  SigningKey,
  computeAddress,
  formatUnits,
  getBytes,
  hexlify,
  keccak256,
  parseUnits,
  recoverAddress,
} from 'ethers';
import { getAssetById } from './assets.ts';

export const TX_TYPE_REPLENISH = 1;
export const TX_TYPE_TRANSFER = 2;

export interface TransactionDb {
  transaction_hash: string;
  transaction_type: number;
  currency_id: number;
  amount: string; // 0x + 64 hex chars (32 bytes big-endian)
  timestamp: number; // Unix ms
  sender_address: string | null;
  sender_output_index: number | null;
  recipient_address: string;
  sender_signature: string | null;
  source_transaction_hash: string | null;
}

export interface VerificationResult {
  valid: boolean;
  computedHash: string;
  preimageHex: string;
  recoveredSigner?: string;
  error?: string;
}

export function isValidHexLength(hex: string | null | undefined, expectedBytes: number): boolean {
  if (!hex || typeof hex !== 'string') return false;
  const regex = new RegExp(`^0x[0-9a-fA-F]{${expectedBytes * 2}}$`);
  return regex.test(hex);
}

export function normalizeAddress(addr: string): string {
  return addr.trim().toLowerCase();
}

export function amountToBytes32Hex(amountHuman: string, decimals = 18): string {
  const units = parseUnits(amountHuman.trim(), decimals);
  if (units <= 0n) {
    throw new Error('Amount must be greater than zero');
  }
  const hex = units.toString(16);
  if (hex.length > 64) {
    throw new Error('Amount exceeds 256-bit integer limit');
  }
  return `0x${hex.padStart(64, '0')}`.toLowerCase();
}

export function bytes32HexToBigInt(amountHex: string): bigint {
  if (!isValidHexLength(amountHex, 32)) {
    throw new Error(`Invalid 32-byte amount hex: ${amountHex}`);
  }
  return BigInt(amountHex);
}

export function formatAmountHex(amountHex: string, currencyId: number): string {
  const asset = getAssetById(currencyId);
  const decimals = asset?.decimals ?? 18;
  const raw = bytes32HexToBigInt(amountHex);
  const formatted = formatUnits(raw, decimals);
  // Trim trailing .0 if whole number while keeping meaningful decimals
  return formatted.endsWith('.0') ? formatted.slice(0, -2) : formatted;
}

function u32be(val: number): Uint8Array {
  const buf = new Uint8Array(4);
  new DataView(buf.buffer).setUint32(0, val >>> 0, false);
  return buf;
}

function u64be(val: number): Uint8Array {
  const buf = new Uint8Array(8);
  new DataView(buf.buffer).setBigUint64(0, BigInt(Math.trunc(val)), false);
  return buf;
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

/**
 * Exact byte-for-byte equivalent of Rust `osanwelib::tx::tx_to_bytes`.
 */
export function txToBytes(tx: TransactionDb): Uint8Array {
  if (!isValidHexLength(tx.amount, 32)) {
    throw new Error('Invalid 32-byte amount');
  }
  if (!isValidHexLength(tx.recipient_address, 20)) {
    throw new Error('Invalid 20-byte recipient address');
  }

  if (tx.transaction_type === TX_TYPE_REPLENISH) {
    if (!isValidHexLength(tx.source_transaction_hash, 32)) {
      throw new Error('Type 1 (Replenish) requires 32-byte source_transaction_hash');
    }
    return concatBytes([
      u32be(tx.transaction_type),
      u32be(tx.currency_id),
      getBytes(tx.amount),
      u64be(tx.timestamp),
      getBytes(tx.recipient_address),
      getBytes(tx.source_transaction_hash!),
    ]);
  }

  if (tx.transaction_type === TX_TYPE_TRANSFER) {
    if (!isValidHexLength(tx.sender_address, 20)) {
      throw new Error('Type 2 (Transfer) requires 20-byte sender_address');
    }
    if (tx.sender_output_index === null || tx.sender_output_index === undefined || tx.sender_output_index < 1) {
      throw new Error('Type 2 (Transfer) requires sender_output_index >= 1');
    }
    return concatBytes([
      u32be(tx.transaction_type),
      u32be(tx.currency_id),
      getBytes(tx.amount),
      u64be(tx.timestamp),
      getBytes(tx.sender_address!),
      u32be(tx.sender_output_index),
      getBytes(tx.recipient_address),
    ]);
  }

  throw new Error(`Unsupported transaction_type: ${tx.transaction_type}`);
}

/**
 * Computes Keccak-256 hash and verifies ECDSA signature recovery for Type 2 transactions.
 */
export function verifyTransactionCrypto(tx: TransactionDb): VerificationResult {
  try {
    if (!isValidHexLength(tx.transaction_hash, 32)) {
      return {
        valid: false,
        computedHash: '',
        preimageHex: '',
        error: 'Invalid 32-byte transaction_hash',
      };
    }

    const asset = getAssetById(tx.currency_id);
    if (!asset) {
      return {
        valid: false,
        computedHash: '',
        preimageHex: '',
        error: `Unknown currency_id: ${tx.currency_id}`,
      };
    }

    const amountVal = bytes32HexToBigInt(tx.amount);
    if (amountVal <= 0n) {
      return {
        valid: false,
        computedHash: '',
        preimageHex: '',
        error: 'Transaction amount must be positive',
      };
    }

    const preimage = txToBytes(tx);
    const preimageHex = hexlify(preimage);
    const computedHash = keccak256(preimage).toLowerCase();

    if (computedHash !== tx.transaction_hash.toLowerCase()) {
      return {
        valid: false,
        computedHash,
        preimageHex,
        error: `Hash mismatch: expected ${computedHash}, got ${tx.transaction_hash.toLowerCase()}`,
      };
    }

    if (tx.transaction_type === TX_TYPE_TRANSFER) {
      if (!isValidHexLength(tx.sender_signature, 65)) {
        return {
          valid: false,
          computedHash,
          preimageHex,
          error: 'Missing or invalid 65-byte sender_signature for Type 2 transfer',
        };
      }

      const recovered = recoverAddress(computedHash, tx.sender_signature!).toLowerCase();
      if (recovered !== tx.sender_address!.toLowerCase()) {
        return {
          valid: false,
          computedHash,
          preimageHex,
          recoveredSigner: recovered,
          error: `Signature mismatch: recovered ${recovered}, expected ${tx.sender_address!.toLowerCase()}`,
        };
      }

      return {
        valid: true,
        computedHash,
        preimageHex,
        recoveredSigner: recovered,
      };
    }

    return {
      valid: true,
      computedHash,
      preimageHex,
    };
  } catch (err) {
    return {
      valid: false,
      computedHash: '',
      preimageHex: '',
      error: err instanceof Error ? err.message : 'Unknown verification error',
    };
  }
}

export function createReplenishTransaction(params: {
  recipientAddress: string;
  amountHuman: string;
  currencyId: number;
  sourceTransactionHash: string;
  timestamp?: number;
}): TransactionDb {
  const asset = getAssetById(params.currencyId);
  if (!asset) {
    throw new Error(`Unknown currency_id: ${params.currencyId}`);
  }
  if (!isValidHexLength(params.recipientAddress, 20)) {
    throw new Error('Recipient address must be a 20-byte 0x-prefixed hex address');
  }
  if (!isValidHexLength(params.sourceTransactionHash, 32)) {
    throw new Error('Source transaction hash must be a 32-byte 0x-prefixed hex hash');
  }

  const amountHex = amountToBytes32Hex(params.amountHuman, asset.decimals);
  const timestamp = params.timestamp ?? Date.now();

  const draft: TransactionDb = {
    transaction_hash: '0x' + '00'.repeat(32),
    transaction_type: TX_TYPE_REPLENISH,
    currency_id: params.currencyId,
    amount: amountHex,
    timestamp,
    sender_address: null,
    sender_output_index: null,
    recipient_address: normalizeAddress(params.recipientAddress),
    sender_signature: null,
    source_transaction_hash: normalizeAddress(params.sourceTransactionHash),
  };

  const preimage = txToBytes(draft);
  draft.transaction_hash = keccak256(preimage).toLowerCase();
  return draft;
}

export function createSignedTransferTransaction(params: {
  privateKeyHex: string;
  recipientAddress: string;
  amountHuman: string;
  currencyId: number;
  senderOutputIndex: number;
  timestamp?: number;
}): TransactionDb {
  const asset = getAssetById(params.currencyId);
  if (!asset) {
    throw new Error(`Unknown currency_id: ${params.currencyId}`);
  }
  if (!isValidHexLength(params.recipientAddress, 20)) {
    throw new Error('Recipient address must be a 20-byte 0x-prefixed hex address');
  }
  if (params.senderOutputIndex < 1) {
    throw new Error('sender_output_index must be >= 1');
  }

  const normalizedKey = params.privateKeyHex.startsWith('0x')
    ? params.privateKeyHex
    : `0x${params.privateKeyHex}`;
  const signingKey = new SigningKey(normalizedKey);
  const senderAddress = computeAddress(signingKey.compressedPublicKey).toLowerCase();
  const amountHex = amountToBytes32Hex(params.amountHuman, asset.decimals);
  const timestamp = params.timestamp ?? Date.now();

  const draft: TransactionDb = {
    transaction_hash: '0x' + '00'.repeat(32),
    transaction_type: TX_TYPE_TRANSFER,
    currency_id: params.currencyId,
    amount: amountHex,
    timestamp,
    sender_address: senderAddress,
    sender_output_index: params.senderOutputIndex,
    recipient_address: normalizeAddress(params.recipientAddress),
    sender_signature: null,
    source_transaction_hash: null,
  };

  const preimage = txToBytes(draft);
  const hash = keccak256(preimage).toLowerCase();
  const sig = signingKey.sign(hash);
  // Encode as 65 bytes (r || s || v) matching ethers / osanwelib
  const rBytes = getBytes(sig.r);
  const sBytes = getBytes(sig.s);
  const vByte = new Uint8Array([sig.v]);
  const fullSig = concatBytes([rBytes, sBytes, vByte]);

  draft.transaction_hash = hash;
  draft.sender_signature = hexlify(fullSig).toLowerCase();
  return draft;
}

// ---------------------------------------------------------------------------
// Protobuf3 Wire Codec matching osanwelib/proto/transaction_pb.proto (.osnpb)
// ---------------------------------------------------------------------------

function writeVarint(value: bigint | number): number[] {
  let v = BigInt(value);
  const bytes: number[] = [];
  while (v >= 0x80n) {
    bytes.push(Number(v & 0x7fn) | 0x80);
    v >>= 7n;
  }
  bytes.push(Number(v));
  return bytes;
}

function writeTag(fieldNumber: number, wireType: number): number[] {
  return writeVarint((fieldNumber << 3) | wireType);
}

function writeBytesField(fieldNumber: number, hex: string | null): number[] {
  if (!hex) return [];
  const data = getBytes(hex);
  if (data.length === 0) return [];
  return [
    ...writeTag(fieldNumber, 2),
    ...writeVarint(data.length),
    ...Array.from(data),
  ];
}

function writeUintField(fieldNumber: number, val: number | null): number[] {
  if (val === null || val === undefined || val === 0) return [];
  return [...writeTag(fieldNumber, 0), ...writeVarint(val)];
}

export function encodeTransactionPb(tx: TransactionDb): Uint8Array {
  const bytes: number[] = [
    ...writeBytesField(1, tx.transaction_hash),
    ...writeUintField(2, tx.transaction_type),
    ...writeUintField(3, tx.currency_id),
    ...writeBytesField(4, tx.amount),
    ...writeUintField(6, tx.timestamp),
    ...writeBytesField(7, tx.sender_address),
    ...writeUintField(8, tx.sender_output_index),
    ...writeBytesField(9, tx.recipient_address),
    ...writeBytesField(10, tx.sender_signature),
    ...writeBytesField(11, tx.source_transaction_hash),
  ];
  return new Uint8Array(bytes);
}

export function decodeTransactionPb(buf: Uint8Array): TransactionDb {
  let offset = 0;

  function readVarint(): bigint {
    let result = 0n;
    let shift = 0n;
    while (offset < buf.length) {
      const byte = buf[offset++];
      result |= BigInt(byte & 0x7f) << shift;
      if ((byte & 0x80) === 0) {
        return result;
      }
      shift += 7n;
    }
    throw new Error('Unexpected end of Protobuf varint');
  }

  let transaction_hash = '';
  let transaction_type = 0;
  let currency_id = 0;
  let amount = '';
  let timestamp = 0;
  let sender_address: string | null = null;
  let sender_output_index: number | null = null;
  let recipient_address = '';
  let sender_signature: string | null = null;
  let source_transaction_hash: string | null = null;

  while (offset < buf.length) {
    const tag = Number(readVarint());
    const fieldNumber = tag >>> 3;
    const wireType = tag & 0x07;

    if (wireType === 0) {
      const val = readVarint();
      if (fieldNumber === 2) transaction_type = Number(val);
      else if (fieldNumber === 3) currency_id = Number(val);
      else if (fieldNumber === 6) timestamp = Number(val);
      else if (fieldNumber === 8) sender_output_index = Number(val);
    } else if (wireType === 2) {
      const len = Number(readVarint());
      if (offset + len > buf.length) {
        throw new Error('Protobuf length-delimited field exceeds buffer');
      }
      const slice = buf.slice(offset, offset + len);
      offset += len;
      const hex = slice.length > 0 ? hexlify(slice).toLowerCase() : null;
      if (fieldNumber === 1 && hex) transaction_hash = hex;
      else if (fieldNumber === 4 && hex) amount = hex;
      else if (fieldNumber === 7) sender_address = hex;
      else if (fieldNumber === 9 && hex) recipient_address = hex;
      else if (fieldNumber === 10) sender_signature = hex;
      else if (fieldNumber === 11) source_transaction_hash = hex;
    } else {
      throw new Error(`Unsupported Protobuf wire type ${wireType} on field ${fieldNumber}`);
    }
  }

  return {
    transaction_hash,
    transaction_type,
    currency_id,
    amount,
    timestamp,
    sender_address,
    sender_output_index,
    recipient_address,
    sender_signature,
    source_transaction_hash,
  };
}
