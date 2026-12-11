# minshop shipping calculator (quarantined)

Upstream: https://github.com/ddyy/minshop/blob/c964bf746926ae039a97d69720eee26fb97ba06f/src/features/shipping/calculator.ts
Revision: c964bf746926ae039a97d69720eee26fb97ba06f
License: MIT, see LICENSE. The TypeScript source is unmodified; calculator.mjs is a JavaScript transpilation of it.

This is an isolated evaluation copy, not wired to a worker, database, checkout or carrier. Before use, implement per-store authorization and validate currency, amounts, countries, weights, enabled states and persisted configuration server-side. Map QABS D1 shipping records carefully and test tenant isolation. Upstream quoteShipping expects the caller to check enabled/shippingRequired. Upstream also offers free shipping on a threshold-only zone even with no configured rates; QABS must decide whether to forbid that behavior. No real payments or carrier integration are enabled.

`qabs-adapter.mjs` is a pure, quarantined mapping from QABS-shaped shipping zone rows to independent per-carrier quotes in integer currency minor units. Its tests cover malformed inputs and reject rows with a different store ID; this is not an end-to-end authorization or database-isolation test. The caller must authenticate and authorize store access, fetch the correct current rows, derive currency and subtotal from trusted server-side records, and revalidate prices at checkout. Country and currency checks validate the shape only, not membership in ISO registries. A zero-price configured rate is retained as a zero-price rate; `free` denotes the threshold option specifically. It is not connected to the preview or deployed.

The preview UI uses this adapter for a browser-only sample calculator. Sample values are entered manually and are not saved, used by checkout, or connected to a carrier. The adapter remains unsuitable for production until its server-side authorization, configuration, pricing, and checkout revalidation requirements above are satisfied.
