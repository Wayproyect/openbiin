import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  MenuItem,
  Alert,
  Stack,
} from '@mui/material';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';

const BRAND_OPTIONS = [
  'visa',
  'mastercard',
  'amex',
  'discover',
  'jcb',
  'diners',
  'unionpay',
  'maestro',
  'carnet',
  'other',
];

const COUNTRY_CODES = [
  'AR', 'AU', 'BR', 'CA', 'CL', 'CN', 'CO', 'DE', 'ES', 'FR',
  'GB', 'IN', 'IT', 'JP', 'KR', 'MX', 'NL', 'PE', 'PT', 'US',
];

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
const COUNTRY_OPTIONS = COUNTRY_CODES.map((code) => ({
  code,
  label: `${code} - ${regionNames.of(code) || code}`,
}));

const INITIAL_FORM = {
  bin6: '',
  ranges: '00-99',
  issuer: '',
  country: 'US',
  brand: 'visa',
  type: 'credit',
};

export default function ContributeModal({ open, onClose, action = 'add', initialData = null }) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (open) {
      setError('');
      setSuccess(false);
      setForm({
        bin6: initialData?.bin || initialData?.bin6 || '',
        ranges: initialData?.ranges || '00-99',
        issuer: initialData?.issuer || '',
        country: initialData?.country?.toUpperCase() || 'US',
        brand: initialData?.brand?.toLowerCase() || 'visa',
        type: initialData?.type || 'credit',
      });
    }
  }, [open, initialData]);

  const normalizeIssuer = (value) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9 .-]/g, '');

  const handleChange = (field) => (e) => {
    const value = field === 'issuer' ? normalizeIssuer(e.target.value) : e.target.value;
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const validate = () => {
    if (!/^\d{6}$/.test(form.bin6.trim())) {
      return 'BIN6 must be exactly 6 digits.';
    }
    if (!form.ranges.trim()) {
      return 'Ranges is required (e.g. 00-19|50-99).';
    }
    if (!form.issuer.trim() || !/^[A-Z0-9 .-]+$/.test(form.issuer.trim())) {
      return 'Issuer is required and may only contain uppercase letters, numbers, spaces, hyphens (-), and dots (.).';
    }
    if (!/^[A-Za-z]{2}$/.test(form.country.trim())) {
      return 'Country must be a 2-letter ISO 3166-1 alpha-2 code (e.g. US, MX).';
    }
    if (!form.brand.trim()) {
      return 'Brand is required (e.g. visa, mastercard).';
    }
    if (!['credit', 'debit', 'prepaid'].includes(form.type)) {
      return 'Type must be credit, debit, or prepaid.';
    }
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    if (!db) {
      setError('Firebase is not configured in this environment.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await addDoc(collection(db, 'contributions'), {
        action,
        bin6: form.bin6.trim(),
        ranges: form.ranges.trim(),
        issuer: form.issuer.trim(),
        country: form.country.trim().toUpperCase(),
        brand: form.brand.trim().toLowerCase(),
        type: form.type,
        status: 'pending',
        createdAt: serverTimestamp(),
      });
      setSuccess(true);
    } catch (err) {
      setError('Failed to submit contribution. Please try again later.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        {action === 'correct' ? 'Correct BIN Information' : 'Add Missing BIN'}
      </DialogTitle>
      <form onSubmit={handleSubmit}>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}
            {success && (
              <Alert severity="success">
                Thank you! Your anonymous contribution has been queued for the next monthly update.
              </Alert>
            )}
            <TextField
              label="BIN6 (6 digits)"
              value={form.bin6}
              onChange={handleChange('bin6')}
              inputProps={{ maxLength: 6 }}
              required
              fullWidth
              disabled={action === 'correct'}
            />
            <TextField
              label="Ranges (pipe-separated, e.g. 00-19|50-99)"
              value={form.ranges}
              onChange={handleChange('ranges')}
              required
              fullWidth
            />
            <TextField
              label="Issuer (Bank / Institution)"
              value={form.issuer}
              onChange={handleChange('issuer')}
              required
              fullWidth
            />
            <TextField
              select
              label="Country"
              value={form.country}
              onChange={handleChange('country')}
              required
              fullWidth
            >
              {COUNTRY_OPTIONS.map((c) => (
                <MenuItem key={c.code} value={c.code}>
                  {c.label}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              label="Brand"
              value={form.brand}
              onChange={handleChange('brand')}
              required
              fullWidth
            >
              {BRAND_OPTIONS.map((b) => (
                <MenuItem key={b} value={b}>
                  {b}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              label="Type"
              value={form.type}
              onChange={handleChange('type')}
              required
              fullWidth
            >
              <MenuItem value="credit">credit</MenuItem>
              <MenuItem value="debit">debit</MenuItem>
              <MenuItem value="prepaid">prepaid</MenuItem>
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={submitting}>
            {success ? 'Close' : 'Cancel'}
          </Button>
          {!success && (
            <Button type="submit" variant="contained" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Anonymously'}
            </Button>
          )}
        </DialogActions>
      </form>
    </Dialog>
  );
}
