// backend/src/routes/alerts.js
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const requireRole = require('../middlewares/roleMiddleware');
const alertController = require('../controllers/alertController');

// Todas as rotas de alertas exigem autenticação
router.use(authMiddleware);

// POST /api/alerts/generate - Apenas RH (gestor recebe 403)
router.post('/generate', requireRole('rh'), alertController.generate);

// GET /api/alerts?status=&risk=&departmentId= - Lista alertas do escopo
router.get('/', requireRole(['gestor', 'rh']), alertController.list);

// GET /api/alerts/:id - Detalhes do alerta do escopo (404 se fora do escopo)
router.get('/:id', requireRole(['gestor', 'rh']), alertController.getById);

// PATCH /api/alerts/:id - Muda status (apenas RH, gestor é somente leitura -> 403)
router.patch('/:id', requireRole('rh'), alertController.updateStatus);

module.exports = router;
