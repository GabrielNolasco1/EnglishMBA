// controllers/AuthController.js
const { User } = require('../models');
const { passport, generateToken } = require('../config/googleStrategy');
const verifyGoogleToken = require('../config/verifyGoogleToken');

class AuthController {
  async register(req, res) {
    try {
      const { email, password, full_name } = req.body;

      const existingUser = await User.findOne({ email: email.toLowerCase().trim() });
      if (existingUser) {
        return res.status(400).json({ error: 'Usuário já existe com este email' });
      }

      const user = new User({
        email: email.toLowerCase().trim(),
        password,
        full_name,
        auth_method: 'email',
        languages: []
      });
      await user.save();

      const token = generateToken(user);

      res.status(201).json({
        message: 'Usuário criado com sucesso',
        token,
        user: {
          id: user._id,
          email: user.email,
          full_name: user.full_name,
          role: user.role
        }
      });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }

  async login(req, res) {
    try {
      const { email, password } = req.body;

      const user = await User.findOne({ email: email.toLowerCase().trim() });
      if (!user) {
        return res.status(401).json({ error: 'Credenciais inválidas' });
      }

      // Verificar se usuário é do Google
      if (user.auth_method === 'google') {
        return res.status(401).json({ error: 'Este email está registrado com Google. Use o login social.' });
      }

      const isMatch = await user.comparePassword(password);
      if (!isMatch) {
        return res.status(401).json({ error: 'Credenciais inválidas' });
      }

      const token = generateToken(user);

      res.json({
        message: 'Login realizado com sucesso',
        token,
        user: {
          id: user._id,
          email: user.email,
          full_name: user.full_name,
          role: user.role
        }
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  // Iniciar autenticação Google
  googleAuth(req, res, next) {
    const { callback } = req.query;

    // Guardar URL de callback na sessão se for fornecida
    if (callback) {
      req.session.callbackUrl = callback;
    }

    passport.authenticate('google', {
      scope: ['profile', 'email'],
      session: false
    })(req, res, next);
  }

  // Callback do Google
  googleCallback(req, res, next) {
    passport.authenticate('google', { session: false }, (err, user, info) => {
      if (err) {
        return res.redirect('/login?error=auth_failed');
      }
      if (!user) {
        return res.redirect('/login?error=user_not_found');
      }

      try {
        const token = generateToken(user);

        // Obter URL de callback da sessão ou usar padrão
        const callbackUrl = req.session.callbackUrl || 'http://localhost:3000/auth/google/callback';
        const redirectUrl = `${callbackUrl}?token=${token}&user=${encodeURIComponent(JSON.stringify({
          id: user._id,
          email: user.email,
          full_name: user.full_name,
          role: user.role,
          avatar: user.avatar
        }))}`;

        // Limpar sessão
        if (req.session.callbackUrl) {
          delete req.session.callbackUrl;
        }

        res.redirect(redirectUrl);
      } catch (error) {
        console.error('Token generation error:', error);
        res.redirect('/login?error=token_error');
      }
    })(req, res, next);
  }

  async googleMobileLogin(req, res) {
    const { token } = req.body;
    if (!token) return res.status(400).json({ error: 'Token não fornecido' });

    try {
      const payload = await verifyGoogleToken(token);
      console.log(payload);
      let user = await User.findOne({ email: payload.email });

      if (!user) {
        user = new User({
          email: payload.emails[0].value.toLowerCase().trim(),
          full_name: payload.displayName,
          auth_method: 'google',
          avatar: payload.photos[0]?.value
        });
        await user.save();
      }

      const jwtToken = generateToken(user);

      res.json({
        token: jwtToken,
        user: {
          id: user._id,
          email: user.email,
          full_name: user.full_name,
          avatar: user.photos[0]?.value,
          role: user.role
        }
      });
    } catch (err) {
      res.status(401).json({ error: 'Token inválido' });
    }
  }

}

module.exports = new AuthController();
