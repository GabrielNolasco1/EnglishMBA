const { Lesson } = require('../models');

class LessonController {
  async list(req, res) {
    try {
      const { level, theme } = req.query;
      const filter = { is_active: true };

      if (level) filter.level = level;
      if (theme) filter.theme = theme;

      const lessons = await Lesson.find(filter).sort({ order_index: 1 });
      res.json(lessons);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  async getById(req, res) {
    try {
      const { id } = req.params;
      const lesson = await Lesson.findById(id);

      if (!lesson) {
        return res.status(404).json({ error: 'Lição não encontrada' });
      }

      res.json(lesson);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  async create(req, res) {
    try {
      const lessonData = {
        ...req.body,
        created_by: req.user.user_id
      };

      const lesson = new Lesson(lessonData);
      await lesson.save();

      res.status(201).json(lesson);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }

  async update(req, res) {
    try {
      const { id } = req.params;

      const lesson = await Lesson.findByIdAndUpdate(
        id,
        { ...req.body, updated_date: new Date() },
        { new: true }
      );

      if (!lesson) {
        return res.status(404).json({ error: 'Lição não encontrada' });
      }

      res.json(lesson);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }

  async delete(req, res) {
    try {
      const { id } = req.params;

      const lesson = await Lesson.findByIdAndDelete(id);

      if (!lesson) {
        return res.status(404).json({ error: 'Lição não encontrada' });
      }

      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = new LessonController();
