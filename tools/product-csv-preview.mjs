// Isolated Node wrapper for the shared preview parser.
import { createRequire } from 'node:module';
import { previewProductCsvWith } from './product-csv-core.mjs';
const Papa = createRequire(import.meta.url)('../third_party/papaparse-5.7.0/papaparse.min.cjs');
export const previewProductCsv = text => previewProductCsvWith(Papa, text);
