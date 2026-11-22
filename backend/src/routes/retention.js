// backend/src/routes/retention.js
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const requireRole = require('../middlewares/roleMiddleware');
const retentionController = require('../controllers/retentionController');

// Middleware de verificação da feature flag para gestores
function checkRetentionGestorEnabled(req, res, next) {
  if (req.user?.role === 'gestor') {
    const isEnabled = process.env.RETENTION_GESTOR_ENABLED !== 'false';
    if (!isEnabled) {
      return res.status(403).json({ error: 'Acesso ao acompanhamento individual desabilitado para gestores.' });
    }
  }
  next();
}

router.use(authMiddleware);
router.use(checkRetentionGestorEnabled);

// Leitura do acompanhamento individual: liberada para RH e Gestor (com escopo estrito)
router.get('/employees', requireRole(['rh', 'gestor']), retentionController.getEmployees);
router.get('/employees/:id', requireRole(['rh', 'gestor']), retentionController.getEmployeeById);
router.get('/summary', requireRole(['rh', 'gestor']), retentionController.getSummary);
router.get('/config', requireRole(['rh', 'gestor']), retentionController.getConfig);

// Operações de escrita e recálculo: RESTRITAS ao RH (Gestor e Colaborador recebem 403)
router.post('/employees/:id/follow-ups', requireRole(['rh']), retentionController.addFollowUp);
router.post('/recalculate', requireRole(['rh']), retentionController.recalculate);

// Gabarito de testes (restrito ao RH)
router.get('/gabarito-check', requireRole(['rh']), retentionController.getGabaritoComparison);

module.exports = router;
