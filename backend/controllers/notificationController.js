const Notification = require('../models/Notification');
const catchAsync = require('../utils/catchAsync');
const responseHandler = require('../utils/responseHandler');

const list = catchAsync(async (req, res) => {
  const notifications = await Notification.find({ user: req.user.id }).sort({ createdAt: -1 }).limit(50);
  responseHandler.success(res, notifications);
});

const markRead = catchAsync(async (req, res) => {
  const notification = await Notification.findOneAndUpdate({ _id: req.params.id, user: req.user.id }, { $set: { readAt: new Date() } }, { new: true });
  if (!notification) return responseHandler.error(res, 'Notificación no encontrada.', 404);
  responseHandler.success(res, notification);
});

const markAllRead = catchAsync(async (req, res) => {
  await Notification.updateMany({ user: req.user.id, readAt: { $exists: false } }, { $set: { readAt: new Date() } });
  responseHandler.success(res, null, 'Notificaciones marcadas como leídas.');
});

module.exports = { list, markRead, markAllRead };
