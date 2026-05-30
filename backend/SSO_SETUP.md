# SSO Setup for IT Management App

## ✅ Completed Setup

1. **SSO Verification Utility** - Created at `utils/ssoVerification.js`
2. **SSO Login Endpoint** - Added `POST /api/auth/sso-login` route
3. **Frontend SSO Handling** - Updated `LoginUnified.jsx` to handle SSO tokens
4. **Dependencies** - Added `jwks-rsa` package

## 🔧 Required Environment Variables

Add these to your `.env` file in `it-managaement-app/backend/`:

```env
# SSO Configuration
SSO_JWKS_URL=http://localhost:3003/.well-known/jwks.json
SSO_ISSUER=sso-portal
SSO_AUDIENCE=sso-apps

# Optional: Enable auto-provisioning of users
SSO_AUTO_PROVISION=true
```

## 📦 Installation

If you haven't already, install the required dependency:

```bash
cd it-managaement-app/backend
npm install jwks-rsa
```

## 🚀 Next Steps

1. **Add environment variables** to `.env` file
2. **Restart the backend server** (this is critical!)
3. **Test the SSO login** by launching an app from the SSO portal

## 🔍 Verification

To verify the setup is working:

1. Check that the route is registered:
   ```bash
   # Look for "POST /api/auth/sso-login" in server logs when starting
   ```

2. Test the endpoint manually:
   ```bash
   curl -X POST http://localhost:5001/api/auth/sso-login \
     -H "Content-Type: application/json" \
     -d '{"token":"your-sso-token-here"}'
   ```

3. Check backend console logs when SSO login is attempted

## ⚠️ Troubleshooting

### 404 Error
- **Solution**: Restart the backend server after adding the route
- The route is defined in `routes/auth.js` at line 215
- Make sure the server.js is loading auth routes (it does at line 102)

### Module Not Found Error
- **Solution**: Run `npm install jwks-rsa` in the backend directory

### SSO Not Configured Error
- **Solution**: Add `SSO_JWKS_URL` to your `.env` file
- The URL should point to your SSO portal's JWKS endpoint (usually `http://localhost:3003/.well-known/jwks.json`)

### Token Verification Failed
- Check that the SSO portal is running
- Verify the JWKS URL is accessible
- Check that the token audience matches `sso-apps`


