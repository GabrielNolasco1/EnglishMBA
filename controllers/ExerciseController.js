const { Exercise } = require('../models');

class ExerciseController {
  async listByLesson(req, res) {
    try {
      const { lessonId } = req.params;

      const exercises = await Exercise.find({ lesson_id: lessonId })
        .sort({ order_index: 1 });

      res.json(exercises);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  async create(req, res) {
    try {
      const exerciseData = {
        ...req.body,
        created_by: req.user.user_id
      };

      const exercise = new Exercise(exerciseData);
      await exercise.save();

      res.status(201).json(exercise);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }

  async update(req, res) {
    try {
      const { id } = req.params;

      const exercise = await Exercise.findByIdAndUpdate(
        id,
        { ...req.body, updated_date: new Date() },
        { new: true }
      );

      if (!exercise) {
        return res.status(404).json({ error: 'Exercício não encontrado' });
      }

      res.json(exercise);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }

  async delete(req, res) {
    try {
      const { id } = req.params;

      const exercise = await Exercise.findByIdAndDelete(id);

      if (!exercise) {
        return res.status(404).json({ error: 'Exercício não encontrado' });
      }

      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = new ExerciseController();
