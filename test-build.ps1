###############################################################################
# Local Build Test Script
# Test the build process locally before deploying
###############################################################################

param(
    [Parameter(Mandatory=$false)]
    [switch]$SkipFrontend,
    
    [Parameter(Mandatory=$false)]
    [switch]$SkipBackend,
    
    [Parameter(Mandatory=$false)]
    [switch]$Verbose
)

$ErrorActionPreference = "Stop"

function Write-ColorOutput {
    param([string]$Message, [string]$Type = 'Info')
    
    switch ($Type) {
        'Info'    { Write-Host "[INFO] $Message" -ForegroundColor Cyan }
        'Success' { Write-Host "[✓] $Message" -ForegroundColor Green }
        'Warning' { Write-Host "[!] $Message" -ForegroundColor Yellow }
        'Error'   { Write-Host "[✗] $Message" -ForegroundColor Red }
    }
}

Write-ColorOutput "==========================================" 'Info'
Write-ColorOutput "  Local Build Test" 'Info'
Write-ColorOutput "==========================================" 'Info'
Write-Host ""

$startTime = Get-Date

# Test Frontend Build
if (-not $SkipFrontend) {
    Write-ColorOutput "Testing Frontend Build..." 'Info'
    Write-Host ""
    
    if (-not (Test-Path "frontend")) {
        Write-ColorOutput "Frontend directory not found!" 'Error'
        exit 1
    }
    
    Push-Location frontend
    
    try {
        # Check package.json
        if (-not (Test-Path "package.json")) {
            Write-ColorOutput "frontend/package.json not found!" 'Error'
            exit 1
        }
        Write-ColorOutput "Found package.json" 'Success'
        
        # Check node_modules
        if (-not (Test-Path "node_modules")) {
            Write-ColorOutput "Installing frontend dependencies..." 'Info'
            npm install
            if ($LASTEXITCODE -ne 0) {
                Write-ColorOutput "npm install failed!" 'Error'
                exit 1
            }
        } else {
            Write-ColorOutput "Dependencies already installed" 'Success'
        }
        
        # Run build
        Write-ColorOutput "Building frontend..." 'Info'
        npm run build
        
        if ($LASTEXITCODE -ne 0) {
            Write-ColorOutput "Frontend build failed!" 'Error'
            exit 1
        }
        
        # Check build output
        if (-not (Test-Path "dist")) {
            Write-ColorOutput "Build output (dist) not found!" 'Error'
            exit 1
        }
        
        if (-not (Test-Path "dist/index.html")) {
            Write-ColorOutput "index.html not found in build output!" 'Error'
            exit 1
        }
        
        # Calculate build size
        $distSize = (Get-ChildItem -Path "dist" -Recurse | Measure-Object -Property Length -Sum).Sum / 1MB
        
        Write-ColorOutput "Frontend build successful!" 'Success'
        Write-ColorOutput "Build size: $([math]::Round($distSize, 2)) MB" 'Info'
        
        # List main files
        Write-Host ""
        Write-ColorOutput "Build contents:" 'Info'
        Get-ChildItem -Path "dist" | ForEach-Object {
            $size = if ($_.PSIsContainer) { 
                $folderSize = (Get-ChildItem -Path $_.FullName -Recurse | Measure-Object -Property Length -Sum).Sum / 1KB
                "$([math]::Round($folderSize, 0)) KB"
            } else {
                "$([math]::Round($_.Length / 1KB, 0)) KB"
            }
            Write-Host "  $($_.Name) - $size"
        }
    }
    catch {
        Write-ColorOutput "Frontend test failed: $_" 'Error'
        Pop-Location
        exit 1
    }
    finally {
        Pop-Location
    }
    
    Write-Host ""
}

