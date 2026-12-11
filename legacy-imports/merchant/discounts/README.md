# Merchant discount calculation (quarantined)

Source: https://github.com/ygwyg/merchant/blob/1b42cbb7f5c8efaa943f68153cf6922ef6d1903b/src/routes/discounts.ts
Revision: 1b42cbb7f5c8efaa943f68153cf6922ef6d1903b
License: MIT; see LICENSE. `upstream-calculation.ts` is the unchanged function extracted from the source; `calculator.mjs` removes only TypeScript annotations.

The original route includes Stripe integrations and authentication assumptions. None are imported. This isolated calculation has not been connected to the preview or checkout. The sample wrapper validates integer inputs and is for demonstrations only; real discount rules, authorization, current server-side prices, currency precision, redemption limits and checkout revalidation require separate implementation and tests.
