// services/SubtitleService.js
const fs = require('fs');
const path = require('path');
const LLMService = require('./LLMService');
const { Language } = require('../models');
const mongoose = require('mongoose');
const logger = require('../config/logger'); // Import do logger

class SubtitleService {
  /**
   * Processa arquivo de legenda com DETECÇÃO AUTOMÁTICA
   */
  async processSubtitleFile(filePath, user, language) {
    try {
      logger.info('Iniciando processamento de arquivo de legenda', { filePath });

      // 1. Parse do arquivo
      const parsedData = await this.parseFile(filePath);
      let targetLang = language;
      if (!language) {
        // 2. Apenas o idioma de destino (idioma nativo do usuário)
        targetLang = await this.getLanguageCode(user.languageKnow?.language, 'target');
      }


      logger.info('Configuração de tradução', {
        targetLang: targetLang,
        totalEntradas: parsedData.entries.length,
        userId: user.user_id
      });

      // 3. Traduzir com detecção automática
      const translatedData = await LLMService.translateBatchWithDifficulty(
        parsedData.entries,
        targetLang
      );

      logger.info('Processamento de legenda concluído', {
        frasesTraduzidas: translatedData.length,
        arquivo: path.basename(filePath)
      });

      return translatedData;

    } catch (error) {
      logger.error('Erro no processamento do arquivo de legenda', {
        error: error.message,
        filePath: filePath,
        stack: error.stack
      });
      throw error;
    }
  }

  /**
   * Parse de arquivo de legenda
   */
  async parseFile(filePath) {
    try {
      const extension = path.extname(filePath).toLowerCase();
      const content = fs.readFileSync(filePath, 'utf8');

      logger.debug('Arquivo lido', {
        extensao: extension,
        tamanho: content.length,
        arquivo: path.basename(filePath)
      });

      return this.parseContent(content, extension);

    } catch (error) {
      logger.error('Erro ao ler arquivo', {
        filePath: filePath,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Parse de conteúdo baseado na extensão
   */
  parseContent(content, extension = '.srt') {
    logger.debug('Iniciando parse do conteúdo', { extensao: extension });

    if (extension === '.vtt' || content.includes('WEBVTT')) {
      logger.debug('Parseando formato VTT');
      return this.parseVTT(content);
    } else {
      logger.debug('Parseando formato SRT');
      return this.parseSRT(content);
    }
  }

  /**
   * Parse formato SRT
   */
  parseSRT(content) {
    const entries = [];
    const blocks = content.trim().split(/\n\s*\n/);

    logger.debug('Parse SRT - blocos encontrados', { totalBlocos: blocks.length });

    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i].trim();
      if (!block) continue;

      const lines = block.split('\n');
      if (lines.length < 3) continue;

      const index = parseInt(lines[0]);
      if (isNaN(index)) continue;

      const timeLine = lines[1];
      const timeMatch = timeLine.match(/(\d{2}:\d{2}:\d{2},\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2},\d{3})/);
      if (!timeMatch) continue;

      const startTime = timeMatch[1];
      const endTime = timeMatch[2];
      const text = lines.slice(2).join(' ').trim();

      if (!text) continue;

      entries.push({
        order: index,
        start_time: startTime,
        end_time: endTime,
        text: this.cleanText(text)
      });
    }

    logger.info('Parse SRT concluído', { entradasEncontradas: entries.length });
    return { entries };
  }

  /**
   * Parse formato VTT
   */
  parseVTT(content) {
    const entries = [];
    const lines = content.split('\n');
    let currentEntry = null;
    let order = 0;

    logger.debug('Parse VTT - linhas encontradas', { totalLinhas: lines.length });

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();

      if (line === 'WEBVTT' || line.startsWith('NOTE')) continue;

      const timeMatch = line.match(/(\d{2}:\d{2}:\d{2}\.\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}\.\d{3})/);
      if (timeMatch) {
        if (currentEntry && currentEntry.text) {
          entries.push(currentEntry);
        }

        order++;
        currentEntry = {
          order: order,
          start_time: timeMatch[1].replace('.', ','),
          end_time: timeMatch[2].replace('.', ','),
          text: ''
        };
        continue;
      }

      if (currentEntry && line && !line.includes('-->')) {
        currentEntry.text += (currentEntry.text ? ' ' : '') + this.cleanText(line);
      }

      if (!line && currentEntry && currentEntry.text) {
        entries.push(currentEntry);
        currentEntry = null;
      }
    }

    if (currentEntry && currentEntry.text) {
      entries.push(currentEntry);
    }

    logger.info('Parse VTT concluído', { entradasEncontradas: entries.length });
    return { entries };
  }

  /**
   * Limpeza do texto da legenda
   */
  cleanText(text) {
    const originalLength = text.length;
    const cleaned = text
      .replace(/<[^>]*>/g, '')
      .replace(/\{[^}]*\}/g, '')
      .replace(/Ã¡/g, 'á')
      .replace(/Ã£/g, 'ã')
      .replace(/Ã©/g, 'é')
      .replace(/Ã­/g, 'í')
      .replace(/Ã³/g, 'ó')
      .replace(/Ãº/g, 'ú')
      .replace(/Ã§/g, 'ç')
      .replace(/Â/g, '')
      .replace(/[""]/g, '"')
      .replace(/['']/g, "'")
      .replace(/\s+/g, ' ')
      .trim();

    if (originalLength !== cleaned.length) {
      logger.debug('Texto limpo', {
        original: originalLength,
        limpo: cleaned.length,
        texto: cleaned.substring(0, 50) + '...'
      });
    }

    return cleaned;
  }

  /**
   * Obtém código do idioma do objeto language
   */
  async getLanguageCode(languageRef, type) {
    logger.debug('Obtendo código do idioma', { tipo: type, languageRef: languageRef });

    if (!languageRef && type === 'source') return 'pt';
    if (!languageRef && type === 'target') return 'en';

    // Se já for string (código)
    if (typeof languageRef === 'string') {
      logger.debug('Idioma já é string', { codigo: languageRef });
      return languageRef;
    }

    // Se for ObjectId ou objeto com _id
    if (mongoose.Types.ObjectId.isValid(languageRef)) {
      try {
        const language = await Language.findById(languageRef);
        const code = language?.code || 'en';
        logger.debug('Idioma encontrado no banco', { code: code });
        return code;
      } catch (error) {
        logger.error('Erro ao buscar idioma no banco', {
          error: error.message,
          languageRef: languageRef
        });
        return 'en';
      }
    }

    // Se for objeto com código
    if (languageRef.code) {
      logger.debug('Idioma de objeto', { code: languageRef.code });
      return languageRef.code;
    }

    logger.warn('Formato de idioma não reconhecido, usando fallback', { languageRef: languageRef });
    return 'en'; // Fallback
  }
}

module.exports = new SubtitleService();
