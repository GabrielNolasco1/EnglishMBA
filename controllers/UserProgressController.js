const { UserProgress } = require('../models');

class UserProgressController {
  async recordProgress(req, res) {
    try {
      const progressData = {
        ...req.body,
        user_id: req.user.user_id
      };

      const progress = new UserProgress(progressData);
      await progress.save();

      res.status(201).json(progress);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }

  async getSummary(req, res) {
    try {
      const { lesson_id } = req.query;
      const filter = { user_id: req.user.user_id };

      if (lesson_id) {
        filter.lesson_id = lesson_id;
      }

      const progress = await UserProgress.find(filter)
        .populate('lesson_id', 'title')
        .sort({ created_date: -1 });

      res.json(progress);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = new UserProgressController();

