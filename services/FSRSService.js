const { ReviewCard, Collection } = require('../models');

class FSRSService {
  // Parâmetros otimizados do FSRS
  static PARAMS = {
    request_retention: 0.9,
    maximum_interval: 36500,
    w: [
      0.5701, 1.2776, 5.4664, 10.0, 1.4012, 1.0, 1.0, 0.0, 1.0,
      1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 1.0, 0.0, 0.0
    ]
  };

  // Calcula dias desde a última atualização
  calculateElapsedDays(lastDate) {
    const now = new Date();
    const lastUpdate = lastDate || now;
    return Math.floor((now - lastUpdate) / (1000 * 60 * 60 * 24));
  }

  // Atualiza elapsed_days para um cartão
  async updateCardElapsedDays(card) {
    const elapsedDays = this.calculateElapsedDays(card.last_review_date || card.created_date);

    if (elapsedDays !== card.elapsed_days) {
      card.elapsed_days = elapsedDays;
      card.updated_date = new Date();
      await card.save();
    }

    return card;
  }

  // Atualiza elapsed_days para múltiplos cartões
  async updateElapsedDaysForCards(cards) {
    const now = new Date();
    const updatedCards = [];

    for (const card of cards) {
      const elapsedDays = this.calculateElapsedDays(card.last_review_date || card.created_date);

      if (elapsedDays !== card.elapsed_days) {
        card.elapsed_days = elapsedDays;
        card.updated_date = now;
        updatedCards.push(card.save());
      }
    }

    if (updatedCards.length > 0) {
      await Promise.all(updatedCards);
    }

    return cards;
  }

  // Calcula a próxima revisão usando algoritmo FSRS
  calculateNextReview(card, rating) {
    const { difficulty, stability, elapsed_days, reps, lapses, state } = card;
    const { request_retention, maximum_interval, w } = FSRSService.PARAMS;

    let new_difficulty = difficulty;
    let new_stability = stability;
    let new_reps = reps;
    let new_lapses = lapses;
    let new_state = state;
    let scheduled_days = 0;

    // Calcular retrievability
    const retrievability = Math.exp(Math.log(0.9) * elapsed_days / stability);

    if (state === 0) { // New card
      if (rating >= 3) {
        new_difficulty = this.normalizeDifficulty(difficulty + w[4] * (rating - 3));
        new_stability = w[5] + w[6] * (new_difficulty - 5);
        scheduled_days = Math.round(new_stability);
        new_state = 1; // learning
        new_reps += 1;
      } else {
        new_difficulty = this.normalizeDifficulty(difficulty + w[7] * (rating - 3));
        new_stability = w[8];
        scheduled_days = 1;
        new_state = 3; // relearning
        new_lapses += 1;
      }
    } else { // Card em learning, review ou relearning
      new_difficulty = this.normalizeDifficulty(difficulty + w[4] * (rating - 3));

      if (rating >= 3) {
        const delta = w[9] * (11 - new_difficulty) *
          Math.pow(stability, w[10]) *
          (Math.exp(w[11] * (1 - retrievability)) - 1);
        new_stability = stability * (1 + delta);
        new_reps += 1;
      } else {
        new_stability = w[12] * Math.pow(difficulty, w[13]) *
          Math.pow(stability, w[14]);
        new_lapses += 1;
      }

      new_stability = Math.max(0.1, new_stability);

      scheduled_days = Math.min(
        maximum_interval,
        Math.round(new_stability * Math.log(request_retention) / Math.log(0.9))
      );

      new_state = rating >= 3 ? 2 : 3; // review ou relearning
    }

    // Calcular próxima data de revisão
    const next_review_date = new Date();
    next_review_date.setDate(next_review_date.getDate() + scheduled_days);

    return {
      difficulty: new_difficulty,
      stability: new_stability,
      elapsed_days: 0, // reset para próxima revisão
      scheduled_days,
      reps: new_reps,
      lapses: new_lapses,
      state: new_state,
      next_review_date,
      last_review_date: new Date()
    };
  }

  // Normaliza a dificuldade entre 1.0 e 10.0
  normalizeDifficulty(difficulty) {
    return Math.max(1.0, Math.min(10.0, difficulty));
  }

  // Busca cartões due para revisão com filtro por idioma
  async getDueCards(userId, targetLanguageId) {
    const today = new Date();
    today.setHours(23, 59, 59, 999);

    // Primeiro, buscar as coleções do usuário com o language_id alvo
    const userCollections = await Collection.find({
      created_by: userId,
      language_id: targetLanguageId
    });

    const collectionIds = userCollections.map(col => col._id);

    // Buscar cartões due apenas das coleções do idioma alvo
    const dueCards = await ReviewCard.find({
      created_by: userId,
      collection_id: { $in: collectionIds },
      next_review_date: { $lte: today }
    })
      .populate('card_id', 'front back')
      .populate('collection_id', 'name')
      .sort({ next_review_date: 1, state: 1 });

    // Atualizar elapsed_days em tempo real
    const updatedCards = await this.updateElapsedDaysForCards(dueCards);

    return this.shuffleArray(updatedCards);
  }

  async getAllCardsWithStats(userId, targetLanguageId) {
    // Primeiro, buscar as coleções do usuário com o language_id alvo
    const userCollections = await Collection.find({
      created_by: userId,
      language_id: targetLanguageId
    });

    const collectionIds = userCollections.map(col => col._id);

    // Buscar cartões apenas das coleções do idioma alvo
    const cards = await ReviewCard.find({
      created_by: userId,
      collection_id: { $in: collectionIds }
    })
      .populate('card_id')
      .populate('collection_id')
      .sort({ next_review_date: 1 });

    // Atualizar elapsed_days em tempo real
    return await this.updateElapsedDaysForCards(cards);
  }
  // Embaralha array para evitar viés de ordem
  shuffleArray(array) {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  // Cria um novo cartão de revisão
  async createReviewCard(cardData) {
    const next_review_date = new Date();

    const reviewCard = new ReviewCard({
      ...cardData,
      difficulty: 5.0,
      stability: 1.0,
      elapsed_days: 0,
      scheduled_days: 0,
      reps: 0,
      lapses: 0,
      state: 0, // new
      next_review_date
    });

    return await reviewCard.save();
  }
}

module.exports = new FSRSService();
