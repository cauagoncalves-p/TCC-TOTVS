// backend/src/controllers/analyticsController.js
const analyticsService = require('../services/analyticsService');

exports.getDepartments = async (req, res) => {
  try {
    const scope = req.user.scope;
    const departments = await analyticsService.getDepartments(scope);
    return res.json({
      departments,
      scopeEmpty: Boolean(scope.isEmpty)
    });
  } catch (err) {
    console.error('Erro ao listar departamentos:', err);
    return res.status(500).json({ error: 'Erro interno ao listar departamentos.' });
  }
};

exports.getSummary = async (req, res) => {
  try {
    const scope = req.user.scope;
    const { from, to, departmentId } = req.query;

    if (!scope.all) {
      if (scope.isEmpty) {
        return res.json({
          period: { from: null, to: null, monthsCount: 0 },
          departmentId: null,
          cards: {
            absenceRate: { value: 0, unit: '%', delta: null },
            overtimePerEmployee: { value: 0, unit: 'h/colaborador', delta: null },
            turnoverRate: { value: 0, unit: '%', delta: null },
            activeAlerts: { value: 0, unit: 'alertas' }
          },
          totals: {
            avgHeadcount: 0,
            totalAbsenceDays: 0,
            totalOvertimeHours: 0,
            totalHires: 0,
            totalTerminations: 0
          },
          scopeEmpty: true
        });
      }
      if (departmentId) {
        const numId = parseInt(departmentId, 10);
        if (!scope.departmentIds.includes(numId)) {
          return res.status(404).json({ error: 'Departamento não encontrado no seu escopo' });
        }
      }
    }

    const summary = await analyticsService.getSummary({
      from,
      to,
      departmentId: departmentId ? parseInt(departmentId, 10) : undefined,
      scope
    });
    return res.json({ ...summary, scopeEmpty: Boolean(scope.isEmpty) });
  } catch (err) {
    console.error('Erro ao obter resumo de analytics:', err);
    return res.status(500).json({ error: 'Erro interno ao obter resumo de analytics.' });
  }
};

exports.getTimeseries = async (req, res) => {
  try {
    const scope = req.user.scope;
    const { from, to, departmentId } = req.query;

    if (!scope.all) {
      if (scope.isEmpty) {
        return res.json({ timeseries: [], scopeEmpty: true });
      }
      if (departmentId) {
        const numId = parseInt(departmentId, 10);
        if (!scope.departmentIds.includes(numId)) {
          return res.status(404).json({ error: 'Departamento não encontrado no seu escopo' });
        }
      }
    }

    const timeseries = await analyticsService.getTimeseries({
      from,
      to,
      departmentId: departmentId ? parseInt(departmentId, 10) : undefined,
      scope
    });
    return res.json({ timeseries, scopeEmpty: Boolean(scope.isEmpty) });
  } catch (err) {
    console.error('Erro ao obter série temporal:', err);
    return res.status(500).json({ error: 'Erro interno ao obter série temporal.' });
  }
};

exports.getByDepartment = async (req, res) => {
  try {
    const scope = req.user.scope;
    if (!scope.all && scope.isEmpty) {
      return res.json({ month: null, departments: [], scopeEmpty: true });
    }

    const { month } = req.query;
    const departmentsMetrics = await analyticsService.getByDepartment(month, scope);
    return res.json({
      month: month || departmentsMetrics[0]?.MonthRef || null,
      departments: departmentsMetrics,
      scopeEmpty: Boolean(scope.isEmpty)
    });
  } catch (err) {
    console.error('Erro ao obter métricas por departamento:', err);
    return res.status(500).json({ error: 'Erro interno ao obter comparativo de departamentos.' });
  }
};

exports.getHotspots = async (req, res) => {
  try {
    const scope = req.user.scope;
    if (!scope.all && scope.isEmpty) {
      return res.json({ hotspots: [], scopeEmpty: true });
    }

    const hotspots = await analyticsService.getHotspots(scope);
    return res.json({ hotspots, scopeEmpty: Boolean(scope.isEmpty) });
  } catch (err) {
    console.error('Erro ao obter hotspots:', err);
    return res.status(500).json({ error: 'Erro interno ao obter ranking de risco.' });
  }
};
