# 🔧 SSO Environment Variables Setup

## ⚠️ CRITICAL: Add SSO Configuration to .env file

The 400 Bad Request error is caused by missing SSO configuration. 

### Steps to Fix:

1. **Locate or create `.env` file** in `it-managaement-app/backend/` directory

2. **Add these environment variables:**

```env
# SSO Configuration (REQUIRED)
SSO_JWKS_URL=http://localhost:3003/.well-known/jwks.json
SSO_ISSUER=sso-portal
SSO_AUDIENCE=sso-apps

# Optional: Enable auto-provisioning of users
SSO_AUTO_PROVISION=true
```

3. **Restart the backend server** after adding these variables

### Verify Configuration:

Run this command to check your configuration:
```bash
cd it-managaement-app/backend
node check-sso-config.js
```

### Important Notes:

- The `SSO_JWKS_URL` must point to your SSO portal's JWKS endpoint
- Default port for SSO portal is 3003
- Make sure the SSO portal is running before testing SSO login
- The JWKS endpoint should be accessible at `http://localhost:3003/.well-known/jwks.json`

### Troubleshooting:

If you still get 400 errors after adding the variables:
1. Check that the `.env` file is in the correct location (`it-managaement-app/backend/.env`)
2. Verify the file has no syntax errors (no spaces around `=` sign)
3. Restart the backend server completely
4. Check backend console logs for detailed error messages


