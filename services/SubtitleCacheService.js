// services/SubtitleCacheService.js
const { Subtitle } = require('../models');
const fs = require('fs');
const path = require('path');
const logger = require('../config/logger');

class SubtitleCacheService {
  /**
   * Busca legenda no cache local primeiro
   */
  async findCachedSubtitle(searchParams) {
    try {
      const { query, season, episode, year, language } = searchParams;

      logger.debug('Buscando legenda no cache', { query, season, episode, language });

      const subtitle = await Subtitle.findSubtitle({
        name: query,
        season: season,
        episode: episode,
        year: year,
        language: language
      });

      if (subtitle) {
        // Atualiza estatísticas de acesso
        await subtitle.updateAccess();

        logger.info('Legenda encontrada no cache', {
          name: subtitle.name,
          language: subtitle.language,
          season: subtitle.season,
          episode: subtitle.episode
        });

        // Lê o conteúdo do arquivo
        const content = this.readSubtitleFile(subtitle.file_path);
        return {
          found: true,
          subtitle: subtitle,
          content: content,
          source: 'cache'
        };
      }

      logger.debug('Legenda não encontrada no cache', { query, language });
      return { found: false, source: 'cache' };

    } catch (error) {
      logger.error('Erro ao buscar legenda no cache', {
        error: error.message,
        searchParams: searchParams
      });
      return { found: false, source: 'cache', error: error.message };
    }
  }

  /**
   * Salva legenda no cache
   */
  async saveSubtitleToCache(subtitleData, content, userId = null) {
    try {
      const {
        name,
        season,
        episode,
        year,
        language,
        source = 'opensubtitles',
        external_id,
        download_count = 0,
        upload_date,
        is_hearing_impaired = false,
        is_hd = false,
        from_trusted = false
      } = subtitleData;

      // Diretório para salvar as legendas
      const cacheDir = path.join(__dirname, '../uploads/subtitles_cache');
      if (!fs.existsSync(cacheDir)) {
        fs.mkdirSync(cacheDir, { recursive: true });
      }

      // Nome do arquivo
      const fileName = this.generateFileName(name, season, episode, language);
      const filePath = path.join(cacheDir, fileName);

      // Salva o arquivo
      fs.writeFileSync(filePath, content, 'utf8');

      // Estatísticas do arquivo
      const fileStats = fs.statSync(filePath);
      const totalEntries = this.countSubtitleEntries(content);

      // Cria registro no banco
      const subtitle = new Subtitle({
        name: name,
        season: season || undefined,
        episode: episode || undefined,
        year: year || undefined,
        language: language,
        file_name: fileName,
        file_path: filePath,
        file_size: fileStats.size,
        total_entries: totalEntries,
        source: source,
        external_id: external_id,
        download_count: download_count,
        upload_date: upload_date ? new Date(upload_date) : new Date(),
        is_hearing_impaired: is_hearing_impaired,
        is_hd: is_hd,
        from_trusted: from_trusted,
        created_by: userId
      });

      await subtitle.save();

      logger.info('Legenda salva no cache', {
        name: subtitle.name,
        language: subtitle.language,
        filePath: subtitle.file_path,
        totalEntries: subtitle.total_entries
      });

      return subtitle;

    } catch (error) {
      logger.error('Erro ao salvar legenda no cache', {
        error: error.message,
        subtitleData: subtitleData
      });
      throw error;
    }
  }

  /**
   * Gera nome do arquivo baseado nos metadados
   */
  generateFileName(name, season, episode, language) {
    const cleanName = name.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
    let fileName = `${cleanName}_${language}`;

    if (season !== undefined) {
      fileName += `_s${season.toString().padStart(2, '0')}`;
    }

    if (episode !== undefined) {
      fileName += `_e${episode.toString().padStart(2, '0')}`;
    }

    fileName += `_${Date.now()}.srt`;

    return fileName;
  }

  /**
   * Conta entradas na legenda
   */
  countSubtitleEntries(content) {
    try {
      const blocks = content.trim().split(/\n\s*\n/);
      return blocks.filter(block => {
        const lines = block.trim().split('\n');
        return lines.length >= 3 && !isNaN(parseInt(lines[0]));
      }).length;
    } catch (error) {
      return 0;
    }
  }

  /**
   * Lê conteúdo do arquivo de legenda
   */
  readSubtitleFile(filePath) {
    try {
      if (!fs.existsSync(filePath)) {
        throw new Error(`Arquivo não encontrado: ${filePath}`);
      }
      return fs.readFileSync(filePath, 'utf8');
    } catch (error) {
      logger.error('Erro ao ler arquivo de legenda', {
        filePath: filePath,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Limpa cache antigo (manutenção)
   */
  async cleanupOldCache(daysOld = 30) {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysOld);

      const oldSubtitles = await Subtitle.find({
        last_accessed: { $lt: cutoffDate },
        access_count: 0
      });

      let deletedCount = 0;

      for (const subtitle of oldSubtitles) {
        try {
          // Remove arquivo físico
          if (fs.existsSync(subtitle.file_path)) {
            fs.unlinkSync(subtitle.file_path);
          }
          // Remove registro do banco
          await Subtitle.findByIdAndDelete(subtitle._id);
          deletedCount++;
        } catch (error) {
          logger.error('Erro ao remover legenda do cache', {
            subtitleId: subtitle._id,
            error: error.message
          });
        }
      }

      logger.info('Limpeza de cache concluída', {
        deletedCount: deletedCount,
        daysOld: daysOld
      });

      return deletedCount;

    } catch (error) {
      logger.error('Erro na limpeza do cache', { error: error.message });
      throw error;
    }
  }
}

module.exports = new SubtitleCacheService();
