// Local validation only, based on the current qabs-stores product-import contract.
const fields = ['title', 'description', 'price_cents', 'stock'];
export function mapProductRows(parsed, mapping) {
  if (!parsed || !Array.isArray(parsed.headers) || !Array.isArray(parsed.rows) || !parsed.headers.length || parsed.rows.some(r => !Array.isArray(r) || r.length !== parsed.headers.length || r.some(v => typeof v !== 'string'))) throw new Error('invalid_data');
  if (!parsed.rows.length) throw new Error('empty_rows');
  if (parsed.rows.length > 100) throw new Error('too_many_rows');
  if (!mapping || Object.keys(mapping).some(k => !fields.includes(k))) throw new Error('invalid_mapping');
  const indexes = fields.map(k => mapping[k] ?? null);
  if (indexes.some((n, i) => n === null ? fields[i] !== 'description' : !Number.isInteger(n) || n < 0 || n >= parsed.headers.length)) throw new Error('mapping_required');
  const selected = indexes.filter(n => n !== null);
  if (new Set(selected).size !== selected.length) throw new Error('mapping_duplicate');
  const errors = [], products = [];
  for (const [index, row] of parsed.rows.entries()) {
    const [title, description, price, stock] = indexes.map(i => i === null ? '' : row[i]);
    const bad = [];
    if (!title.trim() || title.length > 200) bad.push('title');
    if (description.length > 4000) bad.push('description');
    const validInteger = (v, max) => /^\d{1,32}$/.test(v) && Number.isSafeInteger(Number(v)) && Number(v) <= max;
    if (!validInteger(price, 100000000)) bad.push('price_cents');
    if (!validInteger(stock, 1000000)) bad.push('stock');
    if (bad.length) errors.push({record: index + 1, fields: bad});
    else products.push({title:title.trim(), description:description.trim(), price_cents:Number(price), stock:Number(stock)});
  }
  return {products:errors.length ? [] : products, errors};
}
