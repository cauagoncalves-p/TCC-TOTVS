// backend/src/controllers/complianceController.js
const complianceRuleRepository = require('../repositories/complianceRuleRepository');
const complianceRunRepository = require('../repositories/complianceRunRepository');
const complianceIssueRepository = require('../repositories/complianceIssueRepository');
const esocialEventRepository = require('../repositories/esocialEventRepository');
const auditLogRepository = require('../repositories/auditLogRepository');
const complianceRunService = require('../services/complianceRunService');

// GET /api/compliance/rules
exports.listRules = async (req, res) => {
  try {
    const { category, isActive } = req.query;
    const rules = await complianceRuleRepository.listRules({
      category,
      isActive: isActive !== undefined ? isActive === 'true' : undefined
    });
    return res.json({ rules });
  } catch (err) {
    console.error('Erro ao listar regras de compliance:', err);
    return res.status(500).json({ error: 'Erro interno ao consultar catálogo de regras.' });
  }
};

// GET /api/compliance/dashboard
exports.getDashboard = async (req, res) => {
  try {
    const scope = req.user.scope;
    const { department } = req.query;

    if (!scope.all) {
      if (scope.isEmpty) {
        return res.json({
          complianceRate: 0,
          analyzedCount: 0,
          openIssuesCount: 0,
          resolvedIssuesCount: 0,
          issuesByPriority: { alta: 0, media: 0, baixa: 0 },
          issuesByRule: [],
          history: [],
          byDepartment: [],
          scopeEmpty: true
        });
      }
      if (department) {
        const inScope = scope.departmentNames.some(
          d => d.localeCompare(department, undefined, { sensitivity: 'accent' }) === 0
        );
        if (!inScope) {
          return res.status(404).json({ error: 'Departamento não encontrado no seu escopo' });
        }
      }
    }

    const dashboard = await complianceRunService.getDashboard({
      department: department || undefined,
      scope
    });

    return res.json(dashboard);
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({ error: err.message || 'Erro interno ao obter dashboard.' });
  }
};

// POST /api/compliance/runs
exports.executeRun = async (req, res) => {
  const { scope, eventCode } = req.body;
  try {
    const result = await complianceRunService.executeRun({
      scope,
      eventCode,
      userId: req.user.id
    });
    return res.status(201).json(result);
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({ error: err.message });
  }
};

// GET /api/compliance/runs
exports.listRuns = async (req, res) => {
  try {
    const limit = req.query.limit ? parseInt(req.query.limit, 10) : 50;
    const runs = await complianceRunRepository.listRuns({ limit });
    return res.json({ runs });
  } catch (err) {
    console.error('Erro ao listar execuções de compliance:', err);
    return res.status(500).json({ error: 'Erro interno ao listar execuções.' });
  }
};

// GET /api/compliance/issues
exports.listIssues = async (req, res) => {
  try {
    const scope = req.user.scope;
    if (!scope.all && scope.isEmpty) {
      return res.json({ issues: [], scopeEmpty: true });
    }

    const { status, priority, eventCode, employeeId, department } = req.query;

    if (!scope.all && department) {
      const inScope = scope.departmentNames.some(
        d => d.localeCompare(department, undefined, { sensitivity: 'accent' }) === 0
      );
      if (!inScope) {
        return res.status(404).json({ error: 'Departamento não encontrado no seu escopo' });
      }
    }

    const issues = await complianceIssueRepository.list({
      status,
      priority,
      eventCode,
      employeeId: employeeId ? parseInt(employeeId, 10) : undefined,
      department,
      scope
    });
    return res.json({ issues, scopeEmpty: Boolean(scope.isEmpty) });
  } catch (err) {
    console.error('Erro ao listar inconsistências:', err);
    return res.status(500).json({ error: 'Erro interno ao listar inconsistências.' });
  }
};

