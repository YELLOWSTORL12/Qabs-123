# QABS Premium Shopify Theme

Independent Shopify Online Store 2.0 theme source for QABS. This theme is intentionally isolated under `shopify-theme/` and does not replace the React/Cloudflare customer portal.

## Included
- Arabic-first navy/gold QABS visual identity with RTL/LTR document direction.
- OS 2.0 JSON templates for home, product, and collection.
- Editable announcement, navigation, hero, featured collection, and footer sections.
- Responsive storefront CSS and starter Arabic/English locale files.

## Install (unpublished theme first)
1. Download this repository branch as a ZIP, then extract the `shopify-theme` directory contents (not the parent directory).
2. In Shopify Admin, open **Online Store → Themes → Add theme → Upload zip**. Zip the contents of `shopify-theme/` so `layout/theme.liquid` is at the ZIP root.
3. Keep it unpublished. Preview and configure the logo, navigation menus, homepage collection, hero text, and links in Theme Editor.
4. Test product variants, cart, search, account links, translations, RTL/LTR, and mobile layouts.
5. Publish only after explicit approval and a verified backup of the currently published theme.

## Important
This is a starter theme implementation, not yet certified for production. It does not alter checkout, payment settings, domains, DNS, or the live Shopify theme. Verify Shopify theme-check and preview behavior before publication.
