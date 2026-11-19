# QABS Cloudflare current runtime inventory

Read-only capture date: 2026-11-20. This file records current Pages and Workers metadata only; it does not imply consolidation or functional equivalence.

**Redaction:** no variable values, secret values, customer data, D1 contents, KV values, or R2 objects are included. Binding names and resource identifiers are retained to map dependencies.

```json
{
  "captured_at": "2026-11-20",
  "pages": [
    {
      "name": "qabs-phase1-preview",
      "domains": [
        "qabs-phase1-preview.pages.dev"
      ],
      "source": "github",
      "repo": "Qabs-123",
      "production_branch": "main",
      "build_config": {
        "build_command": "npm run build",
        "destination_dir": "dist",
        "root_dir": "/",
        "web_analytics_tag": null,
        "web_analytics_token": null
      },
      "deployment_configs": {
        "preview": {
          "compatibility_date": "2026-11-19",
          "compatibility_flags": [],
          "service_bindings": []
        },
        "production": {
          "compatibility_date": "2026-11-19",
          "compatibility_flags": [],
          "service_bindings": []
        }
      },
      "latest_deployment": {
        "id": "2a85d23c-ce89-4120-85f6-d4af7a8eaf90",
        "environment": "preview",
        "status": "idle",
        "branch": "fix/package-provider-and-address-qualifiers-20261120",
        "commit": "5967b2bef109a68341a0811572bacd4eb241e469",
        "created_on": "2026-11-19T23:29:02.168189Z"
      }
    },
    {
      "name": "qabs-workspace-reference-preview",
      "domains": [
        "qabs-workspace-reference-preview.pages.dev",
        "studio-preview.qabs1.store"
      ],
      "source": null,
      "repo": null,
      "production_branch": "autonomous/qabs-baseline-audit-20261118",
      "build_config": {
        "build_command": "",
        "destination_dir": "dist",
        "root_dir": "/",
        "web_analytics_tag": null,
        "web_analytics_token": null
      },
      "deployment_configs": {
        "preview": {
          "compatibility_date": "2026-11-16",
          "compatibility_flags": [],
          "service_bindings": [
            {
              "name": "QABS_STUDIO_API",
              "service": "qabs-unified-workspace-staging-v2",
              "environment": ""
            }
          ]
        },
        "production": {
          "compatibility_date": "2026-11-16",
          "compatibility_flags": [],
          "service_bindings": [
            {
              "name": "QABS_STUDIO_API",
              "service": "qabs-unified-workspace-staging-v2",
              "environment": ""
            }
          ]
        }
      },
      "latest_deployment": {
        "id": "7c937808-a7e2-4e7f-a3c7-36bb31881b77",
        "environment": "production",
        "status": "success",
        "branch": "autonomous/qabs-baseline-audit-20261118",
        "commit": "4f9c6c632393d3b7711c33dd09c9da8fcdb25acb",
        "created_on": "2026-11-19T03:10:57.436173Z"
      }
    },
    {
      "name": "qabs-123-demo",
      "domains": [
        "qabs-123-demo.pages.dev",
        "demo.qabs1.store"
      ],
      "source": null,
      "repo": null,
      "production_branch": "main",
      "build_config": {
        "web_analytics_tag": null,
        "web_analytics_token": null
      },
      "deployment_configs": {
        "preview": {
          "compatibility_date": "2026-11-11",
          "compatibility_flags": [],
          "service_bindings": []
        },
        "production": {
          "compatibility_date": "2026-11-11",
          "compatibility_flags": [],
          "service_bindings": []
        }
      },
      "latest_deployment": {
        "id": "8fd5cc35-19b3-46d6-88cd-cbf9e2f83a3a",
        "environment": "production",
        "status": "success",
        "branch": "main",
        "commit": "",
        "created_on": "2026-11-12T06:47:02.160362Z"
      }
    },
    {
      "name": "qabs-services-complete",
      "domains": [
        "qabs-services-complete.pages.dev"
      ],
      "source": null,
      "repo": null,
      "production_branch": "main",
      "build_config": {
        "build_command": "",
        "destination_dir": "",
        "build_caching": false,
        "root_dir": "/",
        "web_analytics_tag": null,
        "web_analytics_token": null
      },
      "deployment_configs": {
        "preview": {
          "compatibility_date": "2026-10-27",
          "compatibility_flags": [],
          "service_bindings": []
        },
        "production": {
          "compatibility_date": "2026-10-27",
          "compatibility_flags": [],
          "service_bindings": []
        }
      },
      "latest_deployment": {
        "id": "85758a93-7785-47ed-a0bc-1fdf0f1ca08e",
        "environment": "production",
        "status": "success",
        "branch": "main",
        "commit": "",
        "created_on": "2026-10-27T05:36:49.415422Z"
      }
    },
    {
      "name": "qabs-cloudflare-api",
      "domains": [
        "qabs-cloudflare-api.pages.dev"
      ],
      "source": null,
      "repo": null,
      "production_branch": "main",
      "build_config": {
        "web_analytics_tag": null,
        "web_analytics_token": null
      },
      "deployment_configs": {
        "preview": {
          "compatibility_date": "2026-10-11",
          "compatibility_flags": [],
          "service_bindings": []
        },
        "production": {
          "compatibility_date": "2026-10-11",
          "compatibility_flags": [],
          "service_bindings": []
        }
      },
      "latest_deployment": {
        "id": "ad2f2a92-3897-428c-85ec-9a3dcbc42b7c",
        "environment": "production",
        "status": "success",
        "branch": "main",
        "commit": "",
        "created_on": "2026-10-11T02:04:02.882215Z"
      }
    }
  ],
  "workers": [
    {
      "name": "lingering-disk-d349",
      "created_on": "2026-11-17T17:40:21.237176Z",
      "modified_on": "2026-11-17T17:40:29.525641Z",
      "compatibility_date": "2026-11-17",
      "compatibility_flags": [],
      "usage_model": "standard",
      "handlers": [
        "fetch"
      ],
      "has_assets": true,
      "has_modules": false,
      "routes": [],
      "bindings": [],
      "observability": null,
      "logpush": false,
      "tail_consumers": []
    },
    {
      "name": "qabs-123-preview-c31cc600",
      "created_on": "2026-11-12T06:50:02.035686Z",
      "modified_on": "2026-11-18T23:27:24.462332Z",
      "compatibility_date": "2026-11-13",
      "compatibility_flags": [],
      "usage_model": "standard",
      "handlers": [
        "fetch"
      ],
      "has_assets": false,
      "has_modules": true,
      "routes": [],
      "bindings": [
        {
          "name": "API",
          "type": "service",
          "service": "qabs-isolated-staging-worker-staging",
          "environment": "production"
        }
      ],
      "observability": null,
      "logpush": false,
      "tail_consumers": []
    },
    {
      "name": "qabs-auth-staging-20261115",
      "created_on": "2026-11-15T16:56:23.791945Z",
      "modified_on": "2026-11-19T19:48:15.834394Z",
      "compatibility_date": "2026-11-15",
      "compatibility_flags": [],
      "usage_model": "standard",
      "handlers": [
        "fetch"
      ],
      "has_assets": false,
      "has_modules": true,
      "routes": [],
      "bindings": [
        {
          "name": "APP_ENV",
          "type": "plain_text"
        },
        {
          "name": "APP_ORIGIN",
          "type": "plain_text"
        },
        {
          "name": "AUTH_MAIL_FROM",
          "type": "secret_text"
        },
        {
          "name": "DB",
          "type": "d1",
          "database_id": "3c377d25-40c6-423c-8efb-6073e242547f",
          "id": "3c377d25-40c6-423c-8efb-6073e242547f"
        },
        {
          "name": "RESEND_API_KEY",
          "type": "secret_text"
        }
      ],
      "observability": {
        "enabled": true,
        "head_sampling_rate": 1,
        "redact_query_string": false,
        "logs": {
          "enabled": true,
          "head_sampling_rate": 1,
          "persist": true,
          "invocation_logs": true
        },
        "traces": {
          "enabled": false,
          "persist": true,
          "head_sampling_rate": 1
        }
      },
      "logpush": false,
      "tail_consumers": []
    },
    {
      "name": "qabs-commerce-reference-preview",
      "created_on": "2026-10-29T08:04:51.954797Z",
      "modified_on": "2026-10-29T08:12:28.37039Z",
      "compatibility_date": "2025-01-01",
      "compatibility_flags": [],
      "usage_model": "standard",
      "handlers": [
        "fetch"
      ],
      "has_assets": false,
      "has_modules": true,
      "routes": [],
      "bindings": [
        {
          "name": "ACCOUNT_SECURITY_KEY",
          "type": "secret_text"
        },
        {
          "name": "APP_BASEPATH",
          "type": "plain_text"
        },
        {
          "name": "APP_ORIGIN",
          "type": "plain_text"
        },
        {
          "name": "CONSOLE_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "DB",
          "type": "d1",
          "database_id": "79efe682-3cc5-48b8-9678-4c5f6855e6f6",
          "id": "79efe682-3cc5-48b8-9678-4c5f6855e6f6"
        },
        {
          "name": "EMAIL_LOGIN_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "FORMATION_DETAILS_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "FORMATION_UPLOAD_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "GOOGLE_LOGIN_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "PASSWORD_RECOVERY_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "PROJECTS_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "REFERENCE_PREVIEW",
          "type": "plain_text"
        },
        {
          "name": "REGISTRATION_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "STORE_LINKS_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "WORKSPACE_STORES_ENABLED",
          "type": "plain_text"
        }
      ],
      "observability": null,
      "logpush": false,
      "tail_consumers": []
    },
    {
      "name": "qabs-commerce-tenant-isolation-preview-20261107",
      "created_on": "2026-11-06T23:56:22.967916Z",
      "modified_on": "2026-11-06T23:59:13.782332Z",
      "compatibility_date": "2026-10-15",
      "compatibility_flags": [],
      "usage_model": "standard",
      "handlers": [
        "scheduled",
        "fetch"
      ],
      "has_assets": false,
      "has_modules": true,
      "routes": [],
      "bindings": [
        {
          "name": "APP_ORIGIN",
          "type": "plain_text"
        },
        {
          "name": "DB",
          "type": "d1",
          "database_id": "2d25e890-671a-4a32-91da-69446f7fef27",
          "id": "2d25e890-671a-4a32-91da-69446f7fef27"
        }
      ],
      "observability": null,
      "logpush": false,
      "tail_consumers": []
    },
    {
      "name": "qabs-company-formation-page",
      "created_on": "2026-10-27T09:15:04.734419Z",
      "modified_on": "2026-10-30T20:38:23.445883Z",
      "compatibility_date": "2025-01-01",
      "compatibility_flags": [],
      "usage_model": "standard",
      "handlers": [
        "fetch"
      ],
      "has_assets": false,
      "has_modules": true,
      "routes": [
        {
          "id": "aa84dcfbc3924d53ace2828168ade5cb",
          "pattern": "portal.qabs1.store/studio/formation*",
          "script": "qabs-company-formation-page",
          "request_limit_fail_open": false
        }
      ],
      "bindings": [],
      "observability": null,
      "logpush": false,
      "tail_consumers": []
    },
    {
      "name": "qabs-digital-portal-staging",
      "created_on": "2026-10-27T08:38:13.496611Z",
      "modified_on": "2026-10-31T01:23:37.101971Z",
      "compatibility_date": "2025-01-01",
      "compatibility_flags": [],
      "usage_model": "standard",
      "handlers": [
        "fetch"
      ],
      "has_assets": false,
      "has_modules": true,
      "routes": [
        {
          "id": "92a9c6646e8340cdb1a38fd9a6cea342",
          "pattern": "portal.qabs1.store/studio*",
          "script": "qabs-digital-portal-staging",
          "request_limit_fail_open": false
        }
      ],
      "bindings": [
        {
          "name": "ACCOUNT_SECURITY_KEY",
          "type": "secret_text"
        },
        {
          "name": "AI",
          "type": "ai"
        },
        {
          "name": "APP_BASEPATH",
          "type": "plain_text"
        },
        {
          "name": "APP_ORIGIN",
          "type": "plain_text"
        },
        {
          "name": "COMMERCE",
          "type": "service",
          "service": "qabs-stores",
          "environment": "production"
        },
        {
          "name": "CONSOLE_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "DB",
          "type": "d1",
          "database_id": "cb88d911-8b7f-45d3-b361-37d88f402333",
          "id": "cb88d911-8b7f-45d3-b361-37d88f402333"
        },
        {
          "name": "EMAIL_CHANGE_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "EMAIL_LOGIN_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "FORMATION_DATA_KEY",
          "type": "secret_text"
        },
        {
          "name": "FORMATION_DETAILS_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "FORMATION_DOCUMENTS",
          "type": "r2_bucket",
          "bucket_name": "qabs-formation-private-staging"
        },
        {
          "name": "FORMATION_UPLOAD_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "GOOGLE_CLIENT_ID",
          "type": "plain_text"
        },
        {
          "name": "GOOGLE_LOGIN_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "IDENTITY_LINK_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "MAIL_FROM",
          "type": "plain_text"
        },
        {
          "name": "PASSWORD_RECOVERY_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "PROJECTS_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "REGISTRATION_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "RESEND_API_KEY",
          "type": "secret_text"
        },
        {
          "name": "STORE_LINKS_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "WORKSPACE_STORES_ENABLED",
          "type": "plain_text"
        }
      ],
      "observability": null,
      "logpush": false,
      "tail_consumers": []
    },
    {
      "name": "qabs-engineering-isolated-preview",
      "created_on": "2026-10-31T01:48:40.845765Z",
      "modified_on": "2026-10-31T01:48:41.236919Z",
      "compatibility_date": "2025-01-01",
      "compatibility_flags": [],
      "usage_model": "standard",
      "handlers": [
        "fetch"
      ],
      "has_assets": false,
      "has_modules": true,
      "routes": [],
      "bindings": [
        {
          "name": "QABS_PREVIEW_ONLY",
          "type": "plain_text"
        }
      ],
      "observability": null,
      "logpush": false,
      "tail_consumers": []
    },
    {
      "name": "qabs-forms",
      "created_on": "2026-10-11T03:47:49.841418Z",
      "modified_on": "2026-10-11T04:52:05.82046Z",
      "compatibility_date": "2026-10-11",
      "compatibility_flags": [],
      "usage_model": "standard",
      "handlers": [
        "fetch",
        "scheduled"
      ],
      "has_assets": false,
      "has_modules": true,
      "routes": [],
      "bindings": [
        {
          "name": "DB",
          "type": "d1",
          "database_id": "5ce0fa7f-d455-4db0-bdeb-b9caec7b24fa",
          "id": "5ce0fa7f-d455-4db0-bdeb-b9caec7b24fa"
        },
        {
          "name": "RESEND_API_KEY",
          "type": "secret_text"
        },
        {
          "name": "TURNSTILE_SECRET_KEY",
          "type": "secret_text"
        }
      ],
      "observability": null,
      "logpush": false,
      "tail_consumers": []
    },
    {
      "name": "qabs-isolated-staging-worker-staging",
      "created_on": "2026-11-10T01:31:13.696941Z",
      "modified_on": "2026-11-14T18:59:13.953887Z",
      "compatibility_date": "2026-11-12",
      "compatibility_flags": [],
      "usage_model": "standard",
      "handlers": [
        "fetch"
      ],
      "has_assets": false,
      "has_modules": true,
      "routes": [
        {
          "id": "824b5bf146434b15aa9903e81904ec7f",
          "pattern": "staging.qabs1.store/*",
          "script": "qabs-isolated-staging-worker-staging",
          "request_limit_fail_open": false
        }
      ],
      "bindings": [
        {
          "name": "ARTIFACTS",
          "type": "r2_bucket",
          "bucket_name": "qabs-isolated-staging-artifacts-20261110"
        },
        {
          "name": "DB",
          "type": "d1",
          "database_id": "bee3d2a1-def7-4e71-857e-3c21e42f809d",
          "id": "bee3d2a1-def7-4e71-857e-3c21e42f809d"
        },
        {
          "name": "QABS_STAGING_D1_NAME",
          "type": "plain_text"
        },
        {
          "name": "QABS_STAGING_D1_UUID",
          "type": "plain_text"
        },
        {
          "name": "QABS_STAGING_ENV",
          "type": "plain_text"
        },
        {
          "name": "QABS_STAGING_R2_BUCKET",
          "type": "plain_text"
        }
      ],
      "observability": null,
      "logpush": false,
      "tail_consumers": []
    },
    {
      "name": "qabs-nine-portals-preview",
      "created_on": "2026-10-16T01:45:53.620298Z",
      "modified_on": "2026-10-16T01:46:11.713311Z",
      "compatibility_date": "2026-10-15",
      "compatibility_flags": [],
      "usage_model": "standard",
      "handlers": [
        "fetch"
      ],
      "has_assets": false,
      "has_modules": true,
      "routes": [],
      "bindings": [],
      "observability": null,
      "logpush": false,
      "tail_consumers": []
    },
    {
      "name": "qabs-partnerships-preview-20261113",
      "created_on": "2026-11-13T20:25:02.991132Z",
      "modified_on": "2026-11-13T20:25:38.320392Z",
      "compatibility_date": "2026-11-13",
      "compatibility_flags": [],
      "usage_model": "standard",
      "handlers": [
        "fetch"
      ],
      "has_assets": false,
      "has_modules": true,
      "routes": [],
      "bindings": [
        {
          "name": "DB",
          "type": "d1",
          "database_id": "a14876e3-0569-4f55-a0c2-862e5f6200f4",
          "id": "a14876e3-0569-4f55-a0c2-862e5f6200f4"
        },
        {
          "name": "QABS_STAGING_D1_UUID",
          "type": "plain_text"
        },
        {
          "name": "QABS_STAGING_ENV",
          "type": "plain_text"
        }
      ],
      "observability": null,
      "logpush": false,
      "tail_consumers": []
    },
    {
      "name": "qabs-portal-home-20261111",
      "created_on": "2026-11-11T03:55:34.611188Z",
      "modified_on": "2026-11-11T03:55:34.611188Z",
      "compatibility_date": "2026-10-15",
      "compatibility_flags": [],
      "usage_model": "standard",
      "handlers": [
        "fetch"
      ],
      "has_assets": false,
      "has_modules": true,
      "routes": [
        {
          "id": "a2d4e98b94464736aa59d545eef04c8a",
          "pattern": "portal.qabs1.store/",
          "script": "qabs-portal-home-20261111",
          "request_limit_fail_open": false
        }
      ],
      "bindings": [],
      "observability": null,
      "logpush": false,
      "tail_consumers": []
    },
    {
      "name": "qabs-preview-router-backup-20261115",
      "created_on": "2026-11-15T16:58:31.876655Z",
      "modified_on": "2026-11-15T16:58:31.876655Z",
      "compatibility_date": "2026-11-13",
      "compatibility_flags": [],
      "usage_model": "standard",
      "handlers": [
        "fetch"
      ],
      "has_assets": false,
      "has_modules": true,
      "routes": [],
      "bindings": [
        {
          "name": "API",
          "type": "service",
          "service": "qabs-isolated-staging-worker-staging",
          "environment": "production"
        }
      ],
      "observability": {
        "enabled": true,
        "head_sampling_rate": 1,
        "redact_query_string": false,
        "logs": {
          "enabled": true,
          "head_sampling_rate": 1,
          "persist": true,
          "invocation_logs": true
        },
        "traces": {
          "enabled": false,
          "persist": true,
          "head_sampling_rate": 1
        }
      },
      "logpush": false,
      "tail_consumers": []
    },
    {
      "name": "qabs-recovered-commerce-staging-20261110",
      "created_on": "2026-11-10T02:35:30.368225Z",
      "modified_on": "2026-11-10T02:35:30.368225Z",
      "compatibility_date": "2026-11-10",
      "compatibility_flags": [],
      "usage_model": "standard",
      "handlers": [
        "scheduled",
        "fetch"
      ],
      "has_assets": false,
      "has_modules": true,
      "routes": [
        {
          "id": "7a671ffc71f64c5b81027bbdc9c987da",
          "pattern": "staging.qabs1.store/recovered-commerce/*",
          "script": "qabs-recovered-commerce-staging-20261110",
          "request_limit_fail_open": false
        }
      ],
      "bindings": [
        {
          "name": "APP_BASEPATH",
          "type": "plain_text"
        },
        {
          "name": "APP_ENVIRONMENT",
          "type": "plain_text"
        },
        {
          "name": "APP_ORIGIN",
          "type": "plain_text"
        },
        {
          "name": "DB",
          "type": "d1",
          "database_id": "15b5be72-6554-490a-8d6c-ae1be9e36ad5",
          "id": "15b5be72-6554-490a-8d6c-ae1be9e36ad5"
        },
        {
          "name": "IDENTITY_LINK_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "IMAGES",
          "type": "r2_bucket",
          "bucket_name": "qabs-recovered-commerce-artifacts-20261110"
        },
        {
          "name": "PAYMENTS_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "SHOPIFY_ENABLED",
          "type": "plain_text"
        }
      ],
      "observability": null,
      "logpush": false,
      "tail_consumers": []
    },
    {
      "name": "qabs-recovered-dashboard-staging-20261110",
      "created_on": "2026-11-10T02:33:30.542226Z",
      "modified_on": "2026-11-10T02:33:30.542226Z",
      "compatibility_date": "2026-11-10",
      "compatibility_flags": [],
      "usage_model": "standard",
      "handlers": [
        "fetch"
      ],
      "has_assets": false,
      "has_modules": true,
      "routes": [
        {
          "id": "40dd1b340ecb4f09a37ed220075561dd",
          "pattern": "staging.qabs1.store/recovered-dashboard/*",
          "script": "qabs-recovered-dashboard-staging-20261110",
          "request_limit_fail_open": false
        }
      ],
      "bindings": [
        {
          "name": "APP_BASEPATH",
          "type": "plain_text"
        },
        {
          "name": "APP_ENVIRONMENT",
          "type": "plain_text"
        },
        {
          "name": "APP_ORIGIN",
          "type": "plain_text"
        },
        {
          "name": "CONSOLE_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "DB",
          "type": "d1",
          "database_id": "4f4021d3-2ade-409f-b923-cf1bb5e0827b",
          "id": "4f4021d3-2ade-409f-b923-cf1bb5e0827b"
        },
        {
          "name": "IMAGES",
          "type": "r2_bucket",
          "bucket_name": "qabs-recovered-dashboard-artifacts-20261110"
        },
        {
          "name": "PROJECTS_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "REGISTRATION_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "STORE_LINKS_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "WORKSPACE_STORES_ENABLED",
          "type": "plain_text"
        }
      ],
      "observability": null,
      "logpush": false,
      "tail_consumers": []
    },
    {
      "name": "qabs-recovered-formation-staging-20261110",
      "created_on": "2026-11-10T02:21:59.721656Z",
      "modified_on": "2026-11-10T02:21:59.721656Z",
      "compatibility_date": "2026-11-10",
      "compatibility_flags": [],
      "usage_model": "standard",
      "handlers": [
        "fetch"
      ],
      "has_assets": false,
      "has_modules": true,
      "routes": [
        {
          "id": "10ab74e619b0464e89360caeaa523c61",
          "pattern": "staging.qabs1.store/recovered-formation/*",
          "script": "qabs-recovered-formation-staging-20261110",
          "request_limit_fail_open": false
        }
      ],
      "bindings": [],
      "observability": null,
      "logpush": false,
      "tail_consumers": []
    },
    {
      "name": "qabs-reference-public",
      "created_on": "2026-10-29T14:49:04.103027Z",
      "modified_on": "2026-10-29T16:02:17.171232Z",
      "compatibility_date": "2025-01-01",
      "compatibility_flags": [],
      "usage_model": "standard",
      "handlers": [
        "fetch"
      ],
      "has_assets": false,
      "has_modules": true,
      "routes": [
        {
          "id": "1d41a913df3546f2b50bb728795471ed",
          "pattern": "portal.qabs1.store/reference-store*",
          "script": "qabs-reference-public",
          "request_limit_fail_open": false
        }
      ],
      "bindings": [
        {
          "name": "APP_BASEPATH",
          "type": "plain_text"
        },
        {
          "name": "APP_ORIGIN",
          "type": "plain_text"
        },
        {
          "name": "DB",
          "type": "d1",
          "database_id": "a0fd3654-d0cc-4606-a300-003cef120cd3",
          "id": "a0fd3654-d0cc-4606-a300-003cef120cd3"
        },
        {
          "name": "REFERENCE_PUBLIC",
          "type": "plain_text"
        }
      ],
      "observability": null,
      "logpush": false,
      "tail_consumers": []
    },
    {
      "name": "qabs-services-preview",
      "created_on": "2026-10-29T02:41:57.941237Z",
      "modified_on": "2026-10-29T07:34:50.103469Z",
      "compatibility_date": "2025-01-01",
      "compatibility_flags": [],
      "usage_model": "standard",
      "handlers": [
        "fetch"
      ],
      "has_assets": false,
      "has_modules": true,
      "routes": [],
      "bindings": [
        {
          "name": "ACCOUNT_SECURITY_KEY",
          "type": "secret_text"
        },
        {
          "name": "APP_BASEPATH",
          "type": "plain_text"
        },
        {
          "name": "APP_ORIGIN",
          "type": "plain_text"
        },
        {
          "name": "CONSOLE_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "DB",
          "type": "d1",
          "database_id": "6180b976-335c-49f8-b714-74d9d94a08e8",
          "id": "6180b976-335c-49f8-b714-74d9d94a08e8"
        },
        {
          "name": "EMAIL_LOGIN_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "FORMATION_DETAILS_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "FORMATION_UPLOAD_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "GOOGLE_LOGIN_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "PASSWORD_RECOVERY_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "PROJECTS_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "REGISTRATION_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "STORE_LINKS_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "WORKSPACE_STORES_ENABLED",
          "type": "plain_text"
        }
      ],
      "observability": null,
      "logpush": false,
      "tail_consumers": []
    },
    {
      "name": "qabs-stores",
      "created_on": "2026-10-11T10:06:21.33767Z",
      "modified_on": "2026-11-11T05:20:59.514117Z",
      "compatibility_date": "2026-10-15",
      "compatibility_flags": [],
      "usage_model": "standard",
      "handlers": [
        "scheduled",
        "fetch"
      ],
      "has_assets": false,
      "has_modules": true,
      "routes": [],
      "bindings": [
        {
          "name": "ADMIN_EMAIL",
          "type": "plain_text"
        },
        {
          "name": "ALERT_ADMIN_EMAIL",
          "type": "secret_text"
        },
        {
          "name": "APP_ORIGIN",
          "type": "plain_text"
        },
        {
          "name": "BACKUP_ENCRYPTION_KEY",
          "type": "secret_text"
        },
        {
          "name": "DB",
          "type": "d1",
          "database_id": "26464e53-52d2-45e1-8fa8-c3fd64dab074",
          "id": "26464e53-52d2-45e1-8fa8-c3fd64dab074"
        },
        {
          "name": "DNA_LIVE_API_KEY",
          "type": "secret_text"
        },
        {
          "name": "DNA_LIVE_RESELLER_ID",
          "type": "secret_text"
        },
        {
          "name": "DOCUMENT_ENCRYPTION_KEY",
          "type": "secret_text"
        },
        {
          "name": "FORMATION",
          "type": "service",
          "service": "qabs-company-formation-page",
          "environment": "production"
        },
        {
          "name": "IDENTITY_LINK_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "IMAGES",
          "type": "r2_bucket",
          "bucket_name": "qabs-stores-images"
        },
        {
          "name": "MAIL_FROM",
          "type": "plain_text"
        },
        {
          "name": "RESEND_API_KEY",
          "type": "secret_text"
        },
        {
          "name": "SHOPIFY_CLIENT_ID",
          "type": "secret_text"
        },
        {
          "name": "SHOPIFY_CLIENT_SECRET",
          "type": "secret_text"
        },
        {
          "name": "STRIPE_SECRET_KEY",
          "type": "secret_text"
        },
        {
          "name": "STUDIO",
          "type": "service",
          "service": "qabs-digital-portal-staging",
          "environment": "production"
        }
      ],
      "observability": null,
      "logpush": false,
      "tail_consumers": []
    },
    {
      "name": "qabs-stores-acceptance-preview",
      "created_on": "2026-10-29T06:35:41.829075Z",
      "modified_on": "2026-11-19T01:16:48.80021Z",
      "compatibility_date": "2025-01-01",
      "compatibility_flags": [],
      "usage_model": "standard",
      "handlers": [
        "fetch"
      ],
      "has_assets": false,
      "has_modules": true,
      "routes": [],
      "bindings": [
        {
          "name": "ACCOUNT_SECURITY_KEY",
          "type": "secret_text"
        },
        {
          "name": "APP_BASEPATH",
          "type": "plain_text"
        },
        {
          "name": "APP_ORIGIN",
          "type": "plain_text"
        },
        {
          "name": "CONSOLE_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "DB",
          "type": "d1",
          "database_id": "bd839609-07d8-4155-ae5c-d7bbcf9f0ade",
          "id": "bd839609-07d8-4155-ae5c-d7bbcf9f0ade"
        },
        {
          "name": "EMAIL_LOGIN_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "FORMATION_DETAILS_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "FORMATION_UPLOAD_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "GOOGLE_LOGIN_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "PASSWORD_RECOVERY_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "PROJECTS_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "REGISTRATION_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "STORE_LINKS_ENABLED",
          "type": "plain_text"
        },
        {
          "name": "WORKSPACE_STORES_ENABLED",
          "type": "plain_text"
        }
      ],
      "observability": null,
      "logpush": false,
      "tail_consumers": []
    },
    {
      "name": "qabs-unified-workspace-staging",
      "created_on": "2026-11-13T23:11:21.324947Z",
      "modified_on": "2026-11-13T23:11:40.084116Z",
      "compatibility_date": "2026-11-13",
      "compatibility_flags": [],
      "usage_model": "standard",
      "handlers": [
        "fetch"
      ],
      "has_assets": false,
      "has_modules": true,
      "routes": [],
      "bindings": [
        {
          "name": "API",
          "type": "service",
          "service": "qabs-stores-acceptance-preview",
          "environment": "production"
        }
      ],
      "observability": null,
      "logpush": false,
      "tail_consumers": []
    },
    {
      "name": "qabs-unified-workspace-staging-v2",
      "created_on": "2026-11-18T03:26:39.32076Z",
      "modified_on": "2026-11-18T03:26:50.263042Z",
      "compatibility_date": "2026-11-13",
      "compatibility_flags": [],
      "usage_model": "standard",
      "handlers": [
        "fetch"
      ],
      "has_assets": false,
      "has_modules": true,
      "routes": [],
      "bindings": [
        {
          "name": "API",
          "type": "service",
          "service": "qabs-stores-acceptance-preview",
          "environment": "production"
        }
      ],
      "observability": null,
      "logpush": false,
      "tail_consumers": []
    }
  ],
  "total_pages": 5,
  "total_workers": 23,
  "redaction": "No variable values, secrets, database contents, KV values, or R2 objects captured. Binding names and resource identifiers only."
}
```
