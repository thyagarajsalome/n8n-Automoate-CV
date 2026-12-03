# Automated CV Tailoring Pipeline (n8n)

A self-hosted **n8n** workflow that monitors Gmail for incoming job alert emails, scores candidate fit against your **Master CV** using Google Gemini, tailors your CV sections without hallucinating facts, generates a formatted Google Doc from an ATS-friendly template, logs the application in Google Sheets, and notifies you for a quick 60-second review.

---

## Project Structure

```text
.
├── docker-compose.yml              # Self-hosted n8n service (port 5678, Asia/Kolkata)
├── .env.example                    # Environment variables & Google asset ID checklist
├── workflows/
│   ├── cv-tailor-workflow.json         # Gmail Job Alert -> Dual-CV PDF Matcher
│   └── remote-job-search-workflow.json # 6h Scheduled Remotive + Himalayas Remote Job Search
├── templates/
│   ├── master-cv-template.md       # Unified Master CV (Full-Stack + 3D Design)
│   └── ats-cv-template.md          # 1-page ATS CV template with {{PLACEHOLDERS}}
├── tracker/
│   ├── track.mjs                   # Local Dual-CV application tracker CLI
│   ├── records.json                # Local JSON tracking ledger
│   └── job-tracker.csv             # Google Sheets-compatible CSV export
├── deploy/cloud/
│   ├── docker-compose.cloud.yml    # 24/7 Caddy HTTPS + n8n Compose stack
│   ├── Caddyfile                   # Automatic TLS reverse proxy config
│   ├── setup-oracle-vm.sh          # One-command Oracle Always Free VM setup
│   └── ORACLE_CLOUD_SETUP.md       # Step-by-step 24/7 Oracle Cloud guide
└── README.md                       # Setup & verification guide
```

---

## Step 1: Start n8n with Docker

