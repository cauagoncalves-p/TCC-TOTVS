// backend/src/routes/compliance.js
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const requireRole = require('../middlewares/roleMiddleware');
const complianceController = require('../controllers/complianceController');
const knowledgeController = require('../controllers/knowledgeController');

// Todas as rotas de compliance exigem autenticação
router.use(authMiddleware);

// Assistente Trabalhista: restrito a 'rh' (gestor recebe 403 conforme matriz da PARTE 11)
router.post('/assistant/chat', requireRole('rh'), knowledgeController.assistantChat);

// Rotas de leitura permitidas para 'rh' e 'gestor' (com filtro de escopo no controller/repository)
router.get('/dashboard', requireRole(['rh', 'gestor']), complianceController.getDashboard);
router.get('/rules', requireRole(['rh', 'gestor']), complianceController.listRules);
router.get('/issues', requireRole(['rh', 'gestor']), complianceController.listIssues);
router.get('/issues/:id', requireRole(['rh', 'gestor']), complianceController.getIssueById);
router.get('/esocial/events', requireRole(['rh', 'gestor']), complianceController.listEsocialEvents);
router.get('/esocial/events/:id', requireRole(['rh', 'gestor']), complianceController.getEsocialEventById);

// Rotas de alteração / execução / auditoria: restritas estritamente para 'rh' (gestor recebe 403)
router.get('/runs', requireRole('rh'), complianceController.listRuns);
router.post('/runs', requireRole('rh'), complianceController.executeRun);
router.patch('/issues/:id', requireRole('rh'), complianceController.updateIssueStatus);
router.post('/esocial/events/:id/confirm', requireRole('rh'), complianceController.confirmEsocialEvent);
router.get('/audit-log', requireRole('rh'), complianceController.listAuditLog);

module.exports = router;
