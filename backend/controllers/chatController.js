const Conversation = require('../models/Conversation');
const catchAsync = require('../utils/catchAsync');
const responseHandler = require('../utils/responseHandler');

const listConversations = catchAsync(async (req, res) => {
  const conversations = await Conversation.find({ participants: req.user.id }).sort({ updatedAt: -1 }).populate('participants', 'nombre apellido avatar').populate('job', 'title company');
  responseHandler.success(res, conversations);
});

const getConversation = catchAsync(async (req, res) => {
  const conversation = await Conversation.findOne({ _id: req.params.id, participants: req.user.id }).populate('participants', 'nombre apellido avatar').populate('messages.sender', 'nombre avatar').populate('job', 'title company');
  if (!conversation) return responseHandler.error(res, 'Conversación no encontrada.', 404);
  responseHandler.success(res, conversation);
});

const acceptInvitation = catchAsync(async (req, res) => {
  const conversation = await Conversation.findOneAndUpdate({ _id: req.params.id, participants: req.user.id, status: 'pending' }, { $set: { status: 'accepted' } }, { new: true });
  if (!conversation) return responseHandler.error(res, 'La invitación no existe o ya fue aceptada.', 404);
  const Notification = require('../models/Notification');
  const applicant = conversation.participants.find(id => id.toString() !== req.user.id);
  await Notification.create({ user: applicant, type: 'chat_invitation', title: 'Invitación aceptada', message: 'El autor del puesto aceptó tu invitación. Ya pueden conversar.', conversation: conversation._id });
  responseHandler.success(res, conversation, 'Invitación aceptada. Ya pueden chatear.');
});

const sendMessage = catchAsync(async (req, res) => {
  const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
  if (!text || text.length > 5000) return responseHandler.error(res, 'El mensaje debe tener entre 1 y 5000 caracteres.', 400);
  const conversation = await Conversation.findOne({ _id: req.params.id, participants: req.user.id, status: 'accepted' });
  if (!conversation) return responseHandler.error(res, 'No tenés acceso a este chat o la invitación sigue pendiente.', 403);
  conversation.messages.push({ sender: req.user.id, text });
  await conversation.save();
  const message = conversation.messages[conversation.messages.length - 1];
  const recipient = conversation.participants.find(id => id.toString() !== req.user.id);
  const Notification = require('../models/Notification');
  const User = require('../models/User');
  const sender = await User.findById(req.user.id).select('nombre');
  await Notification.create({ user: recipient, type: 'chat_invitation', title: `Mensaje de ${sender?.nombre || 'un miembro'}`, message: text.slice(0, 120), conversation: conversation._id });
  responseHandler.success(res, message, 'Mensaje enviado.', 201);
});

module.exports = { listConversations, getConversation, acceptInvitation, sendMessage };
