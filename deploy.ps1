###############################################################################
# PowerShell Deployment Script for A2 Hosting (Windows)
# Application: Byline IT Management System
# URL: https://itmanagement.bylinelms.com/
###############################################################################

param(
    [Parameter(Mandatory=$false)]
    [ValidateSet('deploy', 'rollback', 'logs', 'status', 'restart', 'verify')]
    [string]$Action = 'deploy',
    
    [Parameter(Mandatory=$false)]
    [string]$ServerUser = 'bylinelm',
    
    [Parameter(Mandatory=$false)]
    [string]$ServerHost = 'itmanagement.bylinelms.com',
    
    [Parameter(Mandatory=$false)]
    [string]$ServerPath = '/home/bylinelm/itmanagement.bylinelms.com'
)

# Configuration
$PM2_APP_NAME = "it-management-backend"
$BACKUP_PATH = "/home/bylinelm/backups"

# Colors for output
function Write-ColorOutput {
    param(
        [string]$Message,
        [string]$Type = 'Info'
    )
    
    switch ($Type) {
        'Info'    { Write-Host "[INFO] $Message" -ForegroundColor Cyan }
        'Success' { Write-Host "[SUCCESS] $Message" -ForegroundColor Green }
        'Warning' { Write-Host "[WARNING] $Message" -ForegroundColor Yellow }
        'Error'   { Write-Host "[ERROR] $Message" -ForegroundColor Red }
    }
}

# Function to check SSH connection
function Test-SSHConnection {
    Write-ColorOutput "Checking SSH connection to $ServerUser@$ServerHost..." 'Info'
    
    try {
        $result = ssh -o BatchMode=yes -o ConnectTimeout=5 "$ServerUser@$ServerHost" "echo 'Connected'" 2>&1
        
        if ($result -match "Connected") {
            Write-ColorOutput "SSH connection successful" 'Success'
            return $true
        } else {
            Write-ColorOutput "SSH connection failed. Please check your credentials." 'Error'
            return $false
        }
    } catch {
        Write-ColorOutput "SSH connection failed: $_" 'Error'
        return $false
    }
}

# Function to build frontend
function Build-Frontend {
    Write-ColorOutput "Building frontend application..." 'Info'
    
    Push-Location frontend
    
    try {
        if (-not (Test-Path "node_modules")) {
            Write-ColorOutput "Installing frontend dependencies..." 'Info'
            npm install
            if ($LASTEXITCODE -ne 0) { throw "npm install failed" }
        }
        
        Write-ColorOutput "Running frontend build..." 'Info'
        npm run build
        if ($LASTEXITCODE -ne 0) { throw "npm run build failed" }
        
        if (-not (Test-Path "dist")) {
            throw "Frontend build failed - dist directory not found"
        }
        
        Write-ColorOutput "Frontend build completed" 'Success'
    }
    catch {
        Write-ColorOutput "Frontend build failed: $_" 'Error'
        Pop-Location
        exit 1
    }
    finally {
        Pop-Location
    }
}

# Function to create deployment archive
function New-DeploymentArchive {
    Write-ColorOutput "Creating deployment archive..." 'Info'
    
    $timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
    $archiveName = "deploy_$timestamp.tar.gz"
    $tempDir = ".deploy_temp"
    
    try {
        # Create temp directory
        if (Test-Path $tempDir) {
            Remove-Item -Recurse -Force $tempDir
        }
        New-Item -ItemType Directory -Path $tempDir | Out-Null
        
        # Copy backend files (excluding node_modules and logs)
        Write-ColorOutput "Packaging backend files..." 'Info'
        $backendDest = Join-Path $tempDir "backend"
        New-Item -ItemType Directory -Path $backendDest | Out-Null
        
        Get-ChildItem -Path "backend" -Recurse | Where-Object {
            $_.FullName -notmatch 'node_modules' -and
            $_.FullName -notmatch '\.log$' -and
            $_.Name -ne '.env'
        } | ForEach-Object {
            $dest = $_.FullName -replace [regex]::Escape("backend"), $backendDest
            $destDir = Split-Path -Parent $dest
            
            if (-not (Test-Path $destDir)) {
                New-Item -ItemType Directory -Path $destDir -Force | Out-Null
            }
            
            if (-not $_.PSIsContainer) {
                Copy-Item $_.FullName -Destination $dest -Force
            }
        }
        
        # Copy frontend build
        Write-ColorOutput "Packaging frontend build..." 'Info'
        Copy-Item -Path "frontend\dist" -Destination "$tempDir\frontend" -Recurse -Force
        
        # Copy configuration files
        Copy-Item -Path "ecosystem.config.js" -Destination $tempDir -Force
        Copy-Item -Path "package.json" -Destination $tempDir -Force
        Copy-Item -Path "backend\package.json" -Destination "$tempDir\backend\" -Force
        
        # Create tar.gz archive using tar command (requires Windows 10 1803+ or WSL)
        Write-ColorOutput "Creating archive..." 'Info'
        tar -czf $archiveName -C $tempDir .
        
        if ($LASTEXITCODE -ne 0) {
            throw "Failed to create archive"
        }
        
        # Cleanup
        Remove-Item -Recurse -Force $tempDir
        
        $archiveSize = (Get-Item $archiveName).Length / 1MB
        Write-ColorOutput "Deployment archive created: $archiveName ($([math]::Round($archiveSize, 2)) MB)" 'Success'
        
        return $archiveName
    }
    catch {
        Write-ColorOutput "Failed to create deployment archive: $_" 'Error'
        if (Test-Path $tempDir) {
            Remove-Item -Recurse -Force $tempDir
        }
        exit 1
    }
}

