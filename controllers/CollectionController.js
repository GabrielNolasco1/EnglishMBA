const { Collection, Card, Language } = require('../models');
const mongoose = require('mongoose');

class CollectionController {
  async create(req, res, next) {
    try {
      const collectionData = {
        ...req.body,
        created_by: req.user.user_id
      };

      const collection = new Collection(collectionData);
      await collection.save();

      res.status(201).json(collection);
    } catch (error) {
      next(error);
    }
  }

  async createDirect(collectionData, userId) {
    try {
      const collection = new Collection({
        ...collectionData,
        created_by: userId
      });

      await collection.save();
      return collection;

    } catch (error) {
      throw new Error(`Erro ao criar coleção: ${error.message}`);
    }
  }

  async updateDirect(collectionId, updateData) {
    try {
      const collection = await Collection.findByIdAndUpdate(
        collectionId,
        {
          $set: {
            ...updateData,
            updated_date: new Date()
          }
        },
        { new: true, runValidators: true }
      );

      if (!collection) {
        throw new Error('Coleção não encontrada');
      }

      return collection;

    } catch (error) {
      throw new Error(`Erro ao atualizar coleção: ${error.message}`);
    }
  }

  async list(req, res) {
    try {
      const { sort = '-created_date', limit = 100 } = req.query;

      // Primeiro busca o language pelo code
      const language = await Language.findOne({
        code: req.query.languageCode
      });

      if (!language) {
        return res.json([]);
      }

      // Depois busca as collections com o language_id
      const collections = await Collection.find({
        created_by: req.user.user_id,
        language_id: language._id
      }).sort(sort).limit(parseInt(limit));

      res.json(collections);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  async findById(req, res) {
    try {
      const { id } = req.params;

      const collection = await Collection.findOne({
        _id: id,
        created_by: req.user.user_id
      }).populate('language_id', 'code name');

      if (!collection) {
        return res.status(404).json({ error: 'Coleção não encontrada' });
      }

      res.json(collection);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  async update(req, res) {
    try {
      const { id } = req.params;

      let updateData = {};

      if (req.body.$inc) {
        updateData.$inc = req.body.$inc;
      }

      // Para operações de set
      if (req.body.$set) {
        updateData.$set = { ...req.body.$set, updated_date: new Date() };
      }

      // Se for um update simples
      if (Object.keys(req.body).length > 0 && !req.body.$inc && !req.body.$set) {
        updateData.$set = { ...req.body, updated_date: new Date() };
      }

      const collection = await Collection.findOneAndUpdate(
        { _id: id, created_by: req.user.user_id },
        updateData,
        { new: true, runValidators: true }
      );

      if (!collection) {
        return res.status(404).json({ error: 'Coleção não encontrada' });
      }

      res.json(collection);
    } catch (error) {
      console.error("Erro no update da coleção:", error);
      res.status(400).json({ error: error.message });
    }
  }

  async delete(req, res) {
    try {
      const { id } = req.params;

      const collection = await Collection.findOneAndDelete({
        _id: id,
        created_by: req.user.user_id
      });

      if (!collection) {
        return res.status(404).json({ error: 'Coleção não encontrada' });
      }

      // Deletar cards associados
      await Card.deleteMany({ collection_id: id });

      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  async getStats(req, res) {
    try {
      const { id } = req.params;

      // Verifica se coleção existe
      const collection = await Collection.findOne({
        _id: id,
        created_by: req.user.user_id
      });

      if (!collection) {
        return res.status(404).json({ error: 'Coleção não encontrada' });
      }

      const stats = await Card.aggregate([
        { $match: { collection_id: new mongoose.Types.ObjectId(id) } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            learned: {
              $sum: { $cond: [{ $eq: ['$is_learned', true] }, 1, 0] }
            },
            favorited: {
              $sum: { $cond: [{ $eq: ['$is_favorite', true] }, 1, 0] }
            }
          }
        }
      ]);

      const result = stats[0] || {
        total: 0,
        learned: 0,
        favorited: 0
      };

      res.json(result);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = new CollectionController();
