-- Financial instruments are metadata/token references only.
-- Never store full card numbers, CVV, bank credentials, or crypto private keys.
CREATE TABLE IF NOT EXISTS bank_accounts (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  institution_name TEXT NOT NULL,
  account_name TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK(account_type IN ('checking','savings','business','other')),
  currency TEXT NOT NULL CHECK(length(currency)=3),
  masked_account TEXT NOT NULL,
  external_reference TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','verified','disabled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_bank_accounts_store_status ON bank_accounts(store_id,status,created_at DESC);

CREATE TABLE IF NOT EXISTS payment_cards (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  brand TEXT NOT NULL CHECK(lower(brand)='visa'),
  last4 TEXT NOT NULL CHECK(last4 GLOB '[0-9][0-9][0-9][0-9]'),
  exp_month INTEGER NOT NULL CHECK(exp_month BETWEEN 1 AND 12),
  exp_year INTEGER NOT NULL CHECK(exp_year BETWEEN 2024 AND 2200),
  external_payment_method_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','verified','disabled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_payment_cards_store_status ON payment_cards(store_id,status,created_at DESC);

CREATE TABLE IF NOT EXISTS crypto_wallets (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  asset_symbol TEXT NOT NULL CHECK(asset_symbol GLOB '[A-Z0-9]*'),
  network TEXT NOT NULL,
  address TEXT NOT NULL,
  label TEXT,
  custody_provider TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','verified','disabled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_crypto_wallets_store_network_address ON crypto_wallets(store_id,network,address);
CREATE INDEX IF NOT EXISTS idx_crypto_wallets_store_status ON crypto_wallets(store_id,status,created_at DESC);