# Function to deploy to server
function Deploy-ToServer {
    param([string]$ArchiveName)
    
    Write-ColorOutput "Deploying to A2 Hosting server..." 'Info'
    
    # Create backup on server
    Write-ColorOutput "Creating backup of current deployment..." 'Info'
    $backupScript = @"
BACKUP_DIR="${BACKUP_PATH}/backup_`$(date +%Y%m%d_%H%M%S)"
mkdir -p "`$BACKUP_DIR"

if [ -d "${ServerPath}/backend" ]; then
    rsync -av --exclude='node_modules' --exclude='logs/*.log' \
        ${ServerPath}/backend "`$BACKUP_DIR/"
    
    if [ -d "${ServerPath}/frontend" ]; then
        cp -r ${ServerPath}/frontend "`$BACKUP_DIR/"
    fi
    
    echo "Backup created at: `$BACKUP_DIR"
else
    echo "No existing deployment to backup"
fi
"@
    
    ssh "$ServerUser@$ServerHost" $backupScript
    
    # Upload archive
    Write-ColorOutput "Uploading deployment archive..." 'Info'
    scp $ArchiveName "${ServerUser}@${ServerHost}:/tmp/"
    
    if ($LASTEXITCODE -ne 0) {
        Write-ColorOutput "Failed to upload archive" 'Error'
        exit 1
    }
    
    # Extract and deploy
    Write-ColorOutput "Extracting and deploying files on server..." 'Info'
    $deployScript = @"
set -e

mkdir -p ${ServerPath}/backend/logs
mkdir -p ${ServerPath}/frontend

cd ${ServerPath}
tar -xzf /tmp/${ArchiveName}

echo "Installing backend dependencies..."
cd ${ServerPath}/backend
npm install --production

chmod -R 755 ${ServerPath}

rm /tmp/${ArchiveName}

echo "Deployment files extracted successfully"
"@
    
    ssh "$ServerUser@$ServerHost" $deployScript
    
    if ($LASTEXITCODE -ne 0) {
        Write-ColorOutput "Deployment failed" 'Error'
        exit 1
    }
    
    Write-ColorOutput "Files deployed to server" 'Success'
}

# Function to restart application
function Restart-Application {
    Write-ColorOutput "Restarting application with PM2..." 'Info'
    
    $restartScript = @"
set -e
cd ${ServerPath}

if pm2 list | grep -q "$PM2_APP_NAME"; then
    echo "Restarting existing PM2 process..."
    pm2 restart $PM2_APP_NAME --update-env
else
    echo "Starting new PM2 process..."
    pm2 start ecosystem.config.js --env production
fi

pm2 save

pm2 list
"@
    
    ssh "$ServerUser@$ServerHost" $restartScript
    
    if ($LASTEXITCODE -eq 0) {
        Write-ColorOutput "Application restarted successfully" 'Success'
    } else {
        Write-ColorOutput "Failed to restart application" 'Error'
        exit 1
    }
}

