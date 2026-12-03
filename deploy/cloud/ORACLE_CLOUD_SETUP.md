# 24/7 Cloud Deployment Guide (Oracle Cloud Always Free VM)

Deploy your CV automation pipeline to run **24/7 continuously** for **$0/month** with automatic **HTTPS** (required by Google OAuth2).

---

## Step 1: Create an Oracle Cloud Always Free VM
1. Sign up / sign in at [Oracle Cloud Free Tier](https://www.oracle.com/cloud/free/).
2. Go to **Compute → Instances → Create Instance**:
   - **Image:** Ubuntu 24.04 (or 22.04) Minimal
   - **Shape:** `VM.Standard.A1.Flex` (Ampere ARM — Always Free, e.g. 1 OCPU / 6 GB RAM) **or** `VM.Standard.E2.1.Micro` (Always Free)
   - **Networking:** Assign a **Public IPv4 address** and download your SSH private key.
3. **Open Ports 80 & 443 in Oracle VCN:**
   - Open your instance's **Subnet → Security List → Add Ingress Rules**:
     - Source CIDR `0.0.0.0/0`, TCP Destination Port `80`
     - Source CIDR `0.0.0.0/0`, TCP Destination Port `443`

---

## Step 2: Clone & Run the Setup Script on the VM
SSH into your Ubuntu VM and run:

```bash
git clone https://github.com/thyagarajsalome/n8n-Automoate-CV.git
cd n8n-Automoate-CV
bash deploy/cloud/setup-oracle-vm.sh
```

What this script does automatically:
- Installs Docker & Docker Compose
- Opens Ubuntu OS firewall ports `80` and `443`
- Uses free `sslip.io` DNS (`<YOUR_VM_IP>.sslip.io`) + **Caddy** for automatic Let's Encrypt **HTTPS**
- Starts `n8n` 24/7 (`restart: unless-stopped`) with `Asia/Kolkata` timezone
- Imports both `Automated CV Tailoring Pipeline` and `Remote Job Search & CV Matcher`

*(Optional: If you own a custom domain pointed to your VM IP, run `bash deploy/cloud/setup-oracle-vm.sh n8n.yourdomain.com` instead.)*

---

## Step 3: Add the Cloud Redirect URI in Google Cloud Console
1. Open [Google Cloud Console → Clients](https://console.cloud.google.com/auth/clients) (`n8n-cv-tailor`).
2. Open your **`n8n Local`** OAuth client (or create a new Web Client).
3. Under **Authorized redirect URIs**, click **+ Add URI** and add the HTTPS callback URL printed by the script:
   ```text
   https://<YOUR_VM_IP>.sslip.io/rest/oauth2-credential/callback
   ```
4. Save.

---

## Step 4: Connect Credentials & Go Live
1. Open **`https://<YOUR_VM_IP>.sslip.io`** in your browser and create your n8n owner account.
2. Under **Credentials**, connect:
   - `Google Gmail OAuth2` (`thyagarajsalome@gmail.com`)
   - `Google Gmail OAuth2 (thyagaraja1983)` (`thyagaraja1983@gmail.com`)
   - `Google Drive OAuth2`, `Google Docs OAuth2`, `Google Sheets OAuth2`
   - `Google Gemini API`
3. Open both imported workflows, verify the credential dropdowns on each node, test once, and click **Publish**.
4. **Important:** Stop your local PC `Start-n8n.bat` window so only the 24/7 cloud instance polls your Gmail inboxes.
