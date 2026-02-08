// services/DualLanguageSubtitleService.js
const SubtitleService = require('./SubtitleService');
const LLMService = require('./LLMService');
const logger = require('../config/logger');

class DualLanguageSubtitleService {
  /**
   * Processa legenda em DOIS idiomas paralelos RESPEITANDO O MODEL
   */
  async processSubtitleDualLanguage(filePath, user, options = {}) {
    try {
      const { batchSize = 5 } = options;

      // 1. Parse do arquivo
      const parsedData = await SubtitleService.parseFile(filePath);

      // 2. Obter idiomas configurados
      const targetLang = await this.getLanguageCode(user.languageTarget?.language, 'target');
      const nativeLang = await this.getLanguageCode(user.languageKnow?.language, 'native');

      logger.info('Processamento dual-language iniciado', {
        frases: parsedData.entries.length,
        targetLang,
        nativeLang
      });

      // 3. Processar em batches
      const processedData = [];

      for (let i = 0; i < parsedData.entries.length; i += batchSize) {
        const batch = parsedData.entries.slice(i, i + batchSize);

        // Processar nos dois idiomas em paralelo
        const [targetResults, nativeResults] = await Promise.all([
          this.processBatch(batch, targetLang),
          this.processBatch(batch, nativeLang)
        ]);

        // Combinar resultados RESPEITANDO O MODEL
        for (let j = 0; j < batch.length; j++) {
          const originalEntry = batch[j];

          processedData.push({
            // Campos do model Card
            order: originalEntry.order,
            start_time: originalEntry.start_time,
            end_time: originalEntry.end_time,
            original_text: targetResults[j]?.translated_text || originalEntry.text,
            translated_text: nativeResults[j]?.translated_text || originalEntry.text,
            difficulty_level: targetResults[j]?.difficulty_level || 'medium',

            // Metadados para qualidade
            dual_language_success: !!(targetResults[j] && nativeResults[j])
          });
        }

        // Pausa entre batches
        if (i + batchSize < parsedData.entries.length) {
          await this.delay(1000);
        }
      }

      logger.info('Processamento dual-language concluído', {
        frasesProcessadas: processedData.length
      });

      return processedData;

    } catch (error) {
      logger.error('Erro no processamento dual-language', { error: error.message });
      throw error;
    }
  }

  /**
   * Processa um batch para um idioma
   */
  async processBatch(batch, targetLanguage) {
    try {
      const texts = batch.map(entry => entry.text);
      const translations = await LLMService.translateBatchWithDifficulty(texts, targetLanguage);

      return batch.map((entry, index) => ({
        translated_text: translations[index]?.translated_text || entry.text,
        difficulty_level: translations[index]?.difficulty_level || 'medium'
      }));

    } catch (error) {
      logger.error('Erro no processamento do batch', { error: error.message });

      // Fallback
      return batch.map(entry => ({
        translated_text: entry.text,
        difficulty_level: 'medium'
      }));
    }
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async getLanguageCode(languageRef, type) {
    return SubtitleService.getLanguageCode(languageRef, type);
  }
}

module.exports = new DualLanguageSubtitleService();
