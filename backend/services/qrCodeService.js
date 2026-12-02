const QRCode = require('qrcode');
const path = require('path');
const fs = require('fs').promises;
const { workstationQrPayload } = require('./workstationHelpers');

/**
 * QR Code generation service for assets and systems
 */

class QRCodeService {
  constructor() {
    this.qrCodesDir = path.join(__dirname, '../uploads/qr-codes');
    this.baseURL = process.env.SCANNER_URL || 'https://itmanagement.bylinelms.com/scanner';
  }

  sanitizeFilenamePart(value, fallback = 'item') {
    const cleaned = String(value || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '');
    return cleaned || fallback;
  }

  workstationQrData(workstationId) {
    return workstationQrPayload(workstationId, this.baseURL);
  }

  /**
   * Generate QR code for a workstation kit.
   * Encodes scanner URL + stable workstation ID only.
   */
  async generateWorkstationQRCode(workstation) {
    try {
      const workstationId = workstation.workstationId || workstation.systemId;
      const qrData = this.workstationQrData(workstationId);
      const safeId = this.sanitizeFilenamePart(workstationId, 'workstation');
      const filename = `workstation-${safeId}-${Date.now()}.png`;
      const filepath = path.join(this.qrCodesDir, filename);
      await this.ensureQRDirectory();
      await QRCode.toFile(filepath, qrData, {
        errorCorrectionLevel: 'H',
        type: 'png',
        width: 300,
        margin: 2,
        color: {
          dark: '#000000',
          light: '#FFFFFF',
        },
      });
      return {
        qrCode: `/uploads/qr-codes/${filename}`,
        qrCodeData: qrData,
      };
    } catch (error) {
      console.error('Error generating workstation QR code:', error);
      throw new Error('Failed to generate QR code');
    }
  }

  /**
   * Generate QR code for an asset
   */
  async generateAssetQRCode(asset) {
    try {
      // QR code data format: scanner URL with asset ID
      const qrData = `${this.baseURL}?id=${encodeURIComponent(asset.assetId)}&type=asset`;
      
      // Generate filename (sanitize ID so slashes/special chars don't create invalid paths)
      const safeId = this.sanitizeFilenamePart(asset.assetId, 'asset');
      const filename = `asset-${safeId}-${Date.now()}.png`;
      const filepath = path.join(this.qrCodesDir, filename);
      
      // Ensure directory exists
      await this.ensureQRDirectory();
      
      // Generate QR code image
      await QRCode.toFile(filepath, qrData, {
        errorCorrectionLevel: 'H',
        type: 'png',
        width: 300,
        margin: 2,
        color: {
          dark: '#000000',
          light: '#FFFFFF',
        },
      });
      
      // Return relative path for database storage
      return {
        qrCode: `/uploads/qr-codes/${filename}`,
        qrCodeData: qrData,
      };
    } catch (error) {
      console.error('Error generating asset QR code:', error);
      throw new Error('Failed to generate QR code');
    }
  }

  /**
   * Generate QR code for a system
   */
  async generateSystemQRCode(system) {
    try {
      // QR code data format: scanner URL with system ID
      const qrData = `${this.baseURL}?id=${encodeURIComponent(system.systemId)}&type=system`;
      
      // Generate filename (sanitize ID so slashes/special chars don't create invalid paths)
      const safeId = this.sanitizeFilenamePart(system.systemId, 'system');
      const filename = `system-${safeId}-${Date.now()}.png`;
      const filepath = path.join(this.qrCodesDir, filename);
      
      // Ensure directory exists
      await this.ensureQRDirectory();
      
      // Generate QR code image
      await QRCode.toFile(filepath, qrData, {
        errorCorrectionLevel: 'H',
        type: 'png',
        width: 300,
        margin: 2,
        color: {
          dark: '#000000',
          light: '#FFFFFF',
        },
      });
      
      // Return relative path for database storage
      return {
        qrCode: `/uploads/qr-codes/${filename}`,
        qrCodeData: qrData,
      };
    } catch (error) {
      console.error('Error generating system QR code:', error);
      throw new Error('Failed to generate QR code');
    }
  }

  /**
   * Generate QR code from custom data
   */
  async generateCustomQRCode(data, prefix = 'custom') {
    try {
      const safePrefix = this.sanitizeFilenamePart(prefix, 'custom');
      const filename = `${safePrefix}-${Date.now()}.png`;
      const filepath = path.join(this.qrCodesDir, filename);
      
      await this.ensureQRDirectory();
      
      await QRCode.toFile(filepath, data, {
        errorCorrectionLevel: 'H',
        type: 'png',
        width: 300,
        margin: 2,
      });
      
      return {
        qrCode: `/uploads/qr-codes/${filename}`,
        qrCodeData: data,
      };
    } catch (error) {
      console.error('Error generating custom QR code:', error);
      throw new Error('Failed to generate QR code');
    }
  }

  /**
   * Generate QR code as data URL (base64)
   */
  async generateQRCodeDataURL(data) {
    try {
      const dataURL = await QRCode.toDataURL(data, {
        errorCorrectionLevel: 'H',
        width: 300,
        margin: 2,
      });
      
      return dataURL;
    } catch (error) {
      console.error('Error generating QR code data URL:', error);
      throw new Error('Failed to generate QR code data URL');
    }
  }

  /**
   * Delete QR code file
   */
  async deleteQRCode(qrCodePath) {
    try {
      if (!qrCodePath) return;
      
      // Extract filename from path
      const filename = path.basename(qrCodePath);
      const filepath = path.join(this.qrCodesDir, filename);
      
      // Check if file exists before deleting
      try {
        await fs.access(filepath);
        await fs.unlink(filepath);
        console.log(`Deleted QR code: ${filename}`);
      } catch (err) {
        // File doesn't exist, ignore
        console.log(`QR code file not found: ${filename}`);
      }
    } catch (error) {
      console.error('Error deleting QR code:', error);
      // Don't throw - deletion failure shouldn't break the flow
    }
  }

  async qrCodeExists(qrCodePath) {
    if (!qrCodePath) return false;
    try {
      await fs.access(path.join(this.qrCodesDir, path.basename(qrCodePath)));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Ensure QR codes directory exists
   */
  async ensureQRDirectory() {
    try {
      await fs.mkdir(this.qrCodesDir, { recursive: true });
    } catch (error) {
      console.error('Error creating QR codes directory:', error);
      throw error;
    }
  }

  /**
   * Parse QR code data to extract ID and type
   */
  parseQRData(qrData) {
    try {
      const url = new URL(qrData);
      const id = url.searchParams.get('id');
      const type = url.searchParams.get('type');
      
      return { id, type };
    } catch (error) {
      // Not a URL format, return raw data
      return { raw: qrData };
    }
  }
}

module.exports = new QRCodeService();
