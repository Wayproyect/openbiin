import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '..', 'functions', 'data');
const CSV_HEADER = 'BIN6,Ranges,Issuer,Country,Brand,Type';
const VALID_TYPES = new Set(['credit', 'debit', 'prepaid']);

function initFirebase() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT environment variable is required.');
  }
  const serviceAccount = JSON.parse(raw);
  initializeApp({
    credential: cert(serviceAccount),
  });
  return getFirestore();
}

function normalizeIssuer(str) {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 .-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function validateAndNormalize(data) {
  const bin6 = String(data.bin6 ?? '').trim();
  if (!/^\d{6}$/.test(bin6)) {
    return { valid: false, reason: 'Invalid BIN6' };
  }

  const ranges = String(data.ranges ?? '')
    .trim()
    .replace(/,/g, '')
    .split('|')
    .map((r) => r.trim())
    .filter(Boolean)
    .join('|');
  if (!ranges) {
    return { valid: false, reason: 'Invalid Ranges' };
  }

  const issuer = normalizeIssuer(String(data.issuer ?? ''));
  if (!issuer) {
    return { valid: false, reason: 'Invalid Issuer' };
  }

  const country = String(data.country ?? '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) {
    return { valid: false, reason: 'Invalid Country' };
  }

  const brand = String(data.brand ?? '').trim().toLowerCase().replace(/,/g, '');
  if (!brand) {
    return { valid: false, reason: 'Invalid Brand' };
  }

  const type = String(data.type ?? '').trim().toLowerCase();
  if (!VALID_TYPES.has(type)) {
    return { valid: false, reason: 'Invalid Type' };
  }

  const action = data.action === 'correct' ? 'correct' : 'add';

  return {
    valid: true,
    record: { action, bin6, ranges, issuer, country, brand, type },
  };
}

function parseCsvLine(line) {
  const parts = line.split(',').map((p) => p.trim());
  if (parts.length < 6) return null;
  return {
    bin6: parts[0],
    ranges: parts[1],
    issuer: parts[2],
    country: parts[3],
    brand: parts[4],
    type: parts[5],
  };
}

function formatCsvRow(row) {
  return `${row.bin6},${row.ranges},${row.issuer},${row.country},${row.brand},${row.type}`;
}

function mergeRanges(existingRanges, newRanges) {
  const existing = existingRanges.split('|').map((r) => r.trim()).filter(Boolean);
  const incoming = newRanges.split('|').map((r) => r.trim()).filter(Boolean);
  const merged = [...existing];
  for (const r of incoming) {
    if (!merged.includes(r)) {
      merged.push(r);
    }
  }
  return merged.join('|');
}

function loadCsv(filePath) {
  if (!fs.existsSync(filePath)) {
    return new Map();
  }
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const rows = new Map();
  for (let i = 0; i < lines.length; i++) {
    if (i === 0 && lines[i].startsWith('BIN6')) continue;
    const parsed = parseCsvLine(lines[i]);
    if (parsed && /^\d{6}$/.test(parsed.bin6)) {
      rows.set(parsed.bin6, parsed);
    }
  }
  return rows;
}

function saveCsv(filePath, rowsMap) {
  const sorted = Array.from(rowsMap.values()).sort(
    (a, b) => Number(a.bin6) - Number(b.bin6)
  );
  const lines = [CSV_HEADER, ...sorted.map(formatCsvRow)];
  fs.writeFileSync(filePath, `${lines.join('\n')}\n`, 'utf8');
}

async function main() {
  const db = initFirebase();
  const snapshot = await db
    .collection('contributions')
    .where('status', '==', 'pending')
    .get();

  if (snapshot.empty) {
    console.log('No pending contributions found.');
    return;
  }

  console.log(`Found ${snapshot.size} pending contribution(s).`);
  const csvCache = new Map();
  const dirtyFiles = new Set();
  const batch = db.batch();

  for (const doc of snapshot.docs) {
    const result = validateAndNormalize(doc.data());
    if (!result.valid) {
      console.warn(`Skipping ${doc.id}: ${result.reason}`);
      batch.update(doc.ref, {
        status: 'rejected',
        rejectedReason: result.reason,
        processedAt: FieldValue.serverTimestamp(),
      });
      continue;
    }

    const { action, bin6, ranges, issuer, country, brand, type } = result.record;
    const prefix = bin6.slice(0, 2);
    const filePath = path.join(DATA_DIR, `${prefix}.csv`);

    if (!csvCache.has(filePath)) {
      csvCache.set(filePath, loadCsv(filePath));
    }
    const rowsMap = csvCache.get(filePath);
    const existing = rowsMap.get(bin6);

    if (existing) {
      if (action === 'correct') {
        rowsMap.set(bin6, { bin6, ranges, issuer, country, brand, type });
      } else {
        rowsMap.set(bin6, {
          ...existing,
          ranges: mergeRanges(existing.ranges, ranges),
        });
      }
    } else {
      rowsMap.set(bin6, { bin6, ranges, issuer, country, brand, type });
    }

    dirtyFiles.add(filePath);
    batch.update(doc.ref, {
      status: 'processed',
      processedAt: FieldValue.serverTimestamp(),
    });
  }

  for (const filePath of dirtyFiles) {
    saveCsv(filePath, csvCache.get(filePath));
    console.log(`Updated ${path.basename(filePath)}`);
  }

  await batch.commit();
  console.log('Firestore statuses updated.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
