# Project Plan: Automated CV Tailoring Pipeline (n8n)

## 1. Objective
Build a self-hosted, no-code automation pipeline in **n8n** that monitors incoming job postings, evaluates candidate fit against a Master CV using an LLM, tailors the CV content without hallucinating facts, generates a formatted Google Doc/PDF, logs the application in Google Sheets, and notifies the user.

---

## 2. Architecture & Tech Stack
* **Orchestrator:** n8n (Self-hosted via Docker)
* **Trigger Source:** Gmail (Job Alert emails from LinkedIn, Naukri, Indeed) — *extensible to Schedule + Apify/Firecrawl scraper*
* **Storage & Templates:** Google Drive, Google Docs, Google Sheets
* **AI Engine:** Google Gemini API (or OpenAI API) via n8n Basic LLM Chain + Structured Output Parser
* **Notification:** Telegram Bot or Gmail

### High-Level Data Flow
```text
[Gmail Job Alert]
      │
      ▼
[Google Docs: Fetch Master CV]
      │
      ▼
[LLM Chain: Score Fit (0-100) + Tailor Sections (JSON)]
      │
      ▼
[IF Node: match_score >= 70?] ──(False)──► [End / Ignore]
      │
    (True)
      ▼
[Google Drive: Copy CV Template]
      │
      ▼
[Google Docs: Replace {{PLACEHOLDERS}}]
      │
      ▼
[Google Sheets: Append Job Log] ──► [Telegram/Gmail: Send Review Link]
```

---

## 3. Prerequisites & Assets

### A. Local Infrastructure
* Docker & Docker Compose installed.
* Timezone: `Asia/Kolkata`.
* Port: `5678`.

### B. Credentials Required in n8n
1. **Google OAuth2 API** (Scopes: Gmail Read/Send, Google Drive, Google Docs, Google Sheets).
2. **Gemini API Key** (or OpenAI API Key).
3. **Telegram Bot Token & Chat ID** *(optional, if using Telegram for notifications)*.

### C. Google Drive Assets (To be created before running)
1. **Master CV (`Google Doc`)**: Unabridged record of all real experience, projects, skills, education, and metrics.
2. **CV Template (`Google Doc`)**: Clean 1-page ATS-friendly layout containing exact placeholders:
   * `{{SUMMARY}}`
   * `{{SKILLS}}`
   * `{{EXPERIENCE}}`
   * `{{PROJECTS}}`
3. **Job Tracker (`Google Sheet`)**: Sheet with header row:
   * `Date | Company | Role | Match Score | Job Link | Tailored CV Link | Status`

---

## 4. Node-by-Node Workflow Specification

### Node 1: Trigger (`Gmail Trigger`)
* **Event:** Message Received
* **Filters:** Subject contains `"Job Alert"` OR Sender matches configured job boards (`jobalerts-noreply@linkedin.com`, `info@naukri.com`, etc.).
* **Output:** Extracts email body (`text`) and job URLs.

### Node 2: Fetch Source Data (`Google Docs`)
* **Operation:** `Get a Document`
* **Document ID:** `<MASTER_CV_DOC_ID>`
* **Output:** Full text content of the Master CV.

### Node 3: AI Evaluation & Tailoring (`Basic LLM Chain` + `Structured Output Parser`)
* **Model:** Gemini 2.5 Flash / Pro (or GPT-4o-mini / GPT-4o).
* **Prompt Rules:**
  * Compare `Job Description` against `Master CV`.
  * Compute `match_score` (integer `0–100`).
  * Rewrite `summary`, `skills`, `experience`, and `projects` to align with JD keywords.
  * **Strict Anti-Hallucination Guardrail:** Never invent companies, degrees, tools, or metrics not present in the Master CV.
* **Required JSON Output Schema:**
```json
{
  "type": "object",
  "properties": {
    "match_score": { "type": "integer", "minimum": 0, "maximum": 100 },
    "company": { "type": "string" },
    "role": { "type": "string" },
    "job_url": { "type": "string" },
    "summary": { "type": "string" },
    "skills": { "type": "string" },
    "experience": { "type": "string" },
    "projects": { "type": "string" },
    "reasoning": { "type": "string" }
  },
  "required": ["match_score", "company", "role", "summary", "skills", "experience", "projects"]
}
```

