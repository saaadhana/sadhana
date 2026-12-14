# Maintenance Guide

- **Adding Verified Quotes:** Use the Quote Admin tab (with GAS configured) or edit the `Master_Quotes` sheet directly. Always set `verificationStatus` to `VERIFIED` only after confirming the exact wording and primary source.
- **Schema Upgrades:** Increment `schema_version` in `App_Metadata` if adding new columns to `Daily_Sadhana`. Keep backward compatibility by appending new columns to the right of column `U`.
- **Rotating Admin Access:** Update `ADMIN_EMAILS` in Apps Script **Project Settings → Script Properties** and in `js/config.js`.
