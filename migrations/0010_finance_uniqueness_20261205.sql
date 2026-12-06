-- Prevent duplicate financial instruments in the same store.
-- Provider tokens/references are identifiers; masked values protect against
-- accidentally adding the same visible instrument twice.
CREATE UNIQUE INDEX IF NOT EXISTS idx_bank_accounts_store_provider_masked
  ON bank_accounts(store_id, provider, masked_account);
CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_cards_store_provider_token
  ON payment_cards(store_id, provider, external_payment_method_id)
  WHERE external_payment_method_id IS NOT NULL;
