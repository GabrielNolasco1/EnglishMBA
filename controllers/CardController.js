const { Card, Collection, ReviewCard } = require('../models');

class CardController {
  async list(req, res) {
    try {
      const { collection_id } = req.query;

      const collection = await Collection.findOne({
        _id: collection_id,
        created_by: req.user.user_id
      });

      if (!collection) {
        return res.status(404).json({ error: 'Coleção não encontrada' });
      }

      const cards = await Card.find({ collection_id }).sort({ order_index: 1 });
      res.json(cards);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  async bulkCreateDirect(cardsData, userId) {
    try {
      // Verificar coleções
      const collectionIds = [...new Set(cardsData.map(card => card.collection_id))];

      for (const collectionId of collectionIds) {
        const collection = await Collection.findOne({
          _id: collectionId,
          created_by: userId
        });

        if (!collection) {
          throw new Error(`Coleção ${collectionId} não encontrada ou não pertence ao usuário`);
        }
      }

      // Adicionar created_by a cada card
      const cardsWithUser = cardsData.map(card => ({
        ...card,
        created_by: userId
      }));

      // Inserir cards
      const createdCards = await Card.insertMany(cardsWithUser);

      // Atualizar contadores das coleções
      for (const collectionId of collectionIds) {
        const cardCount = cardsData.filter(c => c.collection_id === collectionId).length;
        await Collection.findByIdAndUpdate(collectionId, {
          $inc: { total_cards: cardCount }
        });
      }

      return createdCards;

    } catch (error) {
      throw new Error(`Erro ao criar cards em lote: ${error.message}`);
    }
  }

  async bulkCreate(req, res, next) {
    try {
      const { cards } = req.body;

      if (!cards || !Array.isArray(cards)) {
        return res.status(400).json({ error: 'Cards deve ser um array' });
      }

      const createdCards = await this.bulkCreateDirect(cards, req.user.user_id);
      res.status(201).json(createdCards);

    } catch (error) {
      next(error);
    }
  }

  async update(req, res) {
    try {
      const { id } = req.params;

      const card = await Card.findOneAndUpdate(
        { _id: id, created_by: req.user.user_id },
        { ...req.body, updated_date: new Date() },
        { new: true }
      );

      if (!card) {
        return res.status(404).json({ error: 'Card não encontrado' });
      }

      // Se marcado como aprendido, criar ReviewCard
      if (req.body.is_learned && !await ReviewCard.findOne({ card_id: id })) {
        await ReviewCard.create({
          card_id: card._id,
          collection_id: card.collection_id,
          original_text: card.original_text,
          translated_text: card.translated_text,
          // Campos FSRS
          difficulty: 5.0,
          stability: 1.0,
          elapsed_days: 0,
          scheduled_days: 0,
          reps: 0,
          lapses: 0,
          state: 0, // new
          created_by: req.user.user_id,
          next_review_date: new Date().toISOString() // Revisar imediatamente
        });
      }

      res.json(card);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }
}

module.exports = new CardController();
