#!/bin/bash

###############################################################################
# CI/CD Deployment Script for A2 Hosting
# Application: Byline IT Management System
# URL: https://itmanagement.bylinelms.com/
###############################################################################

set -e  # Exit on any error

# Configuration
SERVER_USER="bylinelm"
SERVER_HOST="itmanagement.bylinelms.com"
SERVER_PATH="/home/bylinelm/itmanagement.bylinelms.com"
BACKUP_PATH="/home/bylinelm/backups"
PM2_APP_NAME="it-management-backend"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Function to check if SSH connection is available
check_ssh_connection() {
    print_info "Checking SSH connection to $SERVER_USER@$SERVER_HOST..."
    if ssh -o BatchMode=yes -o ConnectTimeout=5 "$SERVER_USER@$SERVER_HOST" echo "Connected" 2>&1 | grep -q "Connected"; then
        print_success "SSH connection successful"
        return 0
    else
        print_error "SSH connection failed. Please check your credentials and try again."
        return 1
    fi
}

# Function to build frontend
build_frontend() {
    print_info "Building frontend application..."
    cd frontend
    
    if [ ! -d "node_modules" ]; then
        print_info "Installing frontend dependencies..."
        npm install
    fi
    
    print_info "Running frontend build..."
    npm run build
    
    if [ ! -d "dist" ]; then
        print_error "Frontend build failed - dist directory not found"
        exit 1
    fi
    
    cd ..
    print_success "Frontend build completed"
}

# Function to create deployment archive
create_deployment_archive() {
    print_info "Creating deployment archive..."
    
    TIMESTAMP=$(date +%Y%m%d_%H%M%S)
    ARCHIVE_NAME="deploy_${TIMESTAMP}.tar.gz"
    
    # Create a temporary directory for deployment files
    mkdir -p .deploy_temp
    
    # Copy backend files
    print_info "Packaging backend files..."
    rsync -av --exclude='node_modules' --exclude='logs/*.log' --exclude='.env' \
        backend/ .deploy_temp/backend/
    
    # Copy frontend build
    print_info "Packaging frontend build..."
    cp -r frontend/dist .deploy_temp/frontend
    
    # Copy ecosystem config
    cp ecosystem.config.js .deploy_temp/
    
    # Copy package files
    cp package.json .deploy_temp/
    cp backend/package.json .deploy_temp/backend/
    
    # Create archive
    tar -czf "$ARCHIVE_NAME" -C .deploy_temp .
    
    # Cleanup
    rm -rf .deploy_temp
    
    print_success "Deployment archive created: $ARCHIVE_NAME"
    echo "$ARCHIVE_NAME"
}

# Function to deploy to server
deploy_to_server() {
    local ARCHIVE_NAME=$1
    
    print_info "Deploying to A2 Hosting server..."
    
    # Create backup directory on server
    print_info "Creating backup of current deployment..."
    ssh "$SERVER_USER@$SERVER_HOST" << 'ENDSSH'
        BACKUP_DIR="${BACKUP_PATH}/backup_$(date +%Y%m%d_%H%M%S)"
        mkdir -p "$BACKUP_DIR"
        
        # Backup current deployment (excluding node_modules)
        if [ -d "${SERVER_PATH}/backend" ]; then
            rsync -av --exclude='node_modules' --exclude='logs/*.log' \
                ${SERVER_PATH}/backend ${BACKUP_DIR}/
        fi
        
        if [ -d "${SERVER_PATH}/frontend" ]; then
            cp -r ${SERVER_PATH}/frontend ${BACKUP_DIR}/
        fi
        
        echo "Backup created at: $BACKUP_DIR"
ENDSSH
    
    # Upload archive to server
    print_info "Uploading deployment archive..."
    scp "$ARCHIVE_NAME" "$SERVER_USER@$SERVER_HOST:/tmp/"
    
    # Extract and deploy on server
    print_info "Extracting and deploying files on server..."
    ssh "$SERVER_USER@$SERVER_HOST" << ENDSSH
        set -e
        
        # Create necessary directories
        mkdir -p ${SERVER_PATH}/backend/logs
        mkdir -p ${SERVER_PATH}/frontend
        
        # Extract archive
        cd ${SERVER_PATH}
        tar -xzf /tmp/${ARCHIVE_NAME}
        
        # Install backend dependencies
        echo "Installing backend dependencies..."
        cd ${SERVER_PATH}/backend
        npm install --production
        
        # Set proper permissions
        chmod -R 755 ${SERVER_PATH}
        
        # Cleanup
        rm /tmp/${ARCHIVE_NAME}
        
        echo "Deployment files extracted successfully"
ENDSSH
    
    print_success "Files deployed to server"
}

# Function to restart PM2 application
restart_application() {
    print_info "Restarting application with PM2..."
    
    ssh "$SERVER_USER@$SERVER_HOST" << 'ENDSSH'
        set -e
        cd ${SERVER_PATH}
        
        # Check if PM2 process exists
        if pm2 list | grep -q "it-management-backend"; then
            echo "Restarting existing PM2 process..."
            pm2 restart it-management-backend --update-env
        else
            echo "Starting new PM2 process..."
            pm2 start ecosystem.config.js --env production
        fi
        
        # Save PM2 configuration
        pm2 save
        
        # Show status
        pm2 list
        pm2 logs it-management-backend --lines 20
ENDSSH
    
    print_success "Application restarted successfully"
}

