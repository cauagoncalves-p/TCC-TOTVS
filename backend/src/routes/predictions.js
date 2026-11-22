// backend/src/routes/predictions.js
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const requireRole = require('../middlewares/roleMiddleware');

router.use(authMiddleware);

// GET /api/predictions - Leituras do escopo
router.get('/', requireRole(['rh', 'gestor']), (req, res) => {
  const scope = req.user.scope;
  if (!scope.all && scope.isEmpty) {
    return res.json({ predictions: [], scopeEmpty: true });
  }
  return res.json({ predictions: [], scopeEmpty: false });
});

// POST /api/predictions/run - Apenas RH (gestor recebe 403)
router.post('/run', requireRole('rh'), (req, res) => {
  return res.status(200).json({ message: 'Previsões executadas com sucesso.' });
});

module.exports = router;