1. **Prerequisites:** Install [Docker](https://docs.docker.com/get-docker/) and Docker Compose.
2. **Create your `.env` file:**
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and set a strong `N8N_ENCRYPTION_KEY` (e.g., output of `openssl rand -hex 32`).
3. **Start n8n:**
   ```bash
   docker compose up -d
   ```
4. Open **`http://localhost:5678`** in your browser and complete the initial n8n owner account setup.

---

## Step 2: Prepare Google Drive, Docs & Sheets Assets

Create the following assets in Google Drive and note their IDs from each URL:

1. **Master CV (`Google Doc`)**
   - Create a Google Doc named `Master CV`.
   - Paste and fill out [`templates/master-cv-template.md`](templates/master-cv-template.md) with your real, unabridged experience, projects, skills, education, and metrics.
   - Copy the Document ID from `https://docs.google.com/document/d/<MASTER_CV_DOC_ID>/edit`.

2. **CV Template (`Google Doc`)**
   - Create a clean 1-page ATS-friendly Google Doc named `CV Template` using [`templates/ats-cv-template.md`](templates/ats-cv-template.md).
   - Ensure these **exact** uppercase placeholders exist in the document:
     - `{{SUMMARY}}`
     - `{{SKILLS}}`
     - `{{EXPERIENCE}}`
     - `{{PROJECTS}}`
   - Copy the Document ID (`<CV_TEMPLATE_DOC_ID>`).

3. **Tailored CVs Folder (`Google Drive Folder`)**
   - Create a folder (e.g., `Tailored CVs`) and copy its Folder ID from `https://drive.google.com/drive/folders/<TAILORED_CVS_FOLDER_ID>`.

4. **Job Tracker (`Google Sheet`)**
   - Create (or open) your Google Sheet `Job Tracker` (`1FouwpveLL9_5nM7JJh6YCP7BJkY2vkbaRBXofnldaN0`) with the exact header row in `Sheet1` (Row 1), or import [`tracker/job-tracker.csv`](tracker/job-tracker.csv) directly via **File → Import**:
     ```text
     Date | CV Track | Company | Role | Location | Work Mode | Match Score | Job Link | Tailored CV Link | Status | Notes
     ```
   - Copy the Spreadsheet ID from `https://docs.google.com/spreadsheets/d/<JOB_TRACKER_SHEET_ID>/edit`.

---

## Step 3: Configure Google Cloud OAuth2 & API Credentials

### A. Google Cloud Project & OAuth2
1. Go to the [Google Cloud Console](https://console.cloud.google.com/) and create (or select) a project.
2. Enable the following APIs under **APIs & Services → Library**:
   - **Gmail API**
   - **Google Drive API**
   - **Google Docs API**
   - **Google Sheets API**
3. Configure **OAuth consent screen**:
   - Choose **External** (or Internal if using Google Workspace).
   - Add your Google account under **Test users** while the app is in Testing mode.
   - Add scopes for Gmail (read), Drive, Docs, and Sheets.
4. Create **Credentials → OAuth client ID → Web application**:
   - Under **Authorized redirect URIs**, add:
     ```text
     http://localhost:5678/rest/oauth2-credential/callback
     ```
   - Save the **Client ID** and **Client Secret**.

### B. Add Credentials inside n8n
Open **`http://localhost:5678` → Credentials → Add Credential** and configure:
1. **Google Gmail OAuth2 API** (using Client ID & Secret, click *Sign in with Google*)
2. **Google Drive OAuth2 API**
3. **Google Docs OAuth2 API**
4. **Google Sheets OAuth2 API**
5. **Google Gemini (PaLM) Api**: Enter your Gemini API key from [Google AI Studio](https://aistudio.google.com/).
6. **Telegram API** *(optional)*: Create a bot via `@BotFather` in Telegram to get the Bot Token, and obtain your numeric `<TELEGRAM_CHAT_ID>` (e.g., via `@userinfobot` or `getUpdates`).
   > *Prefer Gmail instead of Telegram?* Replace **Node 8 (`Notify User`)** in the n8n canvas with a **Gmail → Send a Message** node using the same fields.

---

## Step 4: Import & Configure the Workflow

1. In n8n, open **Workflows → Import from File** and select [`workflows/cv-tailor-workflow.json`](workflows/cv-tailor-workflow.json).
2. Attach your saved credentials to each node:
   - `Gmail Trigger` → Google Gmail OAuth2
   - `Fetch Master CV` & `Inject Tailored Content` → Google Docs OAuth2
   - `Google Gemini Chat Model` → Google Gemini API
   - `Google Drive` → Google Drive OAuth2
   - `Log Application` → Google Sheets OAuth2
   - `Notify User` → Telegram Bot
3. Replace the placeholder IDs inside the node parameters:
   - `Fetch Master CV`: `<MASTER_CV_DOC_ID>`
   - `Google Drive`: `<CV_TEMPLATE_DOC_ID>` and `<TAILORED_CVS_FOLDER_ID>`
   - `Log Application`: `<JOB_TRACKER_SHEET_ID>`
   - `Notify User`: `<TELEGRAM_CHAT_ID>`
4. Save the workflow and toggle it **Active** when ready for automated polling.

---

## Step 5: Verification & Testing Plan

Run these checks before activating the workflow in production:

1. **Unit Test Trigger:**
   - Send a sample job description email to your Gmail with subject `Job Alert: Test Role`.
   - Click **Test workflow** (or **Fetch Test Event** on `Gmail Trigger`) and confirm Node 1 captures the email `subject` and `text`.
2. **Schema & Gate Validation:**
   - Inspect the output of `Basic LLM Chain` and confirm `Structured Output Parser` produces valid JSON containing `match_score`, `is_legitimate`, `risk_flags`, `location`, `work_mode`, `matches_target_region`, `cv_track`, `company`, `role`, `job_url`, `summary`, `skills`, `experience`, `projects`, and `reasoning`.
3. **Threshold, Legitimacy & Region Test:**
   - Test with a legitimate matching JD (`match_score >= 60`, `is_legitimate = true`, `matches_target_region = true`, e.g., Dubai/UAE, GCC, Bangalore, Hybrid, or Remote) and verify `IF` routes to the True branch.
   - Test with a low-match JD (`< 60`), a scam/fake JD (`is_legitimate = false`), or an out-of-region on-site JD (`matches_target_region = false`) and verify `IF` routes to `Ignore Low Match`.
4. **End-to-End Check:**
   - Open the newly created Google Doc in your `Tailored CVs` folder and verify:
     - Zero leftover `{{PLACEHOLDERS}}` (`{{SUMMARY}}`, `{{SKILLS}}`, `{{EXPERIENCE}}`, `{{PROJECTS}}`).
     - No hallucinated companies, degrees, tools, or metrics.
   - Verify a new row was appended to your `Job Tracker` Google Sheet with `Status = Ready for Review` and a working `Tailored CV Link`.
   - Confirm you received the Telegram (or Gmail) notification.

---

## Step 6: Local Dual-CV Tracking CLI (`Full Stack Web Developer` & `3D Designer`)

Use [`tracker/track.mjs`](tracker/track.mjs) to log manual applications, track interview progress, compare stats across both CVs, and export a Google Sheets-ready CSV (`tracker/job-tracker.csv`):

```powershell
# Log a Full Stack Web Developer application (e.g. Bangalore Hybrid or Remote)
node tracker/track.mjs add --cv fullstack --company "Acme Corp" --role "Full Stack Engineer" --location "Bangalore" --mode "Hybrid" --score 88 --url "https://example.com/job/1" --status "Applied" --notes "Sent Full Stack PDF"

# Log a 3D Designer application (e.g. Dubai / UAE)
node tracker/track.mjs add --cv 3d --company "Studio XYZ" --role "Senior 3D Visualizer" --location "Dubai, UAE" --mode "On-site" --score 92 --url "https://example.com/job/2" --status "Applied" --notes "Sent 3D Designer PDF"

# List applications (all or filtered by CV track / location)
node tracker/track.mjs list
node tracker/track.mjs list --cv fullstack
node tracker/track.mjs list --cv 3d
node tracker/track.mjs list --location "Dubai"

# Update application status as you progress
node tracker/track.mjs update --id 1 --status "Interview" --notes "Tech screen scheduled"

# View side-by-side response/interview stats for both CVs
node tracker/track.mjs stats

# Re-export tracker/job-tracker.csv for Google Sheets import
node tracker/track.mjs export-csv
```
