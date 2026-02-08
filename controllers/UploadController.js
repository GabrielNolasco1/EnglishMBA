// controllers/UploadController.js
const SubtitleService = require('../services/SubtitleService');
const CollectionController = require('./CollectionController');
const CardController = require('./CardController');
const fs = require('fs');

class UploadController {
  /**
   * Processa upload de arquivo de legenda
   */
  async processUpload(req, res, next) {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Nenhum arquivo enviado' });
      }

      const { title, description, source_type } = req.body;
      const user = req.user;

      // 1. Processar legenda (agora com difficulty_level)
      const processedData = await SubtitleService.processSubtitleFile(req.file.path, user);

      // 2. Calcular estatísticas de dificuldade
      const difficultyStats = this.calculateDifficultyStats(processedData);

      // 3. Criar coleção
      const collectionData = {
        title,
        description,
        source_type: source_type || 'movie',
        language_id: user.languageTarget?.language?._id,
        difficulty_stats: difficultyStats // Adiciona estatísticas à coleção
      };

      const collection = await CollectionController.createDirect(collectionData, user.user_id);

      // 4. Preparar cards incluindo difficulty_level
      const cardsData = processedData.map((entry, index) => ({
        collection_id: collection._id,
        difficulty_level: entry.difficulty_level,
        original_text: entry.text,
        translated_text: entry.translated_text,
        timestamp_start: entry.start_time,
        timestamp_end: entry.end_time,
        order_index: entry.order || index + 1
      }));

      // 5. Criar cards em lote
      const createdCards = await CardController.bulkCreateDirect(cardsData, user.user_id);

      // 6. Limpar arquivo temporário
      fs.unlinkSync(req.file.path);

      // 7. Retornar sucesso com estatísticas
      res.json({
        success: true,
        collection: collection,
        cards_created: createdCards.length,
        total_entries: processedData.length,
        difficulty_distribution: difficultyStats
      });

    } catch (error) {
      next(error);
    }
  }

  /**
   * Calcula estatísticas de distribuição de dificuldade
   */
  calculateDifficultyStats(processedData) {
    const stats = {
      easy: 0,
      medium: 0,
      hard: 0,
      total: processedData.length
    };

    processedData.forEach(entry => {
      if (entry.difficulty_level) {
        stats[entry.difficulty_level]++;
      }
    });

    // Adicionar porcentagens
    stats.easy_percentage = ((stats.easy / stats.total) * 100).toFixed(1);
    stats.medium_percentage = ((stats.medium / stats.total) * 100).toFixed(1);
    stats.hard_percentage = ((stats.hard / stats.total) * 100).toFixed(1);

    return stats;
  }

  async healthCheck(req, res) {
    res.json({
      status: 'ok',
      message: 'Upload service is running',
      timestamp: new Date().toISOString()
    });
  }
}

module.exports = new UploadController();