# Function to verify deployment
function Test-Deployment {
    Write-ColorOutput "Verifying deployment..." 'Info'
    
    $verifyScript = @"
set -e

# Check PM2 status
if pm2 list | grep "$PM2_APP_NAME" | grep -q "online"; then
    echo "✓ Backend is running"
else
    echo "✗ Backend is not running"
    pm2 logs $PM2_APP_NAME --lines 30
    exit 1
fi

# Check frontend files
if [ -f "${ServerPath}/frontend/index.html" ]; then
    echo "✓ Frontend files deployed"
else
    echo "✗ Frontend files missing"
    exit 1
fi

echo "Deployment verification completed successfully"
"@
    
    ssh "$ServerUser@$ServerHost" $verifyScript
    
    if ($LASTEXITCODE -eq 0) {
        Write-ColorOutput "Deployment verification completed" 'Success'
        return $true
    } else {
        Write-ColorOutput "Deployment verification failed" 'Error'
        return $false
    }
}

# Function to show logs
function Show-ApplicationLogs {
    Write-ColorOutput "Showing recent application logs..." 'Info'
    ssh "$ServerUser@$ServerHost" "pm2 logs $PM2_APP_NAME --lines 50"
}

# Function to show status
function Show-ApplicationStatus {
    Write-ColorOutput "Fetching application status..." 'Info'
    ssh "$ServerUser@$ServerHost" "pm2 list && pm2 info $PM2_APP_NAME"
}

# Function to rollback
function Invoke-Rollback {
    Write-ColorOutput "Rolling back to previous deployment..." 'Warning'
    
    $rollbackScript = @"
set -e

LATEST_BACKUP=`$(ls -t ${BACKUP_PATH} | head -1)

if [ -z "`$LATEST_BACKUP" ]; then
    echo "No backup found for rollback"
    exit 1
fi

echo "Rolling back to: `$LATEST_BACKUP"

pm2 stop $PM2_APP_NAME || true

rsync -av ${BACKUP_PATH}/`$LATEST_BACKUP/backend/ ${ServerPath}/backend/
rsync -av ${BACKUP_PATH}/`$LATEST_BACKUP/frontend/ ${ServerPath}/frontend/

cd ${ServerPath}
pm2 restart $PM2_APP_NAME

echo "Rollback completed"
"@
    
    ssh "$ServerUser@$ServerHost" $rollbackScript
    
    if ($LASTEXITCODE -eq 0) {
        Write-ColorOutput "Rollback completed successfully" 'Success'
    } else {
        Write-ColorOutput "Rollback failed" 'Error'
        exit 1
    }
}

# Function to cleanup old backups
function Remove-OldBackups {
    Write-ColorOutput "Cleaning up old backups..." 'Info'
    
    $cleanupScript = @"
cd ${BACKUP_PATH}
BACKUP_COUNT=`$(ls -1 | wc -l)

if [ "`$BACKUP_COUNT" -gt 5 ]; then
    echo "Removing old backups (keeping last 5)..."
    ls -t | tail -n +6 | xargs rm -rf
    echo "Cleanup completed"
else
    echo "No cleanup needed (found `$BACKUP_COUNT backups)"
fi
"@
    
    ssh "$ServerUser@$ServerHost" $cleanupScript
    Write-ColorOutput "Backup cleanup completed" 'Success'
}

# Main deployment flow
function Invoke-Deployment {
    Write-ColorOutput "===================================================" 'Info'
    Write-ColorOutput "  Byline IT Management System - Deployment Script" 'Info'
    Write-ColorOutput "===================================================" 'Info'
    Write-Host ""
    
    if (-not (Test-SSHConnection)) {
        exit 1
    }
    
    Build-Frontend
    $archive = New-DeploymentArchive
    Deploy-ToServer -ArchiveName $archive
    Restart-Application
    
    if (Test-Deployment) {
        Remove-OldBackups
        
        # Cleanup local archive
        Remove-Item -Force $archive
        
        Write-ColorOutput "===================================================" 'Success'
        Write-ColorOutput "  Deployment completed successfully!" 'Success'
        Write-ColorOutput "  Application URL: https://itmanagement.bylinelms.com/" 'Success'
        Write-ColorOutput "===================================================" 'Success'
    } else {
        Write-ColorOutput "Deployment verification failed. Consider rolling back." 'Warning'
        exit 1
    }
}

# Execute requested action
switch ($Action) {
    'deploy' {
        Invoke-Deployment
    }
    'rollback' {
        if (Test-SSHConnection) {
            Invoke-Rollback
        }
    }
    'logs' {
        if (Test-SSHConnection) {
            Show-ApplicationLogs
        }
    }
    'status' {
        if (Test-SSHConnection) {
            Show-ApplicationStatus
        }
    }
    'restart' {
        if (Test-SSHConnection) {
            Restart-Application
        }
    }
    'verify' {
        if (Test-SSHConnection) {
            Test-Deployment
        }
    }
}
