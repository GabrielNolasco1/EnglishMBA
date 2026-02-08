const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
// const rateLimit = require('express-rate-limit');
const passport = require('passport');
const session = require('express-session');
require('dotenv').config();
require('./config/googleStrategy');

const app = express();

// Middleware de segurança
app.use(helmet());
app.use(cors({
  origin: [process.env.FRONTEND_URL || 'http://localhost:3000',
    'http://localhost:8081'],
  credentials: true
}));

// // Rate limiting
// const limiter = rateLimit({
//   windowMs: 15 * 60 * 1000,
//   max: 100,
//   message: 'Muitas requisições, tente novamente em 15 minutos'
// });
// app.use('/api', limiter);

// Parsing do body
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.use(session({
  secret: process.env.SESSION_SECRET || "chave_super_secreta",
  resave: false,
  saveUninitialized: true,
  cookie: { secure: false } // true só em produção com HTTPS
}));

app.use(passport.initialize());
app.use(passport.session());

// Criar pasta de uploads se não existir
const fs = require('fs');
if (!fs.existsSync('uploads/temp')) {
  fs.mkdirSync('uploads/temp', { recursive: true });
}

// Conectar ao MongoDB
mongoose.connect(process.env.MONGODB_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true
})
  .then(() => console.log('MongoDB conectado com sucesso'))
  .catch(err => console.error('Erro ao conectar MongoDB:', err));

// Rotas
app.use('/api', require('./routes'));
app.get('/', (req, res) => res.send('Backend ok!'));

// Middleware de erro
app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).json({ error: 'Erro interno do servidor' });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Servidor rodando na porta ${PORT}`);
});

module.exports = app;
