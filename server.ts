import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { CRYPTO_ASSETS } from './src/shared/assets.ts';
import {
  decodeTransactionPb,
  encodeTransactionPb,
  verifyTransactionCrypto,
  type TransactionDb,
} from './src/shared/protocol.ts';
import { ledgerStore } from './server/ledger.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use(express.raw({ type: 'application/octet-stream', limit: '2mb' }));

  // Health & Overview
  app.get('/api/overview', (_req: Request, res: Response) => {
    res.json({
      metrics: ledgerStore.getOverviewMetrics(),
      assetsCount: CRYPTO_ASSETS.length,
    });
  });

  app.get('/api/assets', (_req: Request, res: Response) => {
    res.json({ assets: CRYPTO_ASSETS });
  });

  // Encrypted Vault Management
  app.get('/api/vaults', (_req: Request, res: Response) => {
    res.json({ vaults: ledgerStore.listVaults() });
  });

  app.post('/api/vaults', (req: Request, res: Response) => {
    try {
      const { label, password } = req.body as { label?: string; password?: string };
      if (!label || !password) {
        return res.status(400).json({ error: 'Both label and password are required' });
      }
      const vault = ledgerStore.createVault(label, password);
      return res.status(201).json({ vault });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create vault' });
    }
  });

  app.post('/api/vaults/:id/unlock', (req: Request, res: Response) => {
    try {
      const id = String(req.params.id);
      const { password } = req.body as { password?: string };
      if (!password) {
        return res.status(400).json({ error: 'Password is required' });
      }
      const vault = ledgerStore.verifyVaultPassword(id, password);
      return res.json({ unlocked: true, vault });
    } catch (err) {
      return res.status(401).json({ error: err instanceof Error ? err.message : 'Unlock failed' });
    }
  });

  // Per-Currency Balances & Next Nonce
  app.get('/api/wallets/:address/balances', (req: Request, res: Response) => {
    try {
      const address = String(req.params.address);
      const balances = ledgerStore.getWalletBalances(address);
      const nextOutputIndex = ledgerStore.getNextSenderOutputIndex(address);
      return res.json({ address: address.toLowerCase(), nextOutputIndex, balances });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to fetch balances' });
    }
  });

  // Ledger Transactions
  app.get('/api/transactions', (req: Request, res: Response) => {
    const address = typeof req.query.address === 'string' ? req.query.address : undefined;
    const currencyId = req.query.currencyId ? Number(req.query.currencyId) : undefined;
    const type = req.query.type ? Number(req.query.type) : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const transactions = ledgerStore.listTransactions({ address, currencyId, type, search });
    res.json({ transactions });
  });

  app.post('/api/transactions/replenish', (req: Request, res: Response) => {
    try {
      const { recipientAddress, amountHuman, currencyId, sourceTransactionHash } = req.body as {
        recipientAddress?: string;
        amountHuman?: string;
        currencyId?: number;
        sourceTransactionHash?: string;
      };
      if (!recipientAddress || !amountHuman || !currencyId || !sourceTransactionHash) {
        return res.status(400).json({
          error: 'recipientAddress, amountHuman, currencyId, and sourceTransactionHash are required',
        });
      }
      const tx = ledgerStore.replenish({
        recipientAddress,
        amountHuman,
        currencyId: Number(currencyId),
        sourceTransactionHash,
      });
      return res.status(201).json({ transaction: tx });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Replenish failed' });
    }
  });

  app.post('/api/transactions/transfer', (req: Request, res: Response) => {
    try {
      const { vaultId, password, recipientAddress, amountHuman, currencyId } = req.body as {
        vaultId?: string;
        password?: string;
        recipientAddress?: string;
        amountHuman?: string;
        currencyId?: number;
      };
      if (!vaultId || !password || !recipientAddress || !amountHuman || !currencyId) {
        return res.status(400).json({
          error: 'vaultId, password, recipientAddress, amountHuman, and currencyId are required',
        });
      }
      const tx = ledgerStore.signAndTransfer({
        vaultId,
        password,
        recipientAddress,
        amountHuman,
        currencyId: Number(currencyId),
      });
      return res.status(201).json({ transaction: tx });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Transfer failed';
      const status = msg.toLowerCase().includes('password') ? 401 : 400;
      return res.status(status).json({ error: msg });
    }
  });

  // Submit raw .osnjs JSON or base64-encoded .osnpb Protobuf envelope
  app.post('/api/transactions/submit', (req: Request, res: Response) => {
    try {
      let tx: TransactionDb;
      if (typeof req.body?.pbBase64 === 'string') {
        const bytes = new Uint8Array(Buffer.from(req.body.pbBase64, 'base64'));
        tx = decodeTransactionPb(bytes);
      } else if (req.body?.transaction) {
        tx = req.body.transaction as TransactionDb;
      } else {
        tx = req.body as TransactionDb;
      }
      const saved = ledgerStore.submitTransaction(tx);
      return res.status(201).json({ transaction: saved });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Submission rejected' });
    }
  });

  // Cryptographic Inspector (stateless verification & Protobuf encoding)
  app.post('/api/transactions/inspect', (req: Request, res: Response) => {
    try {
      let tx: TransactionDb;
      if (typeof req.body?.pbBase64 === 'string') {
        const bytes = new Uint8Array(Buffer.from(req.body.pbBase64, 'base64'));
        tx = decodeTransactionPb(bytes);
      } else {
        tx = (req.body?.transaction ?? req.body) as TransactionDb;
      }
      const verification = verifyTransactionCrypto(tx);
      const pbBytes = encodeTransactionPb(tx);
      return res.json({
        transaction: tx,
        verification,
        pbBase64: Buffer.from(pbBytes).toString('base64'),
        pbHex: `0x${Buffer.from(pbBytes).toString('hex')}`,
        pbByteLength: pbBytes.length,
      });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Inspection failed' });
    }
  });

  // Merchant Payment Gateway
  app.get('/api/merchant/invoices', (_req: Request, res: Response) => {
    res.json({ invoices: ledgerStore.listInvoices() });
  });

  app.post('/api/merchant/invoices', (req: Request, res: Response) => {
    try {
      const { merchantName, merchantAddress, itemDescription, amountHuman, currencyId } = req.body as {
        merchantName?: string;
        merchantAddress?: string;
        itemDescription?: string;
        amountHuman?: string;
        currencyId?: number;
      };
      if (!merchantAddress || !amountHuman || !currencyId) {
        return res.status(400).json({ error: 'merchantAddress, amountHuman, and currencyId are required' });
      }
      const invoice = ledgerStore.createInvoice({
        merchantName: merchantName || 'Osanwe Merchant',
        merchantAddress,
        itemDescription: itemDescription || 'Order Payment',
        amountHuman,
        currencyId: Number(currencyId),
      });
      return res.status(201).json({ invoice });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create invoice' });
    }
  });

  app.post('/api/merchant/invoices/:id/pay', (req: Request, res: Response) => {
    try {
      const invoiceId = String(req.params.id);
      const { vaultId, password, transaction } = req.body as {
        vaultId?: string;
        password?: string;
        transaction?: TransactionDb;
      };

      if (transaction) {
        const result = ledgerStore.payInvoiceWithSignedTx(invoiceId, transaction);
        return res.json(result);
      }
      if (!vaultId || !password) {
        return res.status(400).json({ error: 'Provide vaultId + password or a signed transaction' });
      }
      const result = ledgerStore.payInvoiceWithVault(invoiceId, vaultId, password);
      return res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Payment failed';
      const status = msg.toLowerCase().includes('password') ? 401 : 400;
      return res.status(status).json({ error: msg });
    }
  });

  // Reset sandbox ledger to clean initial state
  app.post('/api/ledger/reset', (_req: Request, res: Response) => {
    ledgerStore.resetDemoState();
    res.json({ reset: true });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Osanwe server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Fatal server error:', err);
  process.exit(1);
});
