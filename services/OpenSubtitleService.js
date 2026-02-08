const axios = require('axios');
const logger = require('../config/logger');

class OpenSubtitlesService {
  constructor() {
    this.apiKey = process.env.OPENSUBTITLES_API_KEY;
    this.baseURL = 'https://api.opensubtitles.com/api/v1';
    this.authToken = null;
    this.appName = 'NolascoAppEnglish';
    this.appVersion = '1.0.0';
    this.userAgent = `${this.appName} v${this.appVersion}`;

    if (!this.apiKey) {
      logger.warn('OPENSUBTITLES_API_KEY não configurada');
    }

    logger.info('OpenSubtitlesService inicializado', {
      baseURL: this.baseURL,
      apiKeyConfigured: !!this.apiKey,
      userAgent: this.userAgent
    });
  }

  getDefaultHeaders(additionalHeaders = {}) {
    const headers = {
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      'Api-Key': this.apiKey,
      'User-Agent': this.userAgent,
      ...additionalHeaders
    };

    if (this.authToken) {
      headers['Authorization'] = `Bearer ${this.authToken}`;
    }

    return headers;
  }

  async authenticate() {
    if (this.authToken) {
      return this.authToken;
    }

    if (!process.env.OPENSUBTITLES_USERNAME || !process.env.OPENSUBTITLES_PASSWORD) {
      logger.warn('Credenciais do OpenSubtitles não configuradas - usando modo público');
      return null;
    }

    try {
      const response = await axios.post(`${this.baseURL}/login`, {
        username: process.env.OPENSUBTITLES_USERNAME,
        password: process.env.OPENSUBTITLES_PASSWORD
      }, {
        headers: this.getDefaultHeaders(),
        timeout: 10000
      });

      this.authToken = response.data.token;
      return this.authToken;
    } catch (error) {
      logger.error('Falha na autenticação', {
        error: error.message,
        status: error.response?.status
      });
      return null;
    }
  }

  async searchSubtitles(params = {}) {
    try {
      await this.authenticate();

      const queryParams = new URLSearchParams();

      if (params.query) queryParams.append('query', params.query.toLowerCase());
      if (params.imdb_id) queryParams.append('imdb_id', this.cleanId(params.imdb_id));
      if (params.parent_imdb_id) queryParams.append('parent_imdb_id', this.cleanId(params.parent_imdb_id));
      if (params.tmdb_id) queryParams.append('tmdb_id', this.cleanId(params.tmdb_id));
      if (params.season_number) queryParams.append('season_number', params.season_number);
      if (params.episode_number) queryParams.append('episode_number', params.episode_number);
      if (params.year) queryParams.append('year', params.year);
      if (params.type) queryParams.append('type', params.type);

      const languages = params.languages || 'en';
      queryParams.append('languages', languages.toLowerCase());

      queryParams.append('ai_translated', 'include');
      queryParams.append('machine_translated', 'exclude');
      queryParams.append('hearing_impaired', 'include');
      queryParams.append('trusted_sources', 'include');

      if (params.page) queryParams.append('page', params.page);
      queryParams.append('per_page', params.per_page || 20);

      const url = `${this.baseURL}/subtitles?${queryParams}`;

      const response = await axios.get(url, {
        headers: this.getDefaultHeaders(),
        timeout: 15000,
        maxRedirects: 5,
        validateStatus: (status) => status < 500
      });

      const results = response.data.data || [];

      const validResults = results.filter(subtitle => {
        return subtitle.attributes?.files?.some(file =>
          file.file_id && !isNaN(parseInt(file.file_id)) && parseInt(file.file_id) > 0
        );
      });

      logger.info('Busca concluída', {
        resultados: validResults.length,
        total: response.data.total_count
      });

      return this.formatSearchResults(validResults);

    } catch (error) {
      logger.error('Erro na busca de legendas', {
        error: error.message,
        params: params
      });

      if (error.response?.status === 429) {
        throw new Error('Limite de requisições excedido. Tente novamente em alguns minutos.');
      }

      throw new Error(`Erro ao buscar legendas: ${error.message}`);
    }
  }

