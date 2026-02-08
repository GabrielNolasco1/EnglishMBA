const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// SCHEMA LANGUAGE
const languageSchema = new mongoose.Schema({
  code: {
    type: String, required: true, unique: true,
    validate: {
      validator: function (v) { return /^[a-z]{2}-[A-Z]{2}$/.test(v); },
      message: props => `${props.value} não é um código de idioma válido (ex: en-US)`
    }
  },
  name: { type: String, required: true },
  created_date: { type: Date, default: Date.now }
});

// SCHEMA USER
const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, trim: true, lowercase: true },
  password: { type: String },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  full_name: { type: String, trim: true },
  created_date: { type: Date, default: Date.now },
  languageKnow: {
    language: { type: mongoose.Schema.Types.ObjectId, ref: 'Language' },
    proficiency: { type: String, enum: ['beginner', 'intermediate', 'advanced', 'fluent', 'native'] }
  },
  languageTarget: {
    language: { type: mongoose.Schema.Types.ObjectId, ref: 'Language' },
    proficiency: { type: String, enum: ['beginner', 'intermediate', 'advanced', 'fluent', 'native'] }
  },
  googleId: { type: String, unique: true, sparse: true },
  avatar: { type: String },
  auth_method: { type: String, enum: ['email', 'google'], default: 'email' }
});

// No método comparePassword, ajuste para lidar com usuários Google
userSchema.methods.comparePassword = async function (password) {
  // Se usuário fez login com Google e não tem senha
  if (this.auth_method === 'google' && !this.password) {
    throw new Error('Este usuário usa login social');
  }

  if (!this.password) {
    throw new Error('Senha não definida');
  }

  return await bcrypt.compare(password, this.password);
};

userSchema.pre('save', async function (next) {
  if (this.isModified('password') && this.password) {  // ✅ checa se existe
    this.password = await bcrypt.hash(this.password, 10);
  }
  next();
});

userSchema.methods.comparePassword = function (password) {
  return bcrypt.compare(password, this.password);
};

// SCHEMA COLEÇÃO
const collectionSchema = new mongoose.Schema({
  language_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Language', required: true },
  title: { type: String, required: true, trim: true },
  description: { type: String, trim: true },
  source_type: { type: String, enum: ['movie', 'tv_show', 'custom'], default: 'movie' },
  total_cards: { type: Number, default: 0 },
  learned_cards: { type: Number, default: 0 },
  favorite_cards: { type: Number, default: 0 },
  cover_image: { type: String },
  created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  created_date: { type: Date, default: Date.now },
  updated_date: { type: Date, default: Date.now }
});

// SCHEMA CARD
const cardSchema = new mongoose.Schema({
  collection_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Collection', required: true },
  translated_text: { type: String, required: true, trim: true },
  original_text: { type: String, required: true, trim: true },
  timestamp_start: { type: String },
  timestamp_end: { type: String },
  order_index: { type: Number, required: true },
  is_learned: { type: Boolean, default: false },
  is_favorite: { type: Boolean, default: false },
  difficulty_level: { type: String, enum: ['easy', 'medium', 'hard'], default: 'medium' },
  created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  created_date: { type: Date, default: Date.now },
  updated_date: { type: Date, default: Date.now }
});

// SCHEMA REVIEW
const reviewCardSchema = new mongoose.Schema({
  card_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Card', required: true, unique: true },
  collection_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Collection', required: true },
  translated_text: { type: String, required: true, trim: true },
  original_text: { type: String, required: true, trim: true },

  // Campos do FSRS
  difficulty: { type: Number, default: 5.0, min: 1.0, max: 10.0 },
  stability: { type: Number, default: 1.0, min: 0.1 },
  elapsed_days: { type: Number, default: 0 },
  scheduled_days: { type: Number, default: 0 },
  reps: { type: Number, default: 0 },
  lapses: { type: Number, default: 0 },
  state: { type: Number, default: 0, min: 0, max: 3 },// 0=new, 1=learning, 2=review, 3=relearning
  next_review_date: { type: Date, required: true },
  last_review_date: { type: Date },
  created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  created_date: { type: Date, default: Date.now },
  updated_date: { type: Date, default: Date.now }
});

// Índices para melhor performance
reviewCardSchema.index({ created_by: 1, next_review_date: 1 });
reviewCardSchema.index({ card_id: 1, created_by: 1 });

// SCHEMA STUDY SESSION
const studySessionSchema = new mongoose.Schema({
  collection_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Collection', required: true },
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  cards_learned: { type: Number, default: 0 },
  cards_favorited: { type: Number, default: 0 },
  study_time_minutes: { type: Number, default: 0 },
  session_type: { type: String, enum: ['new_cards', 'review', 'mixed'], default: 'new_cards' },
  created_date: { type: Date, default: Date.now }
});

