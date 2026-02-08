const OpenSubtitlesService = require('../services/OpenSubtitleService');
const SubtitleService = require('../services/SubtitleService');
const SubtitleCacheService = require('../services/SubtitleCacheService');
const CollectionController = require('./CollectionController');
const CardController = require('./CardController');
const { Language, Subtitle } = require('../models');
const fs = require('fs');
const path = require('path');
const logger = require('../config/logger');

class OpenSubtitlesController {
  async searchSubtitles(req, res, next) {
    try {
      const { query, season, episode, year, type, useCache = true } = req.body;
      const user = req.user;

      if (!query) {
        return res.status(400).json({ error: 'Parâmetro "query" é obrigatório' });
      }

      const targetLanguageCode = await this.getUserTargetLanguageCodeForOpenSubtitles(user);

      if (!targetLanguageCode) {
        return res.status(400).json({
          error: 'Idioma de estudo não configurado. Configure um idioma target no seu perfil.'
        });
      }

      // 1. Primeiro busca no cache local
      if (useCache) {
        const cachedResult = await SubtitleCacheService.findCachedSubtitle({
          query: query,
          season: season,
          episode: episode,
          year: year,
          language: targetLanguageCode
        });

        if (cachedResult.found) {
          logger.info('Retornando legenda do cache', {
            query: query,
            language: targetLanguageCode,
            source: 'cache'
          });

          // Se encontrou no cache, retorna formato similar ao OpenSubtitles
          return res.json({
            success: true,
            data: [this.formatCachedSubtitle(cachedResult.subtitle)],
            total_count: 1,
            target_language: targetLanguageCode,
            source: 'cache'
          });
        }
      }

      // 2. Se não encontrou no cache, busca no OpenSubtitles
      const searchParams = {
        query: query,
        season_number: season ? parseInt(season) : undefined,
        episode_number: episode ? parseInt(episode) : undefined,
        year: year ? parseInt(year) : undefined,
        type: type || 'all',
        languages: targetLanguageCode
      };

      Object.keys(searchParams).forEach(key => {
        if (searchParams[key] === undefined) {
          delete searchParams[key];
        }
      });

      const results = await OpenSubtitlesService.searchSubtitles(searchParams);

      const formattedResults = results.map(subtitle => ({
        id: subtitle.id,
        type: subtitle.type,
        attributes: {
          file_id: subtitle.attributes.file_id,
          file_id: subtitle.attributes.file_id,
          language: subtitle.attributes.language,
          download_count: subtitle.attributes.download_count,
          hearing_impaired: subtitle.attributes.hearing_impaired,
          hd: subtitle.attributes.hd,
          upload_date: subtitle.attributes.upload_date,
          release: subtitle.attributes.release,
          feature_details: subtitle.attributes.feature_details,
          files: subtitle.attributes.files,
          from_trusted: subtitle.attributes.from_trusted
        }
      }));

      logger.info('Busca de legendas concluída', {
        resultados: formattedResults.length,
        query: query,
        targetLanguage: targetLanguageCode,
        userId: user.user_id,
        source: 'opensubtitles'
      });

      res.json({
        success: true,
        data: formattedResults,
        total_count: formattedResults.length,
        target_language: targetLanguageCode,
        source: 'opensubtitles'
      });

    } catch (error) {
      logger.error('Erro na busca de legendas', {
        error: error.message,
        body: req.body,
        userId: req.user?.user_id
      });
      next(error);
    }
  }