  async downloadSubtitle(subtitleId, options = {}) {
    try {
      if (!subtitleId || isNaN(parseInt(subtitleId))) {
        throw new Error('ID da legenda inválido');
      }

      const token = await this.authenticate();
      if (!token) {
        throw new Error('Autenticação necessária para download');
      }

      const fileId = parseInt(subtitleId);

      if (fileId <= 0) {
        throw new Error('ID da legenda inválido');
      }

      const requestBody = {
        file_id: fileId
      };

      if (options.sub_format) requestBody.sub_format = options.sub_format;
      if (options.file_name) requestBody.file_name = options.file_name;
      if (options.in_fps !== undefined) requestBody.in_fps = options.in_fps;
      if (options.out_fps !== undefined) requestBody.out_fps = options.out_fps;
      if (options.timeshift !== undefined) requestBody.timeshift = options.timeshift;
      if (options.force_download !== undefined) requestBody.force_download = options.force_download;

      const response = await axios.post(`${this.baseURL}/download`, requestBody, {
        headers: this.getDefaultHeaders({
          'Authorization': `Bearer ${token}`
        }),
        timeout: 30000,
        maxRedirects: 5
      });

      const downloadData = response.data;

      if (!downloadData.link) {
        throw new Error('Link de download não encontrado na resposta');
      }

      console.log(response);

      const fileResponse = await axios.get(downloadData.link, {
        responseType: 'text',
        headers: this.getDefaultHeaders(),
        timeout: 30000,
        maxRedirects: 5
      });

      logger.info('Download concluído', {
        subtitleId,
        fileSize: fileResponse.data.length
      });

      return {
        content: fileResponse.data,
        fileName: downloadData.file_name,
        downloadInfo: {
          link: downloadData.link,
          requests: downloadData.requests,
          remaining: downloadData.remaining,
          message: downloadData.message,
          reset_time: downloadData.reset_time,
          reset_time_utc: downloadData.reset_time_utc
        }
      };

    } catch (error) {
      logger.error('Erro no download', {
        subtitleId,
        error: error.message,
        status: error.response?.status
      });

      if (error.response?.status === 406) {
        throw new Error('ID da legenda inválido ou legenda não encontrada');
      }

      if (error.response?.status === 402) {
        throw new Error('Cota de download excedida. Tente novamente mais tarde.');
      }

      if (error.response?.status === 404) {
        throw new Error('Legenda não encontrada ou ID inválido.');
      }

      throw new Error(`Erro ao baixar legenda: ${error.message}`);
    }
  }

  async downloadSubtitleSimple(subtitleId) {
    return this.downloadSubtitle(subtitleId, {
      force_download: true
    });
  }

  cleanId(id) {
    if (!id) return id;
    return id.toString().replace(/^0+/, '');
  }

  formatSearchResults(results) {
    return results.map(item => {
      const validFile = item.attributes?.files?.find(file =>
        file.file_id && !isNaN(parseInt(file.file_id)) && parseInt(file.file_id) > 0
      );

      return {
        id: item.id,
        type: item.type,
        attributes: {
          subtitle_id: item.attributes?.subtitle_id,
          file_id: validFile ? validFile.file_id : null,
          language: item.attributes?.language,
          download_count: item.attributes?.download_count || 0,
          hearing_impaired: item.attributes?.hearing_impaired || false,
          hd: item.attributes?.hd || false,
          upload_date: item.attributes?.upload_date,
          release: item.attributes?.release,
          feature_details: item.attributes?.feature_details,
          files: item.attributes?.files?.filter(file =>
            file.file_id && !isNaN(parseInt(file.file_id)) && parseInt(file.file_id) > 0
          ) || [],
          from_trusted: item.attributes?.from_trusted || false
        }
      };
    });
  }

  async testConnection() {
    try {
      const response = await axios.get(`${this.baseURL}/infos/formats`, {
        headers: this.getDefaultHeaders(),
        timeout: 10000
      });

      return {
        success: true,
        message: 'Conexão bem-sucedida',
        formats: response.data
      };
    } catch (error) {
      return {
        success: false,
        message: 'Falha na conexão',
        error: error.message
      };
    }
  }
}

module.exports = new OpenSubtitlesService();
