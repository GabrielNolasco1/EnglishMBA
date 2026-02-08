const { StudySession, Collection } = require('../models');

class StudySessionController {
  async create(req, res) {
    try {
      const sessionData = {
        ...req.body,
        user_id: req.user.user_id
      };

      // Verificar se a coleção pertence ao usuário
      const collection = await Collection.findOne({
        _id: sessionData.collection_id,
        created_by: req.user.user_id
      });

      if (!collection) {
        return res.status(404).json({ error: 'Coleção não encontrada' });
      }

      const session = new StudySession(sessionData);
      await session.save();

      res.status(201).json(session);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }

  async list(req, res) {
    try {
      const { limit = 20, page = 1, sort = '-created_date' } = req.query;

      const sessions = await StudySession.find({
        user_id: req.user.user_id
      })
        .populate('collection_id', 'title')
        .sort(sort)
        .limit(limit * 1)
        .skip((page - 1) * limit);

      res.json(sessions);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = new StudySessionController();