  async downloadAndProcess(req, res, next) {
    try {
      const { subtitle, description, source_type, saveToCache = true, useDualLanguage = true } = req.body;
      const user = req.user;
      const title = subtitle?.attributes?.feature_details?.movie_name
      const file_id = subtitle?.attributes?.file_id

      if (!file_id) {
        return res.status(400).json({ error: 'Parâmetro "file_id" é obrigatório' });
      }

      if (!title) {
        return res.status(400).json({ error: 'Parâmetro "title" é obrigatório' });
      }

      const targetLanguageCodeForOpenSubtitles = await this.getUserTargetLanguageCodeForOpenSubtitles(user);
      const targetLanguageCodeForDB = await this.getUserTargetLanguageCodeForDatabase(user);
      const nativeLanguageCode = await this.getUserNativeLanguageCode(user);

      if (!targetLanguageCodeForOpenSubtitles || !targetLanguageCodeForDB || !nativeLanguageCode) {
        return res.status(400).json({
          error: 'Configuração de idiomas incompleta. Configure idiomas nativo e de estudo no seu perfil.'
        });
      }

      // Download da legenda
      const downloadResult = await OpenSubtitlesService.downloadSubtitleSimple(file_id);

      // Salva no cache se solicitado
      if (saveToCache && downloadResult.feature_details) {
        try {
          await SubtitleCacheService.saveSubtitleToCache({
            name: downloadResult.feature_details.title || title,
            season: downloadResult.feature_details.season,
            episode: downloadResult.feature_details.episode,
            year: downloadResult.feature_details.year,
            language: targetLanguageCodeForOpenSubtitles,
            external_id: file_id,
            download_count: downloadResult.download_count,
            upload_date: downloadResult.upload_date,
            is_hearing_impaired: downloadResult.hearing_impaired,
            is_hd: downloadResult.hd,
            from_trusted: downloadResult.from_trusted
          }, downloadResult.content, user.user_id);
        } catch (cacheError) {
          logger.warn('Erro ao salvar no cache, continuando processamento', {
            error: cacheError.message
          });
        }
      }

      // Processamento normal continua...
      const tempDir = path.join(__dirname, '../uploads/temp');
      if (!fs.existsSync(tempDir)) {
        fs.mkdirSync(tempDir, { recursive: true });
      }

      const tempFileName = `opensubtitles_${file_id}_${Date.now()}.srt`;
      const tempFilePath = path.join(tempDir, tempFileName);
      fs.writeFileSync(tempFilePath, downloadResult.content, 'utf8');

      let processedData;
      let difficultyStats;

      if (useDualLanguage) {
        // ✅ PROCESSAMENTO DUAL-LANGUAGE COM Promise.all
        const [targetData, sourceData] = await Promise.all([
          SubtitleService.processSubtitleFile(tempFilePath, user, targetLanguageCodeForDB),
          SubtitleService.processSubtitleFile(tempFilePath, user, nativeLanguageCode)
        ]);

        // ✅ COMBINAR OS RESULTADOS PELO INDEX
        processedData = targetData.map((targetEntry, index) => {
          const sourceEntry = sourceData[index];

          return {
            ...targetEntry,
            text: targetEntry?.translated_text,
            translated_text: sourceEntry?.translated_text || targetEntry.translated_text,
            difficulty_level: targetEntry.difficulty_level,
            dual_language_processed: true,
            source_available: !!sourceEntry
          };
        });

        difficultyStats = this.calculateDifficultyStats(processedData);

      } else {
        // ✅ PROCESSAMENTO NORMAL (single language)
        processedData = await SubtitleService.processSubtitleFile(tempFilePath, user, 'target');
        difficultyStats = this.calculateDifficultyStats(processedData);
      }

      const targetLanguage = await Language.findOne({ code: targetLanguageCodeForDB });
      if (!targetLanguage) {
        throw new Error(`Idioma target não encontrado no banco: ${targetLanguageCodeForDB}`);
      }

      const collectionData = {
        title: title,
        description: description || `Legenda em ${targetLanguageCodeForDB} - ${downloadResult.fileName}`,
        source_type: source_type || 'movie',
        language_id: targetLanguage._id,
        difficulty_stats: difficultyStats,
        source: 'opensubtitles',
        original_file_name: downloadResult.fileName,
        file_id: file_id,
        original_language: targetLanguageCodeForDB,
        target_language: nativeLanguageCode,
        // Novo campo para tracking
        processing_mode: useDualLanguage ? 'dual_language' : 'single_language'
      };

      const collection = await CollectionController.createDirect(collectionData, user.user_id);

      const cardsData = processedData.map((entry, index) => ({
        collection_id: collection._id,
        difficulty_level: entry.difficulty_level,
        original_text: entry.text, // Idioma target (que aprender)
        translated_text: entry.translated_text, // Idioma source (conhecido)
        timestamp_start: entry.start_time,
        timestamp_end: entry.end_time,
        order_index: entry.order || index + 1,
        source_language: targetLanguageCodeForDB,
        target_language: nativeLanguageCode
      }));

      const createdCards = await CardController.bulkCreateDirect(cardsData, user.user_id);

      // Limpa arquivo temporário
      fs.unlinkSync(tempFilePath);

      logger.info('Processamento completo concluído', {
        collection_id: collection._id,
        cards_created: createdCards.length,
        saved_to_cache: saveToCache,
        processing_mode: useDualLanguage ? 'dual_language' : 'single_language',
        dual_language_stats: useDualLanguage ? {
          total_entries: processedData.length,
          source_available: processedData.filter(d => d.source_available).length
        } : undefined
      });

      res.json({
        success: true,
        collection: {
          _id: collection._id,
          title: collection.title,
          description: collection.description,
          language: targetLanguageCodeForDB
        },
        cards_created: createdCards.length,
        total_entries: processedData.length,
        difficulty_distribution: difficultyStats,
        download_info: downloadResult.downloadInfo,
        saved_to_cache: saveToCache,
        processing_mode: useDualLanguage ? 'dual_language' : 'single_language',
        language_info: {
          source: targetLanguageCodeForDB,
          target: nativeLanguageCode
        },
        dual_language_stats: useDualLanguage ? {
          source_available: processedData.filter(d => d.source_available).length,
          total_processed: processedData.length
        } : undefined
      });

    } catch (error) {
      logger.error('Erro no download e processamento', {
        error: error.message,
        file_id: req.body.file_id,
        userId: req.user?.user_id
      });
      next(error);
    }
  }
  /**
   * Formata legenda do cache para formato similar ao OpenSubtitles
   */
  formatCachedSubtitle(subtitle) {
    return {
      id: subtitle._id.toString(),
      type: 'subtitle',
      attributes: {
        file_id: subtitle.external_id || subtitle._id.toString(),
        file_id: subtitle._id.toString(),
        language: subtitle.language,
        download_count: subtitle.download_count,
        hearing_impaired: subtitle.is_hearing_impaired,
        hd: subtitle.is_hd,
        upload_date: subtitle.upload_date,
        release: `${subtitle.name} ${subtitle.season ? `S${subtitle.season}` : ''}${subtitle.episode ? `E${subtitle.episode}` : ''}`,
        feature_details: {
          title: subtitle.name,
          season: subtitle.season,
          episode: subtitle.episode,
          year: subtitle.year
        },
        files: [{
          file_id: subtitle._id.toString(),
          file_name: subtitle.file_name
        }],
        from_trusted: subtitle.from_trusted
      }
    };
  }

