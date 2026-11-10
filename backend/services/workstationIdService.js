const systemIdService = require('./systemIdService');
const ITSystem = require('../models/ITSystem');

class WorkstationIdService {
  async generateWorkstationId() {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const raw = await systemIdService.generateCustomId('BYL-WS', false);
      const parts = String(raw).split('-');
      const sequence = parts.pop();
      const workstationId = `BYL-WS-${String(Number(sequence)).padStart(3, '0')}`;
      const exists = await ITSystem.exists({
        $or: [{ workstationId }, { systemId: workstationId }],
      });
      if (!exists) return workstationId;
    }
    throw new Error('Failed to generate a unique workstation ID');
  }

  isWorkstationId(value) {
    return /^BYL-WS-\d{3,}$/i.test(String(value || ''));
  }
}

module.exports = new WorkstationIdService();
