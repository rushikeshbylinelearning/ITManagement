#!/bin/bash

###############################################################################
# Initial Server Setup Script for A2 Hosting
# Run this script once on the server to prepare for deployments
###############################################################################

set -e

# Configuration
SERVER_PATH="/home/bylinelm/itmanagement.bylinelms.com"
BACKUP_PATH="/home/bylinelm/backups"
PM2_APP_NAME="it-management-backend"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

print_info() { echo -e "${BLUE}[INFO]${NC} $1"; }
print_success() { echo -e "${GREEN}[SUCCESS]${NC} $1"; }
print_warning() { echo -e "${YELLOW}[WARNING]${NC} $1"; }
print_error() { echo -e "${RED}[ERROR]${NC} $1"; }

print_info "=================================================="
print_info "  A2 Hosting Server Setup Script"
print_info "  Byline IT Management System"
print_info "=================================================="
echo ""

# Check if running on server
if [ ! -d "/home/bylinelm" ]; then
    print_error "This script must be run on the A2 Hosting server"
    exit 1
fi

# Check Node.js version
print_info "Checking Node.js version..."
NODE_VERSION=$(node -v)
print_info "Node.js version: $NODE_VERSION"

REQUIRED_VERSION="v18"
if [[ ! "$NODE_VERSION" =~ ^v1[8-9]\. && ! "$NODE_VERSION" =~ ^v[2-9][0-9]\. ]]; then
    print_warning "Node.js version should be 18.x or higher"
    print_warning "Current version: $NODE_VERSION"
    read -p "Continue anyway? (y/n) " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi

# Check if PM2 is installed
print_info "Checking PM2 installation..."
if ! command -v pm2 &> /dev/null; then
    print_warning "PM2 is not installed"
    read -p "Install PM2 globally? (y/n) " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        print_info "Installing PM2..."
        npm install -g pm2
        print_success "PM2 installed successfully"
    else
        print_error "PM2 is required for deployment"
        exit 1
    fi
else
    PM2_VERSION=$(pm2 -v)
    print_success "PM2 is installed (version: $PM2_VERSION)"
fi

# Create application directories
print_info "Creating application directories..."
mkdir -p "$SERVER_PATH"
mkdir -p "$SERVER_PATH/backend"
mkdir -p "$SERVER_PATH/backend/logs"
mkdir -p "$SERVER_PATH/frontend"
mkdir -p "$BACKUP_PATH"
print_success "Directories created"

# Set permissions
print_info "Setting directory permissions..."
chmod -R 755 "$SERVER_PATH"
chmod -R 755 "$BACKUP_PATH"
print_success "Permissions set"

# Check if .env file exists
print_info "Checking environment configuration..."
if [ ! -f "$SERVER_PATH/backend/.env" ]; then
    print_warning ".env file not found"
    print_info "Creating template .env file..."
    
    cat > "$SERVER_PATH/backend/.env" << 'EOF'
# Environment Configuration
NODE_ENV=production
PORT=5001

# MongoDB Configuration
MONGODB_URI=mongodb://localhost:27017/byline-it-management

# JWT Configuration
JWT_SECRET=your_jwt_secret_key_here_change_this
JWT_EXPIRES_IN=7d

# CORS Configuration
CORS_ORIGIN=https://itmanagement.bylinelms.com

# SSO Configuration (Optional)
# SSO_ISSUER_BASE_URL=
# SSO_CLIENT_ID=
# SSO_CLIENT_SECRET=

# File Upload Configuration
MAX_FILE_SIZE=5242880
UPLOAD_PATH=./uploads

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
EOF
    
    chmod 600 "$SERVER_PATH/backend/.env"
    print_success "Template .env file created at: $SERVER_PATH/backend/.env"
    print_warning "IMPORTANT: Edit this file with your actual configuration!"
    print_warning "Run: nano $SERVER_PATH/backend/.env"
else
    print_success ".env file already exists"
fi