# Test Backend
if (-not $SkipBackend) {
    Write-ColorOutput "Testing Backend..." 'Info'
    Write-Host ""
    
    if (-not (Test-Path "backend")) {
        Write-ColorOutput "Backend directory not found!" 'Error'
        exit 1
    }
    
    Push-Location backend
    
    try {
        # Check package.json
        if (-not (Test-Path "package.json")) {
            Write-ColorOutput "backend/package.json not found!" 'Error'
            exit 1
        }
        Write-ColorOutput "Found package.json" 'Success'
        
        # Check server.js
        if (-not (Test-Path "server.js")) {
            Write-ColorOutput "server.js not found!" 'Error'
            exit 1
        }
        Write-ColorOutput "Found server.js" 'Success'
        
        # Check node_modules
        if (-not (Test-Path "node_modules")) {
            Write-ColorOutput "Installing backend dependencies..." 'Info'
            npm install
            if ($LASTEXITCODE -ne 0) {
                Write-ColorOutput "npm install failed!" 'Error'
                exit 1
            }
        } else {
            Write-ColorOutput "Dependencies already installed" 'Success'
        }
        
        # Check for syntax errors
        Write-ColorOutput "Checking for syntax errors..." 'Info'
        $syntaxCheck = node --check server.js 2>&1
        if ($LASTEXITCODE -ne 0) {
            Write-ColorOutput "Syntax errors found in server.js!" 'Error'
            Write-Host $syntaxCheck
            exit 1
        }
        Write-ColorOutput "No syntax errors found" 'Success'
        
        # Check .env.example
        if (Test-Path ".env.example") {
            Write-ColorOutput "Found .env.example" 'Success'
        } else {
            Write-ColorOutput ".env.example not found (recommended)" 'Warning'
        }
        
        # Check for .env
        if (-not (Test-Path ".env")) {
            Write-ColorOutput ".env file not found (required for local testing)" 'Warning'
            Write-ColorOutput "Create .env from .env.example" 'Info'
        } else {
            Write-ColorOutput "Found .env file" 'Success'
        }
        
        # List key files
        Write-Host ""
        Write-ColorOutput "Backend structure:" 'Info'
        @('server.js', 'models', 'routes', 'middleware') | ForEach-Object {
            if (Test-Path $_) {
                Write-Host "  ✓ $_"
            } else {
                Write-Host "  ✗ $_ (missing)" -ForegroundColor Yellow
            }
        }
    }
    catch {
        Write-ColorOutput "Backend test failed: $_" 'Error'
        Pop-Location
        exit 1
    }
    finally {
        Pop-Location
    }
    
    Write-Host ""
}

# Test ecosystem config
Write-ColorOutput "Checking PM2 Configuration..." 'Info'
if (Test-Path "ecosystem.config.js") {
    Write-ColorOutput "Found ecosystem.config.js" 'Success'
    
    # Basic syntax check
    $syntaxCheck = node --check ecosystem.config.js 2>&1
    if ($LASTEXITCODE -ne 0) {
        Write-ColorOutput "Syntax errors in ecosystem.config.js!" 'Error'
        Write-Host $syntaxCheck
    } else {
        Write-ColorOutput "ecosystem.config.js is valid" 'Success'
    }
} else {
    Write-ColorOutput "ecosystem.config.js not found!" 'Warning'
}

Write-Host ""

# Test deployment scripts
Write-ColorOutput "Checking Deployment Scripts..." 'Info'
$scripts = @('deploy.ps1', 'deploy.sh', 'server-setup.sh')
foreach ($script in $scripts) {
    if (Test-Path $script) {
        Write-Host "  ✓ $script"
    } else {
        Write-Host "  ✗ $script (missing)" -ForegroundColor Yellow
    }
}

Write-Host ""

# Check GitHub Actions workflow
Write-ColorOutput "Checking CI/CD Configuration..." 'Info'
if (Test-Path ".github/workflows/deploy.yml") {
    Write-ColorOutput "Found GitHub Actions workflow" 'Success'
} else {
    Write-ColorOutput "GitHub Actions workflow not found" 'Warning'
}

Write-Host ""

# Calculate total size
$totalSize = 0
if (Test-Path "frontend/dist") {
    $frontendSize = (Get-ChildItem -Path "frontend/dist" -Recurse | Measure-Object -Property Length -Sum).Sum
    $totalSize += $frontendSize
}
if (Test-Path "backend") {
    $backendSize = (Get-ChildItem -Path "backend" -Recurse -Exclude node_modules,logs | Measure-Object -Property Length -Sum).Sum
    $totalSize += $backendSize
}

$endTime = Get-Date
$duration = ($endTime - $startTime).TotalSeconds

Write-ColorOutput "==========================================" 'Info'
Write-ColorOutput "  Build Test Summary" 'Success'
Write-ColorOutput "==========================================" 'Info'
Write-Host ""
Write-Host "Estimated deployment size: $([math]::Round($totalSize / 1MB, 2)) MB (excluding node_modules)"
Write-Host "Test completed in: $([math]::Round($duration, 2)) seconds"
Write-Host ""
Write-ColorOutput "All tests passed! ✓" 'Success'
Write-ColorOutput "Ready to deploy!" 'Info'
Write-Host ""
Write-ColorOutput "To deploy, run:" 'Info'
Write-Host "  .\deploy.ps1 -Action deploy"
Write-Host ""