### Node 4: Relevance Gate (`IF`)
* **Condition:** `{{ $json.match_score }}` `>=` `70`
* **True Branch:** Proceed to Node 5.
* **False Branch:** Stop execution.

### Node 5: Clone Template (`Google Drive`)
* **Operation:** `Copy File`
* **File ID:** `<CV_TEMPLATE_DOC_ID>`
* **New File Name:** `CV - {{ $json.company }} - {{ $json.role }}`
* **Destination Folder:** `<TAILORED_CVS_FOLDER_ID>`

### Node 6: Inject Tailored Content (`Google Docs`)
* **Operation:** `Update a Document` -> `Replace All Text`
* **Document ID:** `{{ $('Google Drive').item.json.id }}`
* **Replacements:**
  * `{{SUMMARY}}` → `{{ $('Basic LLM Chain').item.json.summary }}`
  * `{{SKILLS}}` → `{{ $('Basic LLM Chain').item.json.skills }}`
  * `{{EXPERIENCE}}` → `{{ $('Basic LLM Chain').item.json.experience }}`
  * `{{PROJECTS}}` → `{{ $('Basic LLM Chain').item.json.projects }}`

### Node 7: Log Application (`Google Sheets`)
* **Operation:** `Append Row`
* **Document ID:** `<JOB_TRACKER_SHEET_ID>`
* **Mapped Columns:**
  * `Date`: `{{ $now.toFormat('yyyy-MM-dd') }}`
  * `Company`: `{{ $('Basic LLM Chain').item.json.company }}`
  * `Role`: `{{ $('Basic LLM Chain').item.json.role }}`
  * `Match Score`: `{{ $('Basic LLM Chain').item.json.match_score }}`
  * `Job Link`: `{{ $('Basic LLM Chain').item.json.job_url }}`
  * `Tailored CV Link`: `https://docs.google.com/document/d/{{ $('Google Drive').item.json.id }}/edit`
  * `Status`: `"Ready for Review"`

### Node 8: Notify User (`Telegram` or `Gmail`)
* **Message:** Send a concise summary with Company, Role, Match Score, Reasoning, and the direct Google Doc link for a 60-second human review before applying.

---

## 5. Implementation Tasks for AI Agent

Execute these tasks in order:

- [ ] **Task 1: Docker Setup**
  - Create a `docker-compose.yml` for `n8nio/n8n` with persistent volume `n8n_data`, port `5678`, and `GENERIC_TIMEZONE=Asia/Kolkata`.
  - Create a `.env.example` documenting required environment variables and placeholder Google Doc/Sheet IDs.
- [ ] **Task 2: Generate Importable n8n Workflow**
  - Generate `workflows/cv-tailor-workflow.json` adhering to n8n's import schema, implementing Nodes 1 through 8 with placeholder credential IDs and document IDs.
- [ ] **Task 3: Create Sample Templates**
  - Generate `templates/master-cv-template.md` (structure for the user to fill out).
  - Generate `templates/ats-cv-template.md` (showing exact placement of `{{SUMMARY}}`, `{{SKILLS}}`, `{{EXPERIENCE}}`, `{{PROJECTS}}`).
- [ ] **Task 4: Setup Guide**
  - Generate `README.md` with step-by-step instructions to start Docker, configure Google Cloud OAuth2 credentials, import `cv-tailor-workflow.json`, and run a test execution.

---

## 6. Verification & Testing Plan
1. **Unit Test Trigger:** Send a sample job description email to Gmail with subject `"Job Alert: Test Role"` and verify Node 1 fires.
2. **Schema Validation:** Confirm Node 3 returns valid JSON matching the schema without markdown wrappers breaking the parser.
3. **Threshold Test:** Test with one high-match JD (`>= 70`) and one low-match JD (`< 70`) to verify the `IF` node routes correctly.
4. **End-to-End Check:** Verify the generated Google Doc has zero leftover `{{PLACEHOLDERS}}`, contains no hallucinated skills, and is logged in Google Sheets with a working URL.