// SCHEMA LESSON
const lessonSchema = new mongoose.Schema({
  language_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Language', required: true },
  title: { type: String, required: true, trim: true },
  description: { type: String, trim: true },
  content: { type: String, required: true },
  level: { type: String, enum: ['beginner', 'intermediate', 'advanced'], required: true },
  theme: { type: String, required: true, trim: true },
  order_index: { type: Number, required: true },
  estimated_duration: { type: Number, default: 10 },
  is_active: { type: Boolean, default: true },
  created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  created_date: { type: Date, default: Date.now },
  updated_date: { type: Date, default: Date.now }
});

// SCHEMA EXERCISE
const exerciseSchema = new mongoose.Schema({
  lesson_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Lesson', required: true },
  title: { type: String, required: true, trim: true },
  type: { type: String, enum: ['multiple_choice', 'fill_blank', 'translation', 'ordering'], required: true },
  question: { type: String, required: true },
  options: [{ type: String }],
  correct_answer: { type: String, required: true },
  explanation: { type: String },
  order_index: { type: Number, required: true },
  difficulty_level: { type: String, enum: ['easy', 'medium', 'hard'], default: 'medium' },
  created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  created_date: { type: Date, default: Date.now },
  updated_date: { type: Date, default: Date.now }
});

// SCHEMA USER PROGRESS
const userProgressSchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  lesson_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Lesson' },
  exercise_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Exercise' },
  progress_type: { type: String, enum: ['lesson_completed', 'exercise_completed', 'exercise_attempted'], required: true },
  is_correct: { type: Boolean },
  user_answer: { type: String },
  time_spent: { type: Number, default: 0 },
  created_date: { type: Date, default: Date.now }
});


// SCHEMA USER SUBTITLE
const subtitleSchema = new mongoose.Schema({
  // Identificação do conteúdo
  name: { type: String, required: true, trim: true, index: true },
  season: { type: Number, min: 0, index: true },
  episode: { type: Number, min: 0, index: true },
  year: { type: Number, min: 1900, index: true },
  language: {
    type: String, required: true, validate: {
      validator: function (v) {
        return /^[a-z]{2}(-[A-Z]{2})?$/.test(v);
      },
      message: 'Formato de idioma inválido (ex: en, en-US, pt-BR)'
    },
    index: true
  },

  // Metadados do arquivo
  file_name: { type: String, required: true },
  file_path: { type: String, required: true },
  file_size: { type: Number }, // em bytes
  encoding: { type: String, default: 'utf-8' },

  // Metadados da legenda
  total_entries: { type: Number, default: 0 },
  duration_minutes: { type: Number },
  frame_rate: { type: Number },

  // Informações de origem
  source: {
    type: String,
    enum: ['opensubtitles', 'upload', 'manual'],
    default: 'opensubtitles'
  },
  external_id: { type: String }, // ID no OpenSubtitles
  download_count: { type: Number, default: 0 },
  upload_date: { type: Date },

  // Estatísticas
  is_hearing_impaired: { type: Boolean, default: false },
  is_hd: { type: Boolean, default: false },
  from_trusted: { type: Boolean, default: false },

  // Controle
  is_active: { type: Boolean, default: true },
  created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  created_date: { type: Date, default: Date.now },
  last_accessed: { type: Date, default: Date.now },
  access_count: { type: Number, default: 0 }
});

// Índice composto para buscas eficientes
subtitleSchema.index({
  name: 1,
  season: 1,
  episode: 1,
  language: 1
});

subtitleSchema.index({
  name: 1,
  year: 1,
  language: 1
});

// Método para atualizar estatísticas de acesso
subtitleSchema.methods.updateAccess = function () {
  this.last_accessed = new Date();
  this.access_count += 1;
  return this.save();
};

// Método estático para buscar legendas
subtitleSchema.statics.findSubtitle = function (params) {
  const { name, season, episode, year, language } = params;

  const query = {
    name: new RegExp(name, 'i'),
    language: language,
    is_active: true
  };

  if (season !== undefined) query.season = season;
  if (episode !== undefined) query.episode = episode;
  if (year !== undefined) query.year = year;

  return this.findOne(query);
};



// EXPORTAR MODELS
const User = mongoose.model('User', userSchema);
const Collection = mongoose.model('Collection', collectionSchema);
const Card = mongoose.model('Card', cardSchema);
const ReviewCard = mongoose.model('ReviewCard', reviewCardSchema);
const StudySession = mongoose.model('StudySession', studySessionSchema);
const Language = mongoose.model('Language', languageSchema);
const Lesson = mongoose.model('Lesson', lessonSchema);
const Exercise = mongoose.model('Exercise', exerciseSchema);
const UserProgress = mongoose.model('UserProgress', userProgressSchema);
const Subtitle = mongoose.model('Subtitle', subtitleSchema);

module.exports = {
  User,
  Collection,
  Card,
  ReviewCard,
  StudySession,
  Language,
  Lesson,
  Exercise,
  UserProgress,
  Subtitle,
};
