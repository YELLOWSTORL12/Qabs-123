import { quoteQabsShipping } from '../../legacy-imports/minshop/shipping/qabs-adapter.mjs';

function minorAmount(value, optional = false) {
  if (optional && value === '') return null;
  if (typeof value !== 'string' || !/^\d{1,7}(?:\.\d{1,2})?$/.test(value)) throw new Error('Invalid sample amount');
  const [whole, fractional = ''] = value.split('.');
  const result = Number(whole) * 100 + Number(fractional.padEnd(2, '0'));
  if (!Number.isSafeInteger(result) || result > 100000000) throw new Error('Invalid sample amount');
  return result;
}

// Demo estimation only. Never use client values for a real checkout or carrier price.
export function demoShippingQuote({ storeId, currency, zoneCountry, destination, rate, freeAbove, subtotal }) {
  if (!/^[a-zA-Z]{2}$/.test(zoneCountry) || !/^[a-zA-Z]{2}$/.test(destination)) throw new Error('Invalid sample country');
  return quoteQabsShipping({
    storeId, currency, country: destination, subtotalMinor: minorAmount(subtotal),
    zones: [{ id: 'demo-zone', store_id: storeId, countries_json: JSON.stringify([zoneCountry.toUpperCase()]), carrier: 'Sample delivery', rate_minor: minorAmount(rate), free_above_minor: minorAmount(freeAbove, true), status: 'active' }],
  });
}
