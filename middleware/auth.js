const jwt = require('jsonwebtoken');
const { User } = require('../models');

const auth = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');

    if (!token) {
      return res.status(401).json({ error: 'Token de acesso requerido' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.user_id).select('-password');

    if (!user) {
      return res.status(401).json({ error: 'Token inválido' });
    }

    req.user = { user_id: user._id, role: user.role, languageKnow: user.languageKnow, languageTarget: user.languageTarget };
    next();
  } catch (error) {
    res.status(401).json({ error: 'Token inválido' });
  }
};

const adminAuth = (req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Acesso negado. Apenas administradores.' });
  }
  next();
};

module.exports = { auth, adminAuth };