  async searchAndProcessBest(req, res, next) {
    try {
      const { query, season, episode, year, title, description, source_type } = req.body;
      const user = req.user;

      if (!query || !title) {
        return res.status(400).json({
          error: 'Parâmetros "query" e "title" são obrigatórios'
        });
      }

      const targetLanguageCode = await this.getUserTargetLanguageCodeForOpenSubtitles(user);

      if (!targetLanguageCode) {
        return res.status(400).json({
          error: 'Idioma de estudo não configurado. Configure um idioma target no seu perfil.'
        });
      }

      const searchParams = {
        query: query,
        season_number: season ? parseInt(season) : undefined,
        episode_number: episode ? parseInt(episode) : undefined,
        year: year ? parseInt(year) : undefined,
        languages: targetLanguageCode
      };

      const results = await OpenSubtitlesService.searchSubtitles(searchParams);

      if (!results || results.length === 0) {
        return res.status(404).json({
          error: `Nenhuma legenda em ${targetLanguageCode} encontrada para os critérios informados`
        });
      }

      const bestSubtitle = results.sort((a, b) => {
        const aScore = (a.attributes.download_count || 0) + (a.attributes.from_trusted ? 1000 : 0);
        const bScore = (b.attributes.download_count || 0) + (b.attributes.from_trusted ? 1000 : 0);
        return bScore - aScore;
      })[0];

      req.body.file_id = bestSubtitle.attributes.file_id || bestSubtitle.id;
      req.body.title = title || bestSubtitle.attributes.feature_details?.title || query;
      req.body.description = description ||
        `Legenda automática em ${targetLanguageCode}: ${bestSubtitle.attributes.feature_details?.title || query}`;
      req.body.source_type = source_type || 'movie';

      return this.downloadAndProcess(req, res, next);

    } catch (error) {
      logger.error('Erro na busca e processamento automático', {
        error: error.message,
        body: req.body,
        userId: req.user?.user_id
      });
      next(error);
    }
  }

