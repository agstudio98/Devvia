const express = require('express');
const router = express.Router();
const { getJobs, getJobDetails, createJob, getPendingJobs, reviewJob, requireTalentAdmin } = require('../controllers/jobController');
const { protect } = require('../middleware/auth');

/**
 * RUTAS DE EMPLEOS
 */

/**
 * @route   GET /api/v1/jobs
 * @desc    Obtiene todas las vacantes activas.
 * @access  Público
 */
router.get('/', getJobs);
router.post('/', protect, createJob);
router.get('/moderation/pending', protect, requireTalentAdmin, getPendingJobs);
router.patch('/moderation/:id', protect, requireTalentAdmin, reviewJob);

/**
 * @route   GET /api/v1/jobs/:id
 * @desc    Obtiene el detalle de una vacante específica.
 * @access  Público
 */
router.get('/:id', getJobDetails);

module.exports = router;
