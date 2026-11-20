# Banking services specification archive

Source: YELLOWSTORL12/QABS-UNIFIED / agent/qabs-banking-services-20261109 / docs/QABS_BANKING_SERVICES_SPEC.md.

The specification describes a banking/payment readiness and application-assistance workspace, explicitly not a bank, wallet, payment processor, or provider approval guarantee. It defines customer intake, status tracking, operations workflow, tenant-scoped API/data contracts, privacy limits, and release gates. It explicitly prohibits credential/card/OTP collection, live onboarding/money movement, automatic account activation, and enabling document uploads before secure private storage and scanning are ready. D1 migration, isolated staging, tenant-isolation tests, accessibility, backup/rollback, and separate release approval are required. One file archived; destination blob SHA matches source.

Related staging worker/schema files were reviewed but not copied in this pass because they form a separate demo application and require deeper review for authentication, CSRF/origin controls, tenant scoping, and migration compatibility before inclusion. No deployment or DB changes occurred.
