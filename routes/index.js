// routes/index.js
const express = require('express');
const router = express.Router();
const { auth, adminAuth } = require('../middleware/auth');
const multer = require('multer');
const upload = multer({ dest: 'uploads/temp/' });

// Importar controllers
const AuthController = require('../controllers/AuthController');
const CollectionController = require('../controllers/CollectionController');
const CardController = require('../controllers/CardController');
const StudySessionController = require('../controllers/StudySessionController');
const FSRSController = require('../controllers/FSRSController');
const LessonController = require('../controllers/LessonController');
const ExerciseController = require('../controllers/ExerciseController');
const UserProgressController = require('../controllers/UserProgressController');
const LanguageController = require('../controllers/LanguageController');
const UserController = require('../controllers/UserController');
const UploadController = require('../controllers/UploadController');
const OpenSubtitlesController = require('../controllers/OpenSubtitlesController'); // NOVO

// ===== ROTAS DE UPLOAD E SUBTÍTULOS =====
router.post('/upload/subtitle', auth, upload.single('file'), (req, res, next) =>
  UploadController.processUpload(req, res, next)
);

router.get('/upload/health', (req, res) =>
  UploadController.healthCheck(req, res)
);

// ===== ROTAS OPENSUBTITLES (ATUALIZADAS) =====
router.post('/subtitles/search', auth, (req, res, next) =>
  OpenSubtitlesController.searchSubtitles(req, res, next)
);

router.post('/subtitles/download-process', auth, (req, res, next) =>
  OpenSubtitlesController.downloadAndProcess(req, res, next)
);

router.post('/subtitles/auto-process', auth, (req, res, next) =>
  OpenSubtitlesController.searchAndProcessBest(req, res, next)
);

router.post('/subtitles/reuse', auth, (req, res, next) =>
  OpenSubtitlesController.reuseSubtitle(req, res, next)
);

router.get('/subtitles/health', auth, (req, res) =>
  OpenSubtitlesController.healthCheck(req, res)
);

// ===== ROTAS DE AUTENTICAÇÃO =====
router.post('/auth/register', AuthController.register);
router.post('/auth/login', AuthController.login);
router.get('/auth/google', AuthController.googleAuth);
router.get('/auth/google/callback', AuthController.googleCallback);
router.post('/auth/google-mobile', AuthController.googleMobileLogin);

// ===== ROTAS DE IDIOMAS =====
router.get('/languages', auth, LanguageController.list);
router.post('/languages', auth, adminAuth, LanguageController.create);
router.put('/languages/:id', auth, adminAuth, LanguageController.update);
router.delete('/languages/:id', auth, adminAuth, LanguageController.delete);

// ===== ROTAS DE USUÁRIOS =====
router.get('/users/me', auth, UserController.getMe);
router.put('/users/me', auth, UserController.updateMe);
router.post('/users/:userId/language/know/:languageId', UserController.addKnownLanguage);
router.post('/users/:userId/language/target/:languageId', UserController.addTargetLanguage);
router.put('/users/:userId/proficiency/:languageType', UserController.updateProficiency);

// ===== ROTAS DE COLEÇÕES =====
router.get('/collections', auth, CollectionController.list);
router.post('/collections', auth, CollectionController.create);
router.put('/collections/:id', auth, CollectionController.update);
router.delete('/collections/:id', auth, CollectionController.delete);
router.get('/collections/:id/stats', auth, CollectionController.getStats);
router.get('/collections/:id/', auth, CollectionController.findById);

// ===== ROTAS DE CARDS =====
router.get('/cards', auth, CardController.list);
router.post('/cards/bulk', auth, CardController.bulkCreate);
router.put('/cards/:id', auth, CardController.update);

// ===== ROTAS DE SESSÃO DE ESTUDO =====
router.post('/study-sessions', auth, StudySessionController.create);
router.get('/study-sessions', auth, StudySessionController.list);

// ===== ROTAS DE REVISÃO (FSRS) =====
router.get('/fsrs/all-cards', auth, FSRSController.getAllCards);
router.get('/fsrs/due-cards', auth, FSRSController.getDueCards);
router.put('/fsrs/review', auth, FSRSController.processReview);
router.post('/fsrs/cards', auth, FSRSController.createReviewCard);
router.get('/fsrs/stats', auth, FSRSController.getUserStats);

// ===== ROTAS DE LIÇÕES =====
router.get('/lessons', auth, LessonController.list);
router.get('/lessons/:id', auth, LessonController.getById);
router.post('/lessons', auth, adminAuth, LessonController.create);
router.put('/lessons/:id', auth, adminAuth, LessonController.update);
router.delete('/lessons/:id', auth, adminAuth, LessonController.delete);

// ===== ROTAS DE EXERCÍCIOS =====
router.get('/lessons/:lessonId/exercises', auth, ExerciseController.listByLesson);
router.post('/exercises', auth, adminAuth, ExerciseController.create);
router.put('/exercises/:id', auth, adminAuth, ExerciseController.update);
router.delete('/exercises/:id', auth, adminAuth, ExerciseController.delete);

// ===== ROTAS DE PROGRESSO =====
router.post('/progress', auth, UserProgressController.recordProgress);
router.get('/progress/summary', auth, UserProgressController.getSummary);

module.exports = router;
