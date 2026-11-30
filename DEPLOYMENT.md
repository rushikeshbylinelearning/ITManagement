# Deployment Guide - Byline IT Management System

## Table of Contents
- [Overview](#overview)
- [Prerequisites](#prerequisites)
- [Server Setup](#server-setup)
- [Deployment Methods](#deployment-methods)
- [GitHub Actions CI/CD](#github-actions-cicd)
- [Manual Deployment](#manual-deployment)
- [Rollback Procedures](#rollback-procedures)
- [Monitoring](#monitoring)
- [Troubleshooting](#troubleshooting)

---

## Overview

This guide covers deployment of the Byline IT Management System to A2 Hosting.

**Production URL:** https://itmanagement.bylinelms.com/

**Architecture:**
- **Frontend:** React SPA built with Vite (served as static files)
- **Backend:** Node.js/Express API (managed by PM2)
- **Database:** MongoDB
- **Process Manager:** PM2

---

## Prerequisites

### Local Development Machine
- Node.js 18.x or higher
- npm 9.x or higher
- Git
- SSH client (OpenSSH or PuTTY)
- tar utility (built-in on Linux/Mac, Windows 10 1803+)

### A2 Hosting Server
- SSH access configured
- Node.js 18.x or higher installed
- PM2 installed globally (`npm install -g pm2`)
- MongoDB connection configured
- Required directories created (see Server Setup)

### Required Credentials
- SSH private key or password for server access
- MongoDB connection string
- Environment variables configured on server

---

## Server Setup

### Initial Server Configuration

1. **Connect to Server via SSH:**
   ```bash
   ssh bylinelm@itmanagement.bylinelms.com
   ```

2. **Create Required Directories:**
   ```bash
   mkdir -p /home/bylinelm/itmanagement.bylinelms.com/backend/logs
   mkdir -p /home/bylinelm/itmanagement.bylinelms.com/frontend
   mkdir -p /home/bylinelm/backups
   ```

3. **Install PM2 (if not already installed):**
   ```bash
   npm install -g pm2
   pm2 startup
   # Follow the instructions provided by the startup command
   ```

4. **Configure Environment Variables:**
   Create `/home/bylinelm/itmanagement.bylinelms.com/backend/.env`:
   ```env
   NODE_ENV=production
   PORT=5001
   
   # MongoDB Configuration
   MONGODB_URI=your_mongodb_connection_string
   
   # JWT Configuration
   JWT_SECRET=your_jwt_secret_key
   JWT_EXPIRES_IN=7d
   
   # CORS Configuration
   CORS_ORIGIN=https://itmanagement.bylinelms.com
   
   # SSO Configuration (if applicable)
   SSO_ISSUER_BASE_URL=your_sso_issuer
   SSO_CLIENT_ID=your_client_id
   SSO_CLIENT_SECRET=your_client_secret
   
   # File Upload Configuration
   MAX_FILE_SIZE=5242880
   UPLOAD_PATH=./uploads
   ```

5. **Set Proper Permissions:**
   ```bash
   chmod -R 755 /home/bylinelm/itmanagement.bylinelms.com
   chmod 600 /home/bylinelm/itmanagement.bylinelms.com/backend/.env
   ```

---

## Deployment Methods

### Method 1: GitHub Actions (Automated CI/CD)

**Best for:** Production deployments with automated testing and continuous delivery.

The GitHub Actions workflow automatically:
- Builds the frontend
- Packages the application
- Creates a backup of the current deployment
- Deploys to the server
- Restarts PM2
- Verifies the deployment
- Cleans up old backups

**Trigger Deployment:**
- Automatic: Push to `main` or `production` branch
- Manual: Go to Actions tab → Select "Deploy to A2 Hosting" → Run workflow

**Setup Required:**
1. Add SSH private key to GitHub Secrets:
   - Go to repository Settings → Secrets and variables → Actions
   - Add new secret: `SSH_PRIVATE_KEY`
   - Paste your SSH private key

2. The workflow will run automatically on push to main/production branches.

### Method 2: PowerShell Script (Windows)

**Best for:** Windows developers deploying from local machines.

```powershell
# Full deployment
.\deploy.ps1 -Action deploy

# Check status
.\deploy.ps1 -Action status

# View logs
.\deploy.ps1 -Action logs

# Restart application
.\deploy.ps1 -Action restart

# Verify deployment
.\deploy.ps1 -Action verify

# Rollback to previous version
.\deploy.ps1 -Action rollback
```

### Method 3: Bash Script (Linux/Mac)

**Best for:** Linux/Mac developers or CI/CD pipelines.

```bash
# Make script executable
chmod +x deploy.sh

# Full deployment
./deploy.sh deploy

# Check status
./deploy.sh status

# View logs
./deploy.sh logs

# Restart application
./deploy.sh restart

# Verify deployment
./deploy.sh verify

# Rollback to previous version
./deploy.sh rollback
```

---

## GitHub Actions CI/CD

### Workflow Configuration

The workflow file is located at `.github/workflows/deploy.yml`.

### Workflow Steps

1. **Build Phase:**
   - Checkout code
   - Setup Node.js
   - Install dependencies
   - Build frontend
   - Verify build output

2. **Package Phase:**
   - Create deployment package
   - Exclude development files
   - Create compressed archive

3. **Deploy Phase:**
   - Setup SSH connection
   - Create backup on server
   - Upload deployment package
   - Extract files on server
   - Install production dependencies

4. **Restart Phase:**
   - Restart PM2 application
   - Save PM2 configuration

5. **Verify Phase:**
   - Check PM2 status
   - Verify frontend files
   - Display application logs

6. **Cleanup Phase:**
   - Remove old backups (keep last 5)
   - Clean up temporary files

### Monitoring Workflow

View deployment progress:
1. Go to GitHub repository
2. Click "Actions" tab
3. Select the running workflow
4. Monitor each step's output

### Rollback via GitHub Actions

If deployment fails, the workflow automatically triggers a rollback job to restore the previous version.

---

## Manual Deployment

If automation is not available, follow these steps:

### Step 1: Build Frontend Locally

```bash
cd frontend
npm install
npm run build
```

### Step 2: Create Deployment Package

```bash
# Create temporary directory
mkdir deploy_temp

# Copy backend (excluding node_modules)
rsync -av --exclude='node_modules' --exclude='logs/*.log' --exclude='.env' \
  backend/ deploy_temp/backend/

# Copy frontend build
cp -r frontend/dist deploy_temp/frontend

# Copy configuration files
cp ecosystem.config.js deploy_temp/
cp package.json deploy_temp/
cp backend/package.json deploy_temp/backend/

# Create archive
tar -czf deploy.tar.gz -C deploy_temp .

# Cleanup
rm -rf deploy_temp
```

### Step 3: Upload to Server

```bash
scp deploy.tar.gz bylinelm@itmanagement.bylinelms.com:/tmp/
```

### Step 4: Deploy on Server

```bash
ssh bylinelm@itmanagement.bylinelms.com

# Create backup
BACKUP_DIR="/home/bylinelm/backups/backup_$(date +%Y%m%d_%H%M%S)"
mkdir -p "$BACKUP_DIR"
rsync -av --exclude='node_modules' \
  /home/bylinelm/itmanagement.bylinelms.com/backend "$BACKUP_DIR/"
cp -r /home/bylinelm/itmanagement.bylinelms.com/frontend "$BACKUP_DIR/"

# Extract deployment
cd /home/bylinelm/itmanagement.bylinelms.com
tar -xzf /tmp/deploy.tar.gz

# Install dependencies
cd backend
npm install --production

# Restart PM2
cd /home/bylinelm/itmanagement.bylinelms.com
pm2 restart it-management-backend
pm2 save

# Cleanup
rm /tmp/deploy.tar.gz

# Verify
pm2 list
pm2 logs it-management-backend --lines 20
```

---

## Rollback Procedures

### Automatic Rollback (Using Scripts)

**PowerShell:**
```powershell
.\deploy.ps1 -Action rollback
```

**Bash:**
```bash
./deploy.sh rollback
```

### Manual Rollback

```bash
ssh bylinelm@itmanagement.bylinelms.com

# Find latest backup
LATEST_BACKUP=$(ls -t /home/bylinelm/backups | head -1)
echo "Rolling back to: $LATEST_BACKUP"

# Stop application
pm2 stop it-management-backend

# Restore files
rsync -av "/home/bylinelm/backups/$LATEST_BACKUP/backend/" \
  /home/bylinelm/itmanagement.bylinelms.com/backend/
rsync -av "/home/bylinelm/backups/$LATEST_BACKUP/frontend/" \
  /home/bylinelm/itmanagement.bylinelms.com/frontend/

# Restart application
cd /home/bylinelm/itmanagement.bylinelms.com
pm2 restart it-management-backend

# Verify
pm2 logs it-management-backend --lines 50
```

---

## Monitoring

### Check Application Status

```bash
# Via script
./deploy.sh status

# Or directly via SSH
ssh bylinelm@itmanagement.bylinelms.com "pm2 list"
```

### View Application Logs

```bash
# Via script
./deploy.sh logs

# Or directly via SSH
ssh bylinelm@itmanagement.bylinelms.com "pm2 logs it-management-backend"

# View specific log files
ssh bylinelm@itmanagement.bylinelms.com "tail -f /home/bylinelm/itmanagement.bylinelms.com/backend/logs/it-management-backend-error.log"
```

### Monitor PM2 Process

```bash
ssh bylinelm@itmanagement.bylinelms.com

# List all processes
pm2 list

# Detailed process info
pm2 info it-management-backend

# Monitor in real-time
pm2 monit

# View process metrics
pm2 show it-management-backend
```

---

## Troubleshooting

### Frontend Not Loading

**Symptoms:** Blank page or 404 errors

**Solutions:**
1. Verify frontend files exist:
   ```bash
   ssh bylinelm@itmanagement.bylinelms.com "ls -la /home/bylinelm/itmanagement.bylinelms.com/frontend"
   ```

2. Check web server configuration pointing to frontend directory

3. Verify build completed successfully:
   ```bash
   ls -la frontend/dist
   ```

### Backend Not Responding

**Symptoms:** API calls failing, 502/503 errors

**Solutions:**
1. Check PM2 status:
   ```bash
   ssh bylinelm@itmanagement.bylinelms.com "pm2 list"
   ```

2. Restart backend:
   ```bash
   ./deploy.sh restart
   ```

3. Check error logs:
   ```bash
   ssh bylinelm@itmanagement.bylinelms.com "pm2 logs it-management-backend --err --lines 100"
   ```

4. Verify environment variables:
   ```bash
   ssh bylinelm@itmanagement.bylinelms.com "cat /home/bylinelm/itmanagement.bylinelms.com/backend/.env"
   ```

### Database Connection Issues

**Symptoms:** Backend starts but API calls fail

**Solutions:**
1. Verify MongoDB connection string in `.env`
2. Test MongoDB connectivity:
   ```bash
   ssh bylinelm@itmanagement.bylinelms.com
   cd /home/bylinelm/itmanagement.bylinelms.com/backend
   node -e "const mongoose = require('mongoose'); mongoose.connect(process.env.MONGODB_URI).then(() => console.log('Connected')).catch(err => console.error(err));"
   ```

### PM2 Not Starting

**Symptoms:** `pm2 start` fails or process crashes immediately

**Solutions:**
1. Check Node.js version:
   ```bash
   ssh bylinelm@itmanagement.bylinelms.com "node -v"
   ```
   Should be 18.x or higher

2. Verify server.js exists:
   ```bash
   ssh bylinelm@itmanagement.bylinelms.com "ls -la /home/bylinelm/itmanagement.bylinelms.com/backend/server.js"
   ```

3. Check for syntax errors:
   ```bash
   ssh bylinelm@itmanagement.bylinelms.com "cd /home/bylinelm/itmanagement.bylinelms.com/backend && node -c server.js"
   ```

### Deployment Script Fails

**Symptoms:** Script exits with errors

**Solutions:**
1. Verify SSH access:
   ```bash
   ssh bylinelm@itmanagement.bylinelms.com "echo 'Connected'"
   ```

2. Check disk space on server:
   ```bash
   ssh bylinelm@itmanagement.bylinelms.com "df -h"
   ```

3. Ensure tar utility is available:
   ```bash
   tar --version
   ```

### GitHub Actions Fails

**Symptoms:** Workflow fails in GitHub Actions

**Solutions:**
1. Verify SSH_PRIVATE_KEY secret is set correctly
2. Check workflow logs for specific error
3. Ensure server allows connections from GitHub Actions IPs
4. Verify Node.js version matches requirements

---

## Best Practices

1. **Always test locally before deploying:**
   ```bash
   cd frontend && npm run build
   cd ../backend && npm start
   ```

2. **Monitor deployment logs:**
   - Watch GitHub Actions output
   - Check PM2 logs after deployment

3. **Keep backups:**
   - Automated backups are created before each deployment
   - Last 5 backups are retained automatically

4. **Use environment-specific configurations:**
   - Never commit `.env` files
   - Maintain separate configurations for development/production

5. **Test rollback procedures:**
   - Periodically test rollback to ensure it works

6. **Monitor application health:**
   - Check PM2 status regularly
   - Monitor error logs
   - Set up uptime monitoring (e.g., UptimeRobot)

---

## Quick Reference

### Common Commands

| Action | PowerShell | Bash |
|--------|-----------|------|
| Deploy | `.\deploy.ps1 -Action deploy` | `./deploy.sh deploy` |
| Status | `.\deploy.ps1 -Action status` | `./deploy.sh status` |
| Logs | `.\deploy.ps1 -Action logs` | `./deploy.sh logs` |
| Restart | `.\deploy.ps1 -Action restart` | `./deploy.sh restart` |
| Rollback | `.\deploy.ps1 -Action rollback` | `./deploy.sh rollback` |
| Verify | `.\deploy.ps1 -Action verify` | `./deploy.sh verify` |

### Server Paths

- Application Root: `/home/bylinelm/itmanagement.bylinelms.com`
- Backend: `/home/bylinelm/itmanagement.bylinelms.com/backend`
- Frontend: `/home/bylinelm/itmanagement.bylinelms.com/frontend`
- Backups: `/home/bylinelm/backups`
- Logs: `/home/bylinelm/itmanagement.bylinelms.com/backend/logs`

### Support

For issues or questions:
1. Check this documentation
2. Review application logs
3. Contact system administrator

---

**Last Updated:** November 2026
