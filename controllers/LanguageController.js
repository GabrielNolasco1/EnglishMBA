const { Language } = require('../models');

class LanguageController {
  async list(req, res) {
    try {
      const { sort = '-created_date', limit = 100, page = 1 } = req.query;

      const languages = await Language.find()
        .sort(sort)
        .limit(limit)

      res.json(languages);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  async create(req, res) {
    try {
      const languageData = { ...req.body };

      const language = new Language(languageData);
      await language.save();

      res.status(201).json(language);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }

  async update(req, res) {
    try {
      const { id } = req.params;

      const language = await Language.findOneAndUpdate(
        { _id: id },
        { ...req.body, updated_date: new Date() },
        { new: true }
      );

      if (!language) {
        return res.status(404).json({ error: 'Idioma não encontrado' });
      }

      res.json(language);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }

  async delete(req, res) {
    try {
      const { id } = req.params;

      const language = await Language.findOneAndDelete({ _id: id });

      if (!language) {
        return res.status(404).json({ error: 'Idioma não encontrado' });
      }

      // Deletar idiomas associados
      await Language.deleteMany({ _id: id });

      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = new LanguageController();
