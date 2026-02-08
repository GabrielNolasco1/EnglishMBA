// services/UploadService.js
import { apiRequest } from './api';

export class UploadService {
  /**
   * Processa upload de arquivo de legenda
   */
  async processSubtitleFile(file, collectionData) {
    const formData = new FormData();
    formData.append('subtitle_file', file);
    formData.append('title', collectionData.title);
    formData.append('description', collectionData.description || '');
    formData.append('source_type', collectionData.source_type || 'movie');

    return apiRequest('/upload/process', {
      method: 'POST',
      body: formData
    }, false); // false = não usar JSON content-type
  }

  /**
   * Health check do serviço de upload
   */
  async healthCheck() {
    return apiRequest('/upload/health', {
      method: 'GET'
    });
  }
}
