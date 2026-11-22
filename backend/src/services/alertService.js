// backend/src/services/alertService.js
const alertRepository = require('../repositories/alertRepository');
const riskRulesService = require('./riskRulesService');

/**
 * Recalcula e gera alertas a partir do motor de regras
 */
async function generateAlerts() {
  return await riskRulesService.evaluateAll();
}

/**
 * Lista alertas com filtros e escopo
 * @param {Object} filters { status, risk, departmentId, scope }
 */
async function listAlerts(filters) {
  return await alertRepository.list(filters);
}

/**
 * Busca alerta por ID respeitando escopo
 * @param {number} id
 * @param {Object} scope
 */
async function getAlertById(id, scope) {
  return await alertRepository.getById(id, scope);
}

/**
 * Atualiza o status de um alerta ('lido' ou 'resolvido')
 * @param {number} id
 * @param {string} status
 * @param {number} userId
 * @param {Object} [scope]
 */
async function updateAlertStatus(id, status, userId, scope = { all: true }) {
  const allowed = ['lido', 'resolvido'];
  if (!status || !allowed.includes(status)) {
    const error = new Error(`Status inválido. Valores aceitos: ${allowed.join(', ')}.`);
    error.status = 400;
    throw error;
  }

  const existing = await alertRepository.getById(id, scope);
  if (!existing) {
    const error = new Error('Alerta não encontrado.');
    error.status = 404;
    throw error;
  }

  return await alertRepository.updateStatus(id, { status, updatedBy: userId });
}

module.exports = {
  generateAlerts,
  listAlerts,
  getAlertById,
  updateAlertStatus
};
