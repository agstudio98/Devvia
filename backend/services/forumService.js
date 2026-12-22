const Post = require('../models/Post');
const Comment = require('../models/Comment');

const tagRules = [
  { tag: 'Flujo de usuarios', terms: ['flujo', 'usuario', 'recorrido', 'onboarding', 'registro', 'login', 'navegacion', 'navegación'] },
  { tag: 'Visualizaciones', terms: ['visualizacion', 'visualización', 'visualizaciones', 'dashboard', 'grafico', 'gráfico', 'chart', 'datos', 'metricas', 'métricas'] },
  { tag: 'Interfaz', terms: ['interfaz', 'ui', 'ux', 'diseño', 'diseno', 'accesibilidad', 'responsive'] },
  { tag: 'Rendimiento', terms: ['rendimiento', 'performance', 'velocidad', 'optimizar', 'carga'] },
  { tag: 'Frontend', terms: ['frontend', 'react', 'typescript', 'css', 'javascript'] },
  { tag: 'Backend', terms: ['backend', 'api', 'servidor', 'base de datos', 'mongodb', 'autenticacion', 'autenticación'] },
  { tag: 'Comunidad', terms: ['comunidad', 'ayuda', 'feedback', 'experiencia', 'compartir'] }
];

const inferTags = ({ title = '', content = '' }) => {
  const text = `${title} ${content}`.toLocaleLowerCase('es');
  const tags = tagRules
    .filter(({ terms }) => terms.some(term => text.includes(term)))
    .map(({ tag }) => tag);
  return tags.length ? tags : ['Flujo de usuarios'];
};

const validatePostContent = (content) => {
  const length = typeof content === 'string' ? content.trim().length : 0;
  if (length < 50 || length > 150) {
    const error = new Error('El contenido debe tener entre 50 y 150 caracteres');
    error.statusCode = 400;
    throw error;
  }
};

/**
 * SERVICIO DE FORO (REFINADO)
 * 
 * Gestiona la lógica de las publicaciones con un enfoque en la robustez
 * para evitar fallos en el frontend.
 */

const getAllPosts = async () => {
  const posts = await Post.find().sort({ createdAt: -1 }).populate('author', 'nombre avatar');
  return posts || [];
};

const getPostDetails = async (postId, userId) => {
  const post = await Post.findById(postId).populate('author', 'nombre avatar');
  if (!post) {
    throw new Error('Post not found');
  }
  
  if (userId && !post.views.some(viewerId => viewerId.toString() === userId.toString())) {
    post.views.push(userId);
    await post.save();
  }

  const comments = await Comment.find({ post: postId }).sort({ createdAt: 1 }).populate('user', 'nombre avatar');
  return { post, comments: comments || [] };
};

const createPost = async (userId, postData) => {
  validatePostContent(postData.content);
  const post = await Post.create({
    title: postData.title,
    content: postData.content,
    tags: inferTags(postData),
    authorName: postData.authorName,
    author: userId
  });
  return post;
};

const updatePost = async (userId, postId, postData) => {
  validatePostContent(postData.content);
  const post = await Post.findById(postId);
  if (!post) {
    throw new Error('Post not found');
  }

  if (post.author.toString() !== userId) {
    const error = new Error('No tienes permiso para editar este post');
    error.statusCode = 403;
    throw error;
  }

  const updatedPost = await Post.findByIdAndUpdate(postId, {
    title: postData.title,
    content: postData.content,
    tags: inferTags(postData),
  }, {
    new: true,
    runValidators: true
  });

  return updatedPost;
};

const deletePost = async (userId, postId) => {
  const post = await Post.findById(postId);
  if (!post) {
    throw new Error('Post not found');
  }

  if (post.author.toString() !== userId) {
    const error = new Error('No tienes permiso para eliminar este post');
    error.statusCode = 403;
    throw error;
  }

  await Post.findByIdAndDelete(postId);
  await Comment.deleteMany({ post: postId });
  
  return { id: postId };
};

const addComment = async (userId, { postId, text, authorName, avatar }) => {
  if (!text || !postId) {
    throw new Error('Contenido y ID de post son requeridos');
  }

  const comment = await Comment.create({
    post: postId,
    user: userId,
    authorName,
    text,
    avatar
  });
  
  return comment;
};

const updateComment = async (userId, commentId, text) => {
  if (!text) {
    throw new Error('El contenido del comentario es requerido');
  }

  const comment = await Comment.findById(commentId);
  if (!comment) {
    throw new Error('Comentario no encontrado');
  }

  if (comment.user.toString() !== userId) {
    const error = new Error('No tienes permiso para editar este comentario');
    error.statusCode = 403;
    throw error;
  }

  comment.text = text;
  await comment.save();
  return comment;
};

const deleteComment = async (userId, commentId) => {
  const comment = await Comment.findById(commentId);
  if (!comment) {
    throw new Error('Comentario no encontrado');
  }

  if (comment.user.toString() !== userId) {
    const error = new Error('No tienes permiso para eliminar este comentario');
    error.statusCode = 403;
    throw error;
  }

  await Comment.findByIdAndDelete(commentId);
  return { id: commentId };
};

const ratePost = async (userId, postId, stars) => {
  if (stars < 1 || stars > 5) {
    throw new Error('La calificación debe estar entre 1 y 5');
  }

  const post = await Post.findById(postId);
  if (!post) {
    throw new Error('Post not found');
  }

  post.ratings = post.ratings.filter(r => r.user.toString() !== userId);
  post.ratings.push({ user: userId, stars });
  
  const sum = post.ratings.reduce((acc, r) => acc + r.stars, 0);
  post.averageRating = sum / post.ratings.length;

  await post.save();
  return { averageRating: post.averageRating };
};

module.exports = {
  getAllPosts,
  getPostDetails,
  createPost,
  updatePost,
  deletePost,
  addComment,
  updateComment,
  deleteComment,
  ratePost
};
