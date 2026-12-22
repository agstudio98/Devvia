const jobService = require('../services/jobService');
const catchAsync = require('../utils/catchAsync');
const responseHandler = require('../utils/responseHandler');
const Job = require('../models/Job');
const User = require('../models/User');

/**
 * CONTROLADOR DE EMPLEOS
 */

const getJobs = catchAsync(async (req, res) => {
  const jobs = await jobService.getAllJobs();
  responseHandler.success(res, jobs);
});

const getJobDetails = catchAsync(async (req, res) => {
  const job = await jobService.getJobById(req.params.id);
  responseHandler.success(res, job);
});

const createJob = catchAsync(async (req, res) => {
  const { title, company, location, salary, description, tags = [], type = 'Full-time' } = req.body;
  if (![title, company, location, salary, description].every(value => typeof value === 'string' && value.trim())) {
    return responseHandler.error(res, 'Completá todos los campos obligatorios.', 400);
  }
  if (!Array.isArray(tags) || !['Full-time', 'Part-time', 'Contract'].includes(type)) {
    return responseHandler.error(res, 'Los datos del puesto no son válidos.', 400);
  }
  const job = await Job.create({ title: title.trim(), company: company.trim(), location: location.trim(), salary: salary.trim(), description: description.trim(), tags: tags.map(tag => String(tag).trim()).filter(Boolean), type, postedBy: req.user.id, status: 'pending', active: false });
  responseHandler.success(res, job, 'Puesto enviado para revisión.', 201);
});

const getPendingJobs = catchAsync(async (req, res) => {
  const jobs = await Job.find({ status: 'pending' }).sort({ createdAt: 1 }).populate('postedBy', 'nombre apellido email');
  responseHandler.success(res, jobs);
});

const reviewJob = catchAsync(async (req, res) => {
  const { decision, note = '' } = req.body;
  if (!['approve', 'reject'].includes(decision)) return responseHandler.error(res, 'Decisión no válida.', 400);
  const job = await Job.findOneAndUpdate(
    { _id: req.params.id, status: 'pending' },
    { $set: { status: decision === 'approve' ? 'approved' : 'rejected', active: decision === 'approve', reviewedBy: req.user.id, reviewedAt: new Date(), reviewNote: String(note).trim() } },
    { new: true, runValidators: true }
  );
  if (!job) return responseHandler.error(res, 'El puesto no existe o ya fue revisado.', 404);
  responseHandler.success(res, job, decision === 'approve' ? 'Puesto aprobado.' : 'Puesto rechazado.');
});

const requireTalentAdmin = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.id).select('email');
  const adminEmail = (process.env.DEVVIA_ADMIN_EMAIL || 'agustinnicolasgallardorios@gmail.com').toLowerCase();
  if (!user || user.email.toLowerCase() !== adminEmail) return responseHandler.error(res, 'No autorizado.', 403);
  next();
});

module.exports = { getJobs, getJobDetails, createJob, getPendingJobs, reviewJob, requireTalentAdmin };
