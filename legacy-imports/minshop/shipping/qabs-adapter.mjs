// Quarantined pure adapter. No authentication, database access or checkout integration.
// All inputs must come from authorized, trusted server-side QABS data.
import { quoteShipping, FREE_SHIPPING_LABEL } from './calculator.mjs';

const nonEmpty = (value) => typeof value === 'string' && value.trim().length > 0;
const amount = (value) => Number.isSafeInteger(value) && value >= 0;

/**
 * Map D1-shaped zone rows to independent carrier quotes in currency minor units.
 * The caller MUST authorize store access, fetch only that store's current rows,
 * and obtain currency and subtotal from trusted server-side records. These local
 * checks do not replace authorization or prevent stale checkout prices.
 */
export function quoteQabsShipping({ storeId, currency, country, subtotalMinor, zones }) {
  if (!nonEmpty(storeId)) throw new Error('Invalid store ID');
  if (typeof currency !== 'string' || !/^[A-Za-z]{3}$/.test(currency)) throw new Error('Invalid currency format');
  if (typeof country !== 'string' || !/^[A-Za-z]{2}$/.test(country)) throw new Error('Invalid country format');
  if (!amount(subtotalMinor)) throw new Error('Invalid subtotal');
  if (!Array.isArray(zones) || zones.length > 200) throw new Error('Invalid zones');
  const seen = new Set();
  const options = [];
  for (const zone of zones) {
    if (!zone || typeof zone !== 'object' || zone.store_id !== storeId) throw new Error('Zone store mismatch');
    if (!nonEmpty(zone.id) || seen.has(zone.id)) throw new Error('Invalid or duplicate zone ID');
    seen.add(zone.id);
    if (!['active', 'paused'].includes(zone.status)) throw new Error('Invalid zone status');
    if (!nonEmpty(zone.carrier) || zone.carrier.length > 200) throw new Error('Invalid carrier');
    if (!amount(zone.rate_minor) || (zone.free_above_minor != null && !amount(zone.free_above_minor))) throw new Error('Invalid shipping amount');
    let countries;
    try { countries = JSON.parse(zone.countries_json); } catch { throw new Error('Invalid zone countries'); }
    if (!Array.isArray(countries) || countries.length === 0 || countries.length > 250 || countries.some(c => typeof c !== 'string' || !/^(?:[A-Za-z]{2}|\*)$/.test(c))) throw new Error('Invalid zone countries');
    if (zone.status === 'paused') continue;
    // A single explicit flat rate per row avoids upstream's threshold-only fallback.
    const upstreamZone = { countries: countries.map(c => c.toUpperCase()), rates: [{ label: '__qabs_rate__', amountCents: zone.rate_minor }] };
    if (zone.free_above_minor != null) upstreamZone.freeOverCents = zone.free_above_minor;
    const quote = quoteShipping({ enabled: true, zones: [upstreamZone] }, { country: country.toUpperCase(), subtotalCents: subtotalMinor, itemWeightGrams: null });
    // The QABS threshold makes this carrier free, rather than offering a paid duplicate.
    const free = quote.options.find(option => option.label === FREE_SHIPPING_LABEL);
    for (const option of free ? [free] : quote.options) {
      options.push({ zoneId: zone.id, carrier: zone.carrier, currency: currency.toUpperCase(), amountMinor: option.amountCents, free: option.label === FREE_SHIPPING_LABEL });
    }
  }
  return options;
}
