# Deployment Checklist

## Pre-Deployment

### Code Preparation
- [ ] All changes committed to Git
- [ ] Code reviewed and approved
- [ ] Branch merged to main/production
- [ ] Version number updated in package.json (if applicable)

### Testing
- [ ] Application tested locally
- [ ] Frontend builds successfully (`npm run build`)
- [ ] Backend starts without errors
- [ ] All critical features working
- [ ] No console errors in browser

### Environment Configuration
- [ ] Production `.env` file configured on server
- [ ] All required environment variables set
- [ ] MongoDB connection string verified
- [ ] JWT secret configured
- [ ] CORS origins set correctly

### Server Readiness
- [ ] SSH access to server verified
- [ ] PM2 installed and configured
- [ ] Node.js version meets requirements (18.x+)
- [ ] Sufficient disk space available
- [ ] Required directories exist

## During Deployment

### Automated Deployment (GitHub Actions)
- [ ] Push to main/production branch or trigger manual workflow
- [ ] Monitor workflow progress in Actions tab
- [ ] Check each step completes successfully
- [ ] Verify no errors in workflow logs

### Manual Deployment (Scripts)
- [ ] Run deployment script: `./deploy.sh deploy` or `.\deploy.ps1 -Action deploy`
- [ ] Monitor script output for errors
- [ ] Verify backup created successfully
- [ ] Confirm files uploaded to server
- [ ] Check PM2 restart successful

## Post-Deployment

### Immediate Verification
- [ ] Application accessible at https://itmanagement.bylinelms.com/
- [ ] Frontend loads correctly (no blank page)
- [ ] Backend API responding (`/api/health` or similar)
- [ ] PM2 shows process as "online": `pm2 list`
- [ ] No errors in PM2 logs: `pm2 logs it-management-backend --lines 50`

### Functional Testing
- [ ] User login works
- [ ] Dashboard loads with data
- [ ] CRUD operations functional
- [ ] File uploads working (if applicable)
- [ ] Real-time features operational (Socket.IO)
- [ ] Navigation between pages works
- [ ] Responsive design working on mobile

### Database Verification
- [ ] Database connection established
- [ ] Data integrity maintained
- [ ] Migrations applied (if any)
- [ ] Indexes created properly

### Performance Check
- [ ] Page load times acceptable
- [ ] API response times normal
- [ ] No memory leaks (check PM2 memory usage)
- [ ] CPU usage within normal range

### Security Verification
- [ ] HTTPS working correctly
- [ ] CORS settings correct (no blocked requests)
- [ ] Authentication/authorization working
- [ ] No sensitive data exposed in logs
- [ ] Environment variables not visible

## Monitoring (First 24 Hours)

### Application Health
- [ ] Check PM2 status every few hours
- [ ] Monitor error logs for issues
- [ ] Verify no crashes or restarts
- [ ] Check memory usage trends

### User Feedback
- [ ] Monitor user reports
- [ ] Check for error reports
- [ ] Verify no major bugs reported
- [ ] Confirm critical features working

### Metrics
- [ ] Monitor server resource usage
- [ ] Check response times
- [ ] Track error rates
- [ ] Monitor database performance

## Rollback Procedure (If Needed)

### When to Rollback
- [ ] Critical bugs discovered
- [ ] Application not starting
- [ ] Data corruption detected
- [ ] Security vulnerability found
- [ ] Performance severely degraded

### Rollback Steps
1. [ ] Stop current deployment: `pm2 stop it-management-backend`
2. [ ] Run rollback script: `./deploy.sh rollback` or `.\deploy.ps1 -Action rollback`
3. [ ] Verify rollback successful
4. [ ] Test application functionality
5. [ ] Notify users (if necessary)
6. [ ] Investigate and fix issue
7. [ ] Plan re-deployment

## Post-Rollback
- [ ] Document what went wrong
- [ ] Fix identified issues
- [ ] Test fixes locally
- [ ] Plan next deployment attempt
- [ ] Communicate timeline to stakeholders

## Cleanup

### After Successful Deployment
- [ ] Verify old backups cleaned up (auto: keep last 5)
- [ ] Remove local deployment archives
- [ ] Update deployment documentation (if needed)
- [ ] Notify team of successful deployment
- [ ] Document any issues encountered

### Backup Verification
- [ ] Confirm backup created before deployment
- [ ] Verify backup location: `/home/bylinelm/backups`
- [ ] Check backup contains all necessary files
- [ ] Ensure last 5 backups retained

## Communication

### Before Deployment
- [ ] Notify users of scheduled maintenance (if downtime expected)
- [ ] Inform team of deployment plan
- [ ] Schedule deployment window

### After Deployment
- [ ] Notify team of completion
- [ ] Inform users service is restored (if downtime occurred)
- [ ] Share release notes (if applicable)
- [ ] Document any issues or learnings

## Emergency Contacts

### Technical Issues
- Server Admin: [Contact Info]
- Database Admin: [Contact Info]
- Development Team Lead: [Contact Info]

### A2 Hosting Support
- Support Portal: https://www.a2hosting.com/support
- Emergency Phone: [Support Number]

## Notes Section

### Deployment Date:
**Date:** _______________  
**Time:** _______________  
**Deployed By:** _______________

### Issues Encountered:
```
[Document any issues or unexpected behavior]
```

### Resolution Steps Taken:
```
[Document how issues were resolved]
```

### Lessons Learned:
```
[Document improvements for next deployment]
```

---

## Quick Command Reference

### Check Status
```bash
# Via script
./deploy.sh status

# Direct PM2
ssh bylinelm@itmanagement.bylinelms.com "pm2 list"
```

### View Logs
```bash
# Via script
./deploy.sh logs

# Direct PM2
ssh bylinelm@itmanagement.bylinelms.com "pm2 logs it-management-backend"
```

### Restart Application
```bash
# Via script
./deploy.sh restart

# Direct PM2
ssh bylinelm@itmanagement.bylinelms.com "pm2 restart it-management-backend"
```

### Rollback
```bash
# Via script
./deploy.sh rollback

# Manual rollback - see Rollback Procedure section
```

---

**Remember:** Always have a rollback plan ready before deploying!
