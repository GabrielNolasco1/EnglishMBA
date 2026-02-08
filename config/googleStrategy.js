// config/googleStrategy.js
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const { User } = require('../models');
const jwt = require('jsonwebtoken');

const generateToken = (user) => {
  return jwt.sign(
    { user_id: user._id },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
};

const GoogleAuthStrategy = new GoogleStrategy({
  clientID: process.env.GOOGLE_CLIENT_ID,
  clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  callbackURL: process.env.GOOGLE_CALLBACK_URL || "/api/auth/google/callback"
},
  async (accessToken, refreshToken, profile, done) => {
    try {

      // Verificar se usuário já existe pelo Google ID
      let user = await User.findOne({ googleId: profile.id });

      if (!user) {
        // Se não existe, verificar pelo email
        user = await User.findOne({ email: profile.emails[0].value.toLowerCase().trim() });

        if (user) {
          // Se usuário existe mas não tem googleId, atualizar
          user.googleId = profile.id;
          user.auth_method = 'google';
          user.avatar = profile.photos[0]?.value;
          if (!user.full_name && profile.displayName) {
            user.full_name = profile.displayName;
          }
          await user.save();
        } else {
          // Criar novo usuário
          user = new User({
            googleId: profile.id,
            email: profile.emails[0].value.toLowerCase().trim(),
            full_name: profile.displayName || '',
            avatar: profile.photos[0]?.value,
            auth_method: 'google',
            password: null,
            role: 'user',
            languages: []
          });
          await user.save();
        }
      }

      return done(null, user);
    } catch (error) {
      console.error('Google auth error:', error);
      return done(error, null);
    }
  }
);

passport.use(GoogleAuthStrategy);

// Serialize/Deserialize (necessário para sessões)
passport.serializeUser((user, done) => {
  done(null, user.id);
});

passport.deserializeUser(async (id, done) => {
  try {
    const user = await User.findById(id);
    done(null, user);
  } catch (error) {
    done(error, null);
  }
});

module.exports = { passport, generateToken };