  async getUserTargetLanguageCodeForOpenSubtitles(user) {
    try {
      const fullCode = await this.getUserTargetLanguageCodeFull(user);
      const simplifiedCode = this.extractMainLanguageCode(fullCode);
      return simplifiedCode;
    } catch (error) {
      return 'en';
    }
  }

  async getUserTargetLanguageCodeForDatabase(user) {
    try {
      const fullCode = await this.getUserTargetLanguageCodeFull(user);
      return fullCode;
    } catch (error) {
      return 'en-US';
    }
  }

  async getUserTargetLanguageCodeFull(user) {
    try {
      if (!user.languageTarget || !user.languageTarget.language) {
        return 'en-US';
      }

      let languageCode = '';

      if (typeof user.languageTarget.language === 'string') {
        languageCode = user.languageTarget.language;
      } else {
        const userWithPopulate = await require('../models').User.findById(user.user_id)
          .populate('languageTarget.language')
          .select('languageTarget');

        if (userWithPopulate && userWithPopulate.languageTarget && userWithPopulate.languageTarget.language) {
          languageCode = userWithPopulate.languageTarget.language.code;
        }
      }

      return languageCode || 'en-US';
    } catch (error) {
      return 'en-US';
    }
  }

  extractMainLanguageCode(fullCode) {
    if (!fullCode) return 'en';
    if (fullCode.length === 2 && /^[a-z]{2}$/i.test(fullCode)) {
      return fullCode.toLowerCase();
    }
    const mainCode = fullCode.split('-')[0];
    if (mainCode && mainCode.length === 2 && /^[a-z]{2}$/i.test(mainCode)) {
      return mainCode.toLowerCase();
    }
    return 'en';
  }

  async getUserNativeLanguageCode(user) {
    try {
      if (!user.languageKnow || !user.languageKnow.language) {
        return 'pt-BR';
      }

      if (typeof user.languageKnow.language === 'string') {
        return user.languageKnow.language;
      }

      const userWithPopulate = await require('../models').User.findById(user.user_id)
        .populate('languageKnow.language')
        .select('languageKnow');

      if (userWithPopulate && userWithPopulate.languageKnow && userWithPopulate.languageKnow.language) {
        return userWithPopulate.languageKnow.language.code;
      }

      return 'pt-BR';
    } catch (error) {
      return 'pt-BR';
    }
  }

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

    stats.easy_percentage = ((stats.easy / stats.total) * 100).toFixed(1);
    stats.medium_percentage = ((stats.medium / stats.total) * 100).toFixed(1);
    stats.hard_percentage = ((stats.hard / stats.total) * 100).toFixed(1);

    return stats;
  }

  async healthCheck(req, res) {
    try {
      const testResult = await OpenSubtitlesService.testConnection();
      res.json({
        status: testResult.success ? 'ok' : 'error',
        message: testResult.success ? 'OpenSubtitles service is running' : 'OpenSubtitles service is down',
        test_result: testResult
      });
    } catch (error) {
      res.status(500).json({
        status: 'error',
        message: 'OpenSubtitles service health check failed',
        error: error.message
      });
    }
  }
}

module.exports = new OpenSubtitlesController();
