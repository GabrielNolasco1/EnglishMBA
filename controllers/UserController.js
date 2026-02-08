const { User, Language } = require("../models");

class UserController {
  static validProficiencies = ['beginner', 'intermediate', 'advanced', 'fluent', 'native'];
  // Adicione este método para adicionar/atualizar languageKnow
  async addKnownLanguage(req, res) {
    try {
      const { proficiency } = req.body;
      const { userId, languageId } = req.params;

      // Validar proficiência
      if (!UserController.validProficiencies.includes(proficiency)) {
        return res.status(400).json({
          error: 'Proficiência inválida. Valores permitidos: beginner, intermediate, advanced, fluent, native'
        });
      }

      // Buscar o usuário com os idiomas populados
      const existingUser = await User.findOne({ _id: userId })
        .populate('languageKnow.language', 'code name')
        .populate('languageTarget.language', 'code name');

      if (!existingUser) {
        return res.status(400).json({ error: 'Usuário não encontrado' });
      }

      // Verificar se o languageId existe no banco
      const languageExists = await Language.findById(languageId);
      if (!languageExists) {
        return res.status(400).json({ error: 'Idioma não encontrado' });
      }

      // Verificar se já existe o mesmo idioma conhecido
      const currentKnownLanguageId = existingUser.languageKnow?.language?._id?.toString();
      const newLanguageId = languageExists._id.toString();

      // Se for o mesmo idioma, apenas atualiza a proficiência se for diferente
      if (currentKnownLanguageId === newLanguageId) {
        if (existingUser.languageKnow.proficiency !== proficiency) {
          existingUser.languageKnow.proficiency = proficiency;
          await existingUser.save();
        }

        // Retorna o usuário atualizado (ou não, se nada mudou)
        const userWithoutPassword = existingUser.toObject();
        delete userWithoutPassword.password;
        return res.status(200).json(userWithoutPassword);
      }

      // Se for um idioma diferente, atualiza o idioma conhecido
      existingUser.languageKnow = {
        language: languageExists._id,
        proficiency: proficiency
      };

      await existingUser.save();

      // Buscar o usuário atualizado com os idiomas populados
      const updatedUser = await User.findById(userId)
        .populate('languageKnow.language', 'code name')
        .populate('languageTarget.language', 'code name')
        .select('-password');

      // Remover a senha antes de retornar
      const userWithoutPassword = updatedUser.toObject();
      delete userWithoutPassword.password;

      res.status(200).json(userWithoutPassword);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  async addTargetLanguage(req, res) {
    try {
      const { proficiency } = req.body;
      const { userId, languageId } = req.params;

      // Validar proficiência
      if (!UserController.validProficiencies.includes(proficiency)) {
        return res.status(400).json({
          error: 'Proficiência inválida. Valores permitidos: beginner, intermediate, advanced, fluent, native'
        });
      }

      // Buscar o usuário com os idiomas populados
      const existingUser = await User.findOne({ _id: userId })
        .populate('languageKnow.language', 'code name')
        .populate('languageTarget.language', 'code name');

      if (!existingUser) {
        return res.status(400).json({ error: 'Usuário não encontrado' });
      }

      // Verificar se o languageId existe no banco
      const languageExists = await Language.findById(languageId);
      if (!languageExists) {
        return res.status(400).json({ error: 'Idioma não encontrado' });
      }

      // Verificar se já existe o mesmo idioma alvo
      const currentTargetLanguageId = existingUser.languageTarget?.language?._id?.toString();
      const newLanguageId = languageExists._id.toString();

      // Se for o mesmo idioma, apenas atualiza a proficiência se for diferente
      if (currentTargetLanguageId === newLanguageId) {
        if (existingUser.languageTarget.proficiency !== proficiency) {
          existingUser.languageTarget.proficiency = proficiency;
          await existingUser.save();
        }

        // Retorna o usuário atualizado (ou não, se nada mudou)
        const userWithoutPassword = existingUser.toObject();
        delete userWithoutPassword.password;
        return res.status(200).json(userWithoutPassword);
      }

      // Se for um idioma diferente, atualiza o idioma alvo
      existingUser.languageTarget = {
        language: languageExists._id,
        proficiency: proficiency
      };

      await existingUser.save();

      // Buscar o usuário atualizado com os idiomas populados
      const updatedUser = await User.findById(userId)
        .populate('languageKnow.language', 'code name')
        .populate('languageTarget.language', 'code name')
        .select('-password');

      // Remover a senha antes de retornar
      const userWithoutPassword = updatedUser.toObject();
      delete userWithoutPassword.password;

      res.status(200).json(userWithoutPassword);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  async updateProficiency(req, res) {
    try {
      const { userId, languageType } = req.params;
      const { proficiency } = req.body;

      // Validar tipo de idioma
      if (!['know', 'target'].includes(languageType)) {
        return res.status(400).json({
          error: 'Tipo de idioma inválido. Valores permitidos: know, target'
        });
      }

      // Validar proficiência
      if (!UserController.validProficiencies.includes(proficiency)) {
        return res.status(400).json({
          error: 'Proficiência inválida. Valores permitidos: beginner, intermediate, advanced, fluent, native'
        });
      }

      // Buscar o usuário
      const existingUser = await User.findOne({ _id: userId });
      if (!existingUser) {
        return res.status(400).json({ error: 'Usuário não encontrado' });
      }

      // Verificar se o idioma existe e atualizar a proficiência
      if (languageType === 'know') {
        if (!existingUser.languageKnow) {
          return res.status(400).json({ error: 'Idioma conhecido não configurado para este usuário' });
        }
        existingUser.languageKnow.proficiency = proficiency;
      } else if (languageType === 'target') {
        if (!existingUser.languageTarget) {
          return res.status(400).json({ error: 'Idioma alvo não configurado para este usuário' });
        }
        existingUser.languageTarget.proficiency = proficiency;
      }

      await existingUser.save();

      // Popular os dados do idioma
      const populatedUser = await User.findById(existingUser._id)
        .populate('languageKnow.language', 'code name')
        .populate('languageTarget.language', 'code name')
        .select('-password');

      const userWithoutPassword = populatedUser.toObject();
      delete userWithoutPassword.password;

      res.status(200).json({
        message: 'Proficiência atualizada com sucesso',
        user: userWithoutPassword
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
  // Rota para obter dados do usuário atual
  async getMe(req, res) {
    try {
      const user = await User.findById(req.user.user_id)
        .populate('languageKnow.language', 'code name')
        .populate('languageTarget.language', 'code name')
        .select('-password');

      if (!user) {
        return res.status(404).json({ error: 'Usuário não encontrado' });
      }

      res.json({
        id: user._id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
        avatar: user.avatar,
        auth_method: user.auth_method,
        languageKnow: user.languageKnow,
        languageTarget: user.languageTarget,
        created_date: user.created_date
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  async updateMe(req, res) {
    try {
      const updates = req.body;
      delete updates.email; // Não permitir alterar email
      delete updates.password; // Não permitir alterar senha por aqui
      delete updates.role; // Não permitir alterar role

      const user = await User.findByIdAndUpdate(
        req.user.user_id,
        updates,
        { new: true }
      ).select('-password');

      res.json(user);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }
}

module.exports = new UserController();
