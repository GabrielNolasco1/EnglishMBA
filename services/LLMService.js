// services/LLMService.js
const OpenAI = require("openai");
const logger = require('../config/logger'); // Import do logger configurado

class LLMService {
  constructor() {
    this.client = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
    this.model = 'gpt-4o';
    this.batchSize = 50;
  }

  /**
   * Tradução com REGEX EXPLÍCITO no prompt
   */
  async translateWithDifficulty(texts, targetLang, batchNumber) {
    try {
      logger.info('Iniciando tradução do lote', { batchNumber, frases: texts.length, targetLang });

      // ✅ PROMPT MANTIDO EXATAMENTE IGUAL
      const prompt = `TRADUZA estas ${texts.length} frases para ${targetLang}.

FORMATO OBRIGATÓRIO (REGEX): /\\[(easy|medium|hard)\\]\\|\\|(.+)/
- CADA linha deve ser parseável por este regex
- NÃO inclua números, texto adicional ou quebras de linha
- APENAS as linhas no formato exato

EXEMPLOS CORRETOS:
[easy]||Olá mundo
[medium]||Como você está hoje?
[hard]||Não obstante as circunstâncias

FRASES PARA TRADUZIR (na ordem exata):
${texts.map((text, i) => `FRASE ${i + 1}: ${text}`).join('\n')}

SUA RESPOSTA (APENAS linhas no formato regex, SEM texto extra):`;

      const response = await this.client.chat.completions.create({
        model: this.model,
        messages: [
          {
            role: "system",
            content: `Você é um tradutor. Sua resposta DEVE ser parseável por regex.
Formato estrito: [dificuldade]||texto
NUNCA inclua números, marcadores ou texto adicional.`
          },
          {
            role: "user",
            content: prompt
          }
        ],
        max_tokens: 4000,
        temperature: 0.1
      });

      const responseText = response.choices[0]?.message?.content?.trim() || '';

      logger.info('Resposta da IA recebida', {
        batchNumber,
        caracteres: responseText.length,
        preview: responseText.substring(0, 100)
      });

      return this.regexParse(responseText, texts.length, texts);

    } catch (error) {
      logger.error('Erro na tradução', { batchNumber, error: error.message });
      throw error;
    }
  }

  /**
   * Parser baseado em REGEX
   */
  regexParse(responseText, expectedCount, originalTexts) {
    const lines = responseText.split('\n').filter(line => line.trim());
    const results = [];
    const regex = /^\s*\[(easy|medium|hard)\]\|\|\s*(.+)\s*$/i;

    let parsedCount = 0;

    for (const line of lines) {
      const match = line.match(regex);

      if (match) {
        const difficulty = match[1].toLowerCase();
        const text = match[2].trim();

        results.push({
          difficulty_level: difficulty,
          translated_text: text
        });

        parsedCount++;
      } else {
        const fallbackResult = this.fallbackParse(line);
        if (fallbackResult) {
          results.push(fallbackResult);
          parsedCount++;
        }
      }
    }

    logger.info('Parsing concluído', {
      linhasEncontradas: lines.length,
      linhasParseadas: parsedCount,
      esperadas: expectedCount
    });

    return this.ensureOrderedResults(results, expectedCount, originalTexts, parsedCount);
  }

  /**
   * Fallback para linhas que quase seguem o padrão
   */
  fallbackParse(line) {
    const lineClean = line.trim();

    const fallbackPatterns = [
      /^\s*\[?(easy|medium|hard)\]?\s*\|\s*\|\s*(.+)$/i,
      /^\s*\[?(easy|medium|hard)\]?\s*\.\s*(.+)$/i,
      /^\s*\[?(easy|medium|hard)\]?\s*:\s*(.+)$/i,
      /^\s*(easy|medium|hard)\s*-\s*(.+)$/i,
    ];

    for (const pattern of fallbackPatterns) {
      const match = lineClean.match(pattern);
      if (match) {
        return {
          difficulty_level: match[1].toLowerCase(),
          translated_text: match[2].trim()
        };
      }
    }

    if (lineClean.length > 10 && !lineClean.match(/\[(easy|medium|hard)\]/i)) {
      return {
        difficulty_level: 'medium',
        translated_text: lineClean
      };
    }

    return null;
  }

  /**
   * Garante resultados ordenados e completos
   */
  ensureOrderedResults(results, expectedCount, originalTexts, parsedCount) {
    const finalResults = [];

    for (let i = 0; i < expectedCount; i++) {
      if (i < results.length) {
        finalResults.push(results[i]);
      } else {
        // Fallback simples - texto original
        finalResults.push({
          difficulty_level: 'medium',
          translated_text: originalTexts[i]
        });
      }
    }

    if (finalResults.length < expectedCount) {
      logger.warn('Fallbacks aplicados', { fallbacksCount: expectedCount - finalResults.length });
    }

    return finalResults;
  }

  /**
   * Processamento em lotes
   */
  async translateBatchWithDifficulty(entries, targetLang) {
    const totalEntries = entries.length;
    const totalBatches = Math.ceil(totalEntries / this.batchSize);

    logger.info('Iniciando processo de tradução', {
      totalFrases: totalEntries,
      totalLotes: totalBatches
    });

    const translatedEntries = [];

    for (let i = 0; i < totalEntries; i += this.batchSize) {
      const batch = entries.slice(i, i + this.batchSize);
      const batchNumber = Math.floor(i / this.batchSize) + 1;

      try {
        const results = await this.translateWithDifficulty(
          batch.map(entry => entry.text),
          targetLang,
          batchNumber
        );

        batch.forEach((entry, index) => {
          translatedEntries.push({
            ...entry,
            translated_text: results[index]?.translated_text || entry.text,
            difficulty_level: results[index]?.difficulty_level || 'medium'
          });
        });

        logger.info('Lote processado', { batchNumber, frases: batch.length });

        if (batchNumber < totalBatches) {
          await new Promise(resolve => setTimeout(resolve, 500));
        }

      } catch (error) {
        logger.error('Erro no lote', { batchNumber, error: error.message });

        batch.forEach(entry => {
          translatedEntries.push({
            ...entry,
            translated_text: entry.text,
            difficulty_level: 'medium'
          });
        });
      }
    }

    const stats = { easy: 0, medium: 0, hard: 0 };
    translatedEntries.forEach(e => { stats[e.difficulty_level]++; });

    logger.info('Tradução concluída', {
      frasesProcessadas: translatedEntries.length,
      estatisticas: stats
    });

    return translatedEntries;
  }
}

module.exports = new LLMService();