// GET /api/compliance/issues/:id
exports.getIssueById = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const scope = req.user.scope;

    const issue = await complianceIssueRepository.getById(id, scope);
    if (!issue) {
      return res.status(404).json({ error: 'Inconsistência não encontrada' });
    }

    // Auditoria: acessos de gestor a detalhes de pessoas (quem e qual colaborador, sem copiar dados)
    if (req.user.role === 'gestor') {
      await auditLogRepository.log({
        userId: req.user.id,
        action: 'gestor_detalhe_colaborador',
        entityType: 'ComplianceIssue',
        entityId: issue.Id,
        detailsJson: {
          employeeId: issue.EmployeeId,
          department: issue.EmployeeDepartment
        }
      });
    }

    return res.json({ issue });
  } catch (err) {
    console.error('Erro ao consultar inconsistência:', err);
    return res.status(500).json({ error: 'Erro interno ao consultar inconsistência.' });
  }
};

// PATCH /api/compliance/issues/:id
exports.updateIssueStatus = async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { status, resolutionNote } = req.body;
  try {
    const updated = await complianceRunService.updateIssueStatus(id, {
      status,
      resolutionNote,
      userId: req.user.id
    });
    return res.json(updated);
  } catch (err) {
    const code = err.status || 500;
    return res.status(code).json({ error: err.message });
  }
};

// GET /api/compliance/esocial/events
exports.listEsocialEvents = async (req, res) => {
  try {
    const scope = req.user.scope;
    if (!scope.all && scope.isEmpty) {
      return res.json({ events: [], scopeEmpty: true });
    }

    const { status, eventCode, department } = req.query;

    if (!scope.all && department) {
      const inScope = scope.departmentNames.some(
        d => d.localeCompare(department, undefined, { sensitivity: 'accent' }) === 0
      );
      if (!inScope) {
        return res.status(404).json({ error: 'Departamento não encontrado no seu escopo' });
      }
    }

    const events = await esocialEventRepository.listEvents({
      status,
      eventCode,
      department,
      scope
    });
    return res.json({ events, scopeEmpty: Boolean(scope.isEmpty) });
  } catch (err) {
    console.error('Erro ao listar eventos eSocial:', err);
    return res.status(500).json({ error: 'Erro interno ao listar eventos eSocial.' });
  }
};

// GET /api/compliance/esocial/events/:id
exports.getEsocialEventById = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const scope = req.user.scope;

    const event = await esocialEventRepository.getById(id, scope);
    if (!event) {
      return res.status(404).json({ error: 'Evento eSocial não encontrado' });
    }

    if (req.user.role === 'gestor') {
      await auditLogRepository.log({
        userId: req.user.id,
        action: 'gestor_detalhe_colaborador',
        entityType: 'EsocialEvent',
        entityId: event.Id,
        detailsJson: {
          employeeId: event.EmployeeId,
          department: event.EmployeeDepartment
        }
      });
    }

    return res.json({ event });
  } catch (err) {
    console.error('Erro ao consultar evento eSocial:', err);
    return res.status(500).json({ error: 'Erro interno ao consultar evento eSocial.' });
  }
};

// POST /api/compliance/esocial/events/:id/confirm
exports.confirmEsocialEvent = async (req, res) => {
  const id = parseInt(req.params.id, 10);
  try {
    const confirmed = await complianceRunService.confirmEsocialEvent(id, req.user.id);
    return res.json({
      message: 'Evento eSocial confirmado com sucesso (envio simulado registrado).',
      event: confirmed
    });
  } catch (err) {
    const code = err.status || 500;
    return res.status(code).json({ error: err.message });
  }
};

// GET /api/compliance/audit-log
exports.listAuditLog = async (req, res) => {
  try {
    const limit = req.query.limit ? parseInt(req.query.limit, 10) : 50;
    const offset = req.query.offset ? parseInt(req.query.offset, 10) : 0;
    const result = await auditLogRepository.listLogs({ limit, offset });
    return res.json(result);
  } catch (err) {
    console.error('Erro ao listar logs de auditoria:', err);
    return res.status(500).json({ error: 'Erro interno ao listar auditoria.' });
  }
};