# Function to verify deployment
verify_deployment() {
    print_info "Verifying deployment..."
    
    # Check backend health
    print_info "Checking backend health..."
    BACKEND_HEALTH=$(ssh "$SERVER_USER@$SERVER_HOST" "pm2 list | grep it-management-backend | grep -c online" || echo "0")
    
    if [ "$BACKEND_HEALTH" -eq "1" ]; then
        print_success "Backend is running"
    else
        print_error "Backend is not running properly"
        return 1
    fi
    
    # Check if frontend files exist
    print_info "Checking frontend deployment..."
    FRONTEND_CHECK=$(ssh "$SERVER_USER@$SERVER_HOST" "[ -f ${SERVER_PATH}/frontend/index.html ] && echo 'exists' || echo 'missing'")
    
    if [ "$FRONTEND_CHECK" = "exists" ]; then
        print_success "Frontend files deployed"
    else
        print_error "Frontend files missing"
        return 1
    fi
    
    print_success "Deployment verification completed"
}

# Function to show deployment logs
show_logs() {
    print_info "Showing recent application logs..."
    ssh "$SERVER_USER@$SERVER_HOST" "pm2 logs $PM2_APP_NAME --lines 50"
}

# Function to rollback deployment
rollback_deployment() {
    print_warning "Rolling back to previous deployment..."
    
    ssh "$SERVER_USER@$SERVER_HOST" << 'ENDSSH'
        set -e
        
        # Find latest backup
        LATEST_BACKUP=$(ls -t ${BACKUP_PATH} | head -1)
        
        if [ -z "$LATEST_BACKUP" ]; then
            echo "No backup found for rollback"
            exit 1
        fi
        
        echo "Rolling back to: $LATEST_BACKUP"
        
        # Stop PM2
        pm2 stop it-management-backend || true
        
        # Restore backup
        rsync -av ${BACKUP_PATH}/${LATEST_BACKUP}/backend/ ${SERVER_PATH}/backend/
        rsync -av ${BACKUP_PATH}/${LATEST_BACKUP}/frontend/ ${SERVER_PATH}/frontend/
        
        # Restart PM2
        cd ${SERVER_PATH}
        pm2 restart it-management-backend
        
        echo "Rollback completed"
ENDSSH
    
    print_success "Rollback completed successfully"
}

# Function to cleanup old backups (keep last 5)
cleanup_old_backups() {
    print_info "Cleaning up old backups..."
    
    ssh "$SERVER_USER@$SERVER_HOST" << 'ENDSSH'
        cd ${BACKUP_PATH}
        BACKUP_COUNT=$(ls -1 | wc -l)
        
        if [ "$BACKUP_COUNT" -gt 5 ]; then
            echo "Removing old backups (keeping last 5)..."
            ls -t | tail -n +6 | xargs rm -rf
            echo "Cleanup completed"
        else
            echo "No cleanup needed (found $BACKUP_COUNT backups)"
        fi
ENDSSH
    
    print_success "Backup cleanup completed"
}

# Main deployment flow
main() {
    print_info "==================================================="
    print_info "  Byline IT Management System - Deployment Script"
    print_info "==================================================="
    echo ""
    
    # Parse command line arguments
    case "${1:-deploy}" in
        deploy)
            check_ssh_connection || exit 1
            build_frontend
            ARCHIVE=$(create_deployment_archive)
            deploy_to_server "$ARCHIVE"
            restart_application
            verify_deployment
            cleanup_old_backups
            
            # Cleanup local archive
            rm -f "$ARCHIVE"
            
            print_success "==================================================="
            print_success "  Deployment completed successfully!"
            print_success "  Application URL: https://itmanagement.bylinelms.com/"
            print_success "==================================================="
            ;;
            
        rollback)
            print_warning "Initiating rollback..."
            check_ssh_connection || exit 1
            rollback_deployment
            ;;
            
        logs)
            check_ssh_connection || exit 1
            show_logs
            ;;
            
        status)
            check_ssh_connection || exit 1
            ssh "$SERVER_USER@$SERVER_HOST" "pm2 list && pm2 info $PM2_APP_NAME"
            ;;
            
        restart)
            check_ssh_connection || exit 1
            restart_application
            ;;
            
        verify)
            check_ssh_connection || exit 1
            verify_deployment
            ;;
            
        *)
            echo "Usage: $0 {deploy|rollback|logs|status|restart|verify}"
            echo ""
            echo "Commands:"
            echo "  deploy   - Build and deploy application (default)"
            echo "  rollback - Rollback to previous deployment"
            echo "  logs     - Show application logs"
            echo "  status   - Show PM2 application status"
            echo "  restart  - Restart application"
            echo "  verify   - Verify current deployment"
            exit 1
            ;;
    esac
}

# Run main function
main "$@"
