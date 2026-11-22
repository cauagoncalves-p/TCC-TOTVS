// backend/src/routes/obligations.js
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const requireRole = require('../middlewares/roleMiddleware');

router.use(authMiddleware);

// Calendário de obrigações: restrito a 'rh' (gestor e colaborador recebem 403 conforme matriz PARTE 11)
router.use(requireRole('rh'));

router.get('/', (req, res) => {
  return res.json({ obligations: [] });
});

module.exports = router;
