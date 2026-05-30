// Quick script to check SSO configuration
require('dotenv').config();

console.log('🔍 Checking SSO Configuration...\n');

const requiredVars = {
  'SSO_JWKS_URL': process.env.SSO_JWKS_URL,
  'SSO_ISSUER': process.env.SSO_ISSUER || 'sso-portal (default)',
  'SSO_AUDIENCE': process.env.SSO_AUDIENCE || 'sso-apps (default)',
  'SSO_AUTO_PROVISION': process.env.SSO_AUTO_PROVISION || 'false (default)'
};

let allConfigured = true;

for (const [key, value] of Object.entries(requiredVars)) {
  if (key === 'SSO_JWKS_URL' && !value) {
    console.log(`❌ ${key}: NOT SET (REQUIRED)`);
    allConfigured = false;
  } else {
    console.log(`✅ ${key}: ${value || 'not set'}`);
  }
}

console.log('\n📝 Required Configuration:');
console.log('Add these to your .env file:');
console.log('');
console.log('SSO_JWKS_URL=http://localhost:3003/.well-known/jwks.json');
console.log('SSO_ISSUER=sso-portal');
console.log('SSO_AUDIENCE=sso-apps');
console.log('SSO_AUTO_PROVISION=true');
console.log('');

if (!allConfigured) {
  console.log('⚠️  SSO is not properly configured!');
  console.log('Please add the missing environment variables to your .env file.');
  process.exit(1);
} else {
  console.log('✅ SSO configuration looks good!');
}


