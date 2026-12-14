# Architecture & Data Ownership Model

## 1. Account & Data Isolation

SADHANA enforces strict per-devotee data separation:

- **Devotee A** $\rightarrow$ Google OAuth (`drive.file`) $\rightarrow$ `SADHANA - My Devotional Journal` in **Devotee A's Google Drive**.
- **Devotee B** $\rightarrow$ Google OAuth (`drive.file`) $\rightarrow$ `SADHANA - My Devotional Journal` in **Devotee B's Google Drive**.

The frontend communicates directly with `www.googleapis.com/drive/v3` and `sheets.googleapis.com/v4` using the authenticated devotee's short-lived OAuth Bearer token. No central server or developer Drive ever receives personal sadhana entries.

## 2. Personal Spreadsheet Schema

1. **`Profile_Settings`**: `display_name`, `email`, `google_sub`, `timezone`, `japa_target`, `hearing_target_min`, `reading_target_min`, `service_target_min`, `created_at`, `updated_at`.
2. **`Daily_Sadhana`**: `date_ist` (`YYYY-MM-DD`, unique key), `japa_rounds`, `japa_target`, `hearing_min`, `hearing_subject`, `hearing_notes`, `reading_min`, `reading_book`, `reading_chapters`, `reading_notes`, `service_type`, `service_min`, `service_desc`, `arati_attended`, `arati_type`, `arati_notes`, `deity_activities`, `deity_completed`, `deity_notes`, `daily_score_pct`, `updated_at`.
3. **`App_Metadata`**: `schema_version`, `app_id`.

## 3. Shared Master Quote Library

The Daily Wisdom quotation library is stored separately in an admin-managed Google Sheet and exposed via `gas/Code.gs`. It contains **only** quotations, source references, themes, reflections, and verification statuses—never user data.