# Setup PM2 startup script
print_info "Configuring PM2 startup..."
pm2 startup | tail -n 1 > /tmp/pm2-startup-cmd.sh
if [ -s /tmp/pm2-startup-cmd.sh ]; then
    print_info "PM2 startup command generated"
    print_warning "Run the following command manually to enable PM2 startup:"
    cat /tmp/pm2-startup-cmd.sh
    rm /tmp/pm2-startup-cmd.sh
fi

# Create nginx configuration template (if using nginx)
print_info "Creating nginx configuration template..."
cat > "$SERVER_PATH/nginx-config-example.conf" << 'EOF'
# Nginx Configuration for Byline IT Management System
# Place this in your nginx sites-available directory

server {
    listen 80;
    server_name itmanagement.bylinelms.com;
    
    # Redirect HTTP to HTTPS
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name itmanagement.bylinelms.com;
    
    # SSL Configuration (A2 Hosting handles this automatically)
    # ssl_certificate /path/to/certificate.crt;
    # ssl_certificate_key /path/to/private.key;
    
    # Frontend - Serve static files
    location / {
        root /home/bylinelm/itmanagement.bylinelms.com/frontend;
        try_files $uri $uri/ /index.html;
        
        # Cache static assets
        location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
            expires 1y;
            add_header Cache-Control "public, immutable";
        }
    }
    
    # Backend API - Proxy to Node.js
    location /api {
        proxy_pass http://localhost:5001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
    
    # Socket.IO - WebSocket support
    location /socket.io {
        proxy_pass http://localhost:5001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
    }
    
    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "no-referrer-when-downgrade" always;
}
EOF

print_success "Nginx configuration template created: $SERVER_PATH/nginx-config-example.conf"

# Create health check script
print_info "Creating health check script..."
cat > "$SERVER_PATH/health-check.sh" << 'EOF'
#!/bin/bash

# Simple health check script
echo "=== PM2 Status ==="
pm2 list

echo ""
echo "=== Application Logs (Last 10 lines) ==="
pm2 logs it-management-backend --lines 10 --nostream

echo ""
echo "=== Disk Usage ==="
df -h | grep -E '^/dev/|Filesystem'

echo ""
echo "=== Memory Usage ==="
free -h
EOF

chmod +x "$SERVER_PATH/health-check.sh"
print_success "Health check script created: $SERVER_PATH/health-check.sh"

# Test MongoDB connection (if mongo shell available)
print_info "Testing MongoDB connection..."
if command -v mongosh &> /dev/null || command -v mongo &> /dev/null; then
    print_info "MongoDB shell is available"
    print_info "You can test connection with:"
    echo "  mongosh 'your_mongodb_connection_string'"
else
    print_warning "MongoDB shell not found (mongosh/mongo)"
    print_warning "Install it to test database connections"
fi

# Summary
echo ""
print_info "=================================================="
print_success "Server Setup Complete!"
print_info "=================================================="
echo ""
print_info "Next Steps:"
echo "  1. Edit environment configuration:"
echo "     nano $SERVER_PATH/backend/.env"
echo ""
echo "  2. Configure web server (nginx/Apache) to:"
echo "     - Serve frontend from: $SERVER_PATH/frontend"
echo "     - Proxy /api requests to: http://localhost:5001"
echo "     - Reference: $SERVER_PATH/nginx-config-example.conf"
echo ""
echo "  3. Test MongoDB connection"
echo ""
echo "  4. Run initial deployment:"
echo "     ./deploy.sh deploy"
echo ""
echo "  5. Check application health:"
echo "     $SERVER_PATH/health-check.sh"
echo ""
print_warning "IMPORTANT: Remember to:"
echo "  - Set strong JWT_SECRET in .env"
echo "  - Configure correct MongoDB connection string"
echo "  - Set up SSL certificate (if not auto-configured)"
echo "  - Configure firewall rules"
echo "  - Set up monitoring/alerting"
echo ""
print_success "Setup script completed successfully!"
