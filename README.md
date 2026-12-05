# Osanwe

Osanwe (*"interchange of thought"*) is an open-source, zero-fee off-chain cryptocurrency transfer protocol, encrypted wallet vault, portable `.osnjs` / `.osnpb` transaction engine, and merchant payment gateway.

Developed originally by Arsen Huzhva (`Erchard/osanwe`) and upgraded from the initial Rust workspace prototype (preserved in git history) into a complete, production-ready full-stack TypeScript platform.

## Architecture & Protocol

- **Cryptographic Core (`src/shared/protocol.ts`)**:
  - **Type 1 (`Replenish`)**: Deposits from external blockchains verified by `source_transaction_hash` and `keccak256(tx_to_bytes)`.
  - **Type 2 (`Transfer`)**: Zero-fee off-chain P2P transfers signed with Secp256k1 ECDSA (`r || s || v`, 65 bytes) and verified via `ecrecover`.
  - **Portable Envelopes**: Full interoperability for `.osnjs` (canonical JSON) and `.osnpb` (Protobuf3 wire format matching the original `transaction_pb.proto` schema).
- **Multi-Chain Asset Registry (`src/shared/assets.ts`)**:
  - Supports 57 assets across EVM Mainnet, EVM Testnet, Non-EVM Mainnet, and Non-EVM Testnet using bit-packed `currency_id = (net_type << 24) + (chain_code << 16) + token_id` with accurate per-asset decimals.
- **Authoritative Ledger & Vault Server (`server.ts`, `server/ledger.ts`)**:
  - **Encrypted Vaults**: Secp256k1 keypairs encrypted at rest with `scrypt` + `AES-256-GCM` (verified against `"interchange of thought"`).
  - **Per-Currency Isolation**: Strict accounting per `(address, currency_id)` preventing cross-asset balance collisions.
  - **Double-Spend & Replay Protection**: Sequential `sender_output_index` nonce enforcement and duplicate `source_transaction_hash` prevention.
  - **Merchant Payment Gateway**: Issue and settle zero-fee invoices with instant cryptographic verification.
- **Web Workspace (`src/App.tsx`, `src/components/*`)**:
  - **Wallet & Send**: Create/unlock encrypted vaults, view per-asset balances, sign Type 2 transfers, and record Type 1 deposits.
  - **Ledger Explorer**: Search and filter off-chain transactions and inspect Keccak-256 / ECDSA proofs.
  - **Merchant Checkout**: Create store invoices and settle payments instantaneously with zero gas fees.
  - **Envelope Lab**: Import, decode, tamper-test, and submit `.osnjs` and `.osnpb` files.
  - **Asset Registry**: Browse supported assets and encode bit-packed currency IDs.

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Production Build

```bash
npm run build
npm start
```

## License

This project is licensed under the MIT / X11 License. See [LICENSE](LICENSE) for details.
