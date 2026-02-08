const FSRSService = require('../services/FSRSService');
const { ReviewCard } = require('../models');

class FSRSController {
  // Buscar cartões due para revisão
  async getDueCards(req, res) {
    try {
      const targetLanguageId = req.user.languageTarget?.language; // Agora é o ID
      const dueCards = await FSRSService.getDueCards(req.user.user_id, targetLanguageId);
      res.json({
        count: dueCards.length,
        cards: dueCards,
        last_updated: new Date()
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  // Buscar todos os cartões com estatísticas atualizadas
  async getAllCards(req, res) {
    try {
      const targetLanguageId = req.user.languageTarget?.language; // Agora é o ID
      const cards = await FSRSService.getAllCardsWithStats(req.user.user_id, targetLanguageId);
      res.json({
        count: cards.length,
        cards: cards,
        last_updated: new Date()
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  // Processar revisão de um cartão
  async processReview(req, res) {
    try {
      const { card_id, rating } = req.body;
      if (!card_id || rating < 1 || rating > 5) {
        return res.status(400).json({
          error: 'card_id e rating (1-5) são obrigatórios'
        });
      }

      // Buscar e atualizar elapsed_days do cartão
      const reviewCard = await ReviewCard.findOne({
        card_id,
        created_by: req.user.user_id
      });

      if (!reviewCard) {
        return res.status(404).json({ error: 'Cartão de revisão não encontrado' });
      }

      const updatedCard = await FSRSService.updateCardElapsedDays(reviewCard);

      // Calcular próxima revisão usando FSRS
      const updates = FSRSService.calculateNextReview(updatedCard, rating);

      // Atualizar cartão com os novos dados
      const finalCard = await ReviewCard.findByIdAndUpdate(
        updatedCard._id,
        {
          ...updates,
          updated_date: new Date()
        },
        { new: true, runValidators: true }
      ).populate('card_id').populate('collection_id');

      res.json({
        message: 'Revisão processada com sucesso',
        card: finalCard,
        next_review_in_days: updates.scheduled_days
      });

    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }

  // Criar novo cartão de revisão
  async createReviewCard(req, res) {
    try {
      const reviewCardData = {
        ...req.body,
        created_by: req.user.user_id
      };

      const reviewCard = await FSRSService.createReviewCard(reviewCardData);

      res.status(201).json({
        message: 'Cartão de revisão criado com sucesso',
        card: reviewCard
      });


    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }

  // Estatísticas do usuário (com dados atualizados)
  async getUserStats(req, res) {
    try {
      const userId = req.user.user_id;
      const targetLanguageId = req.user.languageTarget?.language; // Agora é o ID

      // Primeiro atualiza todos os cartões do idioma alvo
      const allCards = await FSRSService.getAllCardsWithStats(userId, targetLanguageId);

      const stats = {
        totalCards: allCards.length,
        dueCards: allCards.filter(card => new Date(card.next_review_date) <= new Date()).length,
        averageDifficulty: allCards.reduce((sum, card) => sum + card.difficulty, 0) / allCards.length || 0,
        averageStability: allCards.reduce((sum, card) => sum + card.stability, 0) / allCards.length || 0,
        totalReviews: allCards.reduce((sum, card) => sum + card.reps, 0),
        totalLapses: allCards.reduce((sum, card) => sum + card.lapses, 0),
        byState: {
          new: allCards.filter(card => card.state === 0).length,
          learning: allCards.filter(card => card.state === 1).length,
          review: allCards.filter(card => card.state === 2).length,
          relearning: allCards.filter(card => card.state === 3).length
        },
        last_updated: new Date()
      };

      res.json(stats);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = new FSRSController();
