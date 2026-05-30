const path = require('path');
const fs = require('fs').promises;
const QRCode = require('qrcode');

const QR_DIR = path.join(__dirname, '..', 'uploads', 'qr-codes');

function getFrontendBaseUrl() {
  return (
    process.env.FRONTEND_URL ||
    (process.env.NODE_ENV === 'production'
      ? 'https://itmanagement.bylinelms.com'
      : 'http://localhost:5174')
  ).replace(/\/$/, '');
}

function getScannerBaseUrl() {
  return (
    process.env.SCANNER_URL ||
    `${getFrontendBaseUrl()}/scanner`
  ).replace(/\/$/, '');
}

function buildDetailUrl(systemDoc) {
  const base = getScannerBaseUrl();
  return `${base}/?id=${systemDoc._id}`;
}

async function ensureQrDir() {
  await fs.mkdir(QR_DIR, { recursive: true });
}

async function generateQrForSystem(systemDoc) {
  await ensureQrDir();
  const detailUrl = buildDetailUrl(systemDoc);
  const fileName = `${systemDoc.systemId.replace(/[^a-zA-Z0-9-]/g, '_')}.png`;
  const filePath = path.join(QR_DIR, fileName);

  await QRCode.toFile(filePath, detailUrl, {
    errorCorrectionLevel: 'H',
    margin: 2,
    width: 512,
    color: { dark: '#1a237e', light: '#ffffff' },
  });

  return {
    filePath,
    detailUrl,
    generatedAt: new Date(),
    publicPath: `/uploads/qr-codes/${fileName}`,
  };
}

module.exports = {
  generateQrForSystem,
  buildDetailUrl,
  QR_DIR,
  getFrontendBaseUrl,
  getScannerBaseUrl,
};
