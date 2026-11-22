// backend/src/controllers/alertController.js
const alertService = require('../services/alertService');

exports.generate = async (req, res) => {
  try {
    const result = await alertService.generateAlerts();
    return res.status(200).json({
      message: 'Motor de regras executado com sucesso.',
      ...result
    });
  } catch (err) {
    console.error('Erro ao gerar alertas:', err);
    return res.status(500).json({ error: 'Erro interno ao processar motor de regras de alertas.' });
  }
};

exports.list = async (req, res) => {
  try {
    const scope = req.user.scope;
    if (!scope.all && scope.isEmpty) {
      return res.json({ alerts: [], scopeEmpty: true });
    }

    const { status, risk, departmentId } = req.query;

    if (!scope.all && departmentId) {
      const numId = parseInt(departmentId, 10);
      if (!scope.departmentIds.includes(numId)) {
        return res.status(404).json({ error: 'Departamento não encontrado no seu escopo' });
      }
    }

    const alerts = await alertService.listAlerts({
      status,
      risk,
      departmentId: departmentId ? parseInt(departmentId, 10) : undefined,
      scope
    });
    return res.json({ alerts, scopeEmpty: Boolean(scope.isEmpty) });
  } catch (err) {
    console.error('Erro ao listar alertas:', err);
    return res.status(500).json({ error: 'Erro interno ao listar alertas.' });
  }
};

exports.getById = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const scope = req.user.scope;

    const alert = await alertService.getAlertById(id, scope);
    if (!alert) {
      return res.status(404).json({ error: 'Alerta não encontrado' });
    }

    return res.json({ alert });
  } catch (err) {
    console.error('Erro ao buscar alerta:', err);
    return res.status(500).json({ error: 'Erro interno ao buscar alerta.' });
  }
};

exports.updateStatus = async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { status } = req.body;

  try {
    const updated = await alertService.updateAlertStatus(id, status, req.user.id, req.user.scope);
    return res.json(updated);
  } catch (err) {
    const code = err.status || 500;
    return res.status(code).json({ error: err.message });
  }
};
