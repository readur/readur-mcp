import type { ReadurConfig } from '../config.js';
import { ReadurClientError } from '../errors/index.js';
import type {
  AuthResponse,
  DeleteResponse,
  DocumentLabel,
  EnhancedSearchResponse,
  Label,
  OcrLanguage,
  OcrTextResponse,
  PaginatedResponse,
  QueueStats,
  ReadurDocument,
  RetryOcrResponse,
  SearchFacets,
  SearchResult,
  Settings,
  UploadResponse,
  UserInfo,
} from '../types/api.js';

/**
 * HTTP client for the Readur document management REST API.
 *
 * Handles JWT authentication (either a pre-configured token or
 * automatic login with username/password credentials) and provides
 * typed methods for every Readur API endpoint.
 */
export class ReadurClient {
  private readonly config: ReadurConfig;
  private token: string | null;

  constructor(config: ReadurConfig) {
    this.config = config;
    this.token = config.token ?? null;
  }

  /**
   * Ensure a valid JWT token is available.
   *
   * If a static token was provided in the config it is used directly.
   * If username+password credentials were provided, the client will
   * call POST /api/auth/login to obtain (and cache) a JWT.
   *
   * Throws ReadurClientError when no authentication method is configured.
   */
  private async ensureAuth(): Promise<string> {
    if (this.token) {
      return this.token;
    }

    if (this.config.username && this.config.password) {
      const url = `${this.config.url}/api/auth/login`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: this.config.username,
          password: this.config.password,
        }),
      });

      if (!response.ok) {
        let message = response.statusText;
        try {
          const body = (await response.json()) as { message?: string };
          if (body.message) {
            message = body.message;
          }
        } catch {
          // Use statusText fallback
        }
        throw new ReadurClientError(
          response.status,
          'AUTHENTICATION_FAILED',
          `Login failed: ${message}`,
        );
      }

      const data = (await response.json()) as AuthResponse;
      this.token = data.token;
      return this.token;
    }

    throw new ReadurClientError(
      401,
      'AUTHENTICATION_FAILED',
      'No authentication configured. Provide a token or username/password credentials.',
    );
  }

  /**
   * Send an authenticated HTTP request to the Readur API.
   *
   * Automatically attaches the JWT bearer token. For credential-based
   * auth, a single transparent retry is attempted when a 401 is received
   * (the cached token is invalidated and a fresh login is performed).
   *
   * Supports JSON bodies (for POST/PUT/DELETE) and FormData (for uploads).
   * Query parameters with undefined values are silently filtered out.
   */
  private async request<T>(
    method: string,
    path: string,
    options?: {
      body?: unknown;
      formData?: FormData;
      params?: Record<string, string | number | boolean | undefined>;
    },
  ): Promise<T> {
    const executeRequest = async (): Promise<Response> => {
      const token = await this.ensureAuth();

      let url = `${this.config.url}${path}`;

      if (options?.params) {
        const searchParams = new URLSearchParams();
        for (const [key, value] of Object.entries(options.params)) {
          if (value !== undefined) {
            searchParams.append(key, String(value));
          }
        }
        const queryString = searchParams.toString();
        if (queryString) {
          url += `?${queryString}`;
        }
      }

      const headers: Record<string, string> = {
        Authorization: `Bearer ${token}`,
      };

      let requestBody: FormData | string | undefined;

      if (options?.formData) {
        // Let the runtime set Content-Type with the correct boundary
        requestBody = options.formData;
      } else if (options?.body !== undefined) {
        headers['Content-Type'] = 'application/json';
        requestBody = JSON.stringify(options.body);
      }

      return fetch(url, {
        method,
        headers,
        body: requestBody,
      });
    };

    let response = await executeRequest();

    // On 401 with credential-based auth, invalidate the cached token,
    // re-authenticate, and retry the request exactly once.
    if (response.status === 401 && this.config.username && this.config.password) {
      await response.body?.cancel();
      this.token = null;
      response = await executeRequest();
    }

    if (!response.ok) {
      let errorCode = 'UNKNOWN_ERROR';
      let errorMessage = response.statusText;
      try {
        const body = (await response.json()) as {
          error?: string;
          message?: string;
          code?: string;
        };
        if (body.message) {
          errorMessage = body.message;
        }
        if (body.error) {
          errorCode = body.error;
        }
        if (body.code) {
          errorCode = body.code;
        }
      } catch {
        // Use statusText fallback
      }
      throw new ReadurClientError(response.status, errorCode, errorMessage);
    }

    // Handle 204 No Content
    if (response.status === 204) {
      return undefined as T;
    }

    return (await response.json()) as T;
  }

  // ==================== Documents ====================

  /**
   * List documents with optional pagination, filtering, and sorting.
   */
  async listDocuments(params?: {
    page?: number;
    pageSize?: number;
    status?: string;
    mimeType?: string;
    sortBy?: string;
    sortOrder?: string;
  }): Promise<PaginatedResponse<ReadurDocument>> {
    return this.request<PaginatedResponse<ReadurDocument>>('GET', '/api/documents', {
      params: {
        page: params?.page,
        pageSize: params?.pageSize,
        status: params?.status,
        mimeType: params?.mimeType,
        sortBy: params?.sortBy,
        sortOrder: params?.sortOrder,
      },
    });
  }

  /**
   * Get a single document by its ID.
   */
  async getDocument(id: number): Promise<ReadurDocument> {
    return this.request<ReadurDocument>('GET', `/api/documents/${id}`);
  }

  /**
   * Get OCR text content for a document.
   */
  async getDocumentOcrText(id: number): Promise<OcrTextResponse> {
    return this.request<OcrTextResponse>('GET', `/api/documents/${id}/ocr`);
  }

  /**
   * Upload a new document.
   *
   * The content parameter must be a base64-encoded string of the file data.
   * A native FormData/Blob upload is constructed for the multipart request.
   */
  async uploadDocument(
    filename: string,
    content: string,
    mimeType: string,
  ): Promise<UploadResponse> {
    const buffer = Buffer.from(content, 'base64');
    const blob = new Blob([buffer], { type: mimeType });
    const formData = new FormData();
    formData.append('file', blob, filename);
    return this.request<UploadResponse>('POST', '/api/documents', { formData });
  }

  /**
   * Delete a document by its ID.
   */
  async deleteDocument(id: number): Promise<DeleteResponse> {
    return this.request<DeleteResponse>('DELETE', `/api/documents/${id}`);
  }

  /**
   * Retry OCR processing for a document that previously failed.
   */
  async retryDocumentOcr(id: number): Promise<RetryOcrResponse> {
    return this.request<RetryOcrResponse>('POST', `/api/documents/${id}/ocr/retry`);
  }

  // ==================== Search ====================

  /**
   * Search documents by text query with optional filters and pagination.
   */
  async searchDocuments(params: {
    query: string;
    page?: number;
    pageSize?: number;
    mimeType?: string;
    status?: string;
  }): Promise<PaginatedResponse<SearchResult>> {
    return this.request<PaginatedResponse<SearchResult>>('GET', '/api/search', {
      params: {
        query: params.query,
        page: params.page,
        pageSize: params.pageSize,
        mimeType: params.mimeType,
        status: params.status,
      },
    });
  }

  /**
   * Perform an enhanced search with suggestions and richer results.
   */
  async enhancedSearch(params: {
    query: string;
    page?: number;
    pageSize?: number;
    mimeType?: string;
    tag?: string;
  }): Promise<EnhancedSearchResponse> {
    return this.request<EnhancedSearchResponse>('GET', '/api/search/enhanced', {
      params: {
        query: params.query,
        page: params.page,
        pageSize: params.pageSize,
        mimeType: params.mimeType,
        tag: params.tag,
      },
    });
  }

  /**
   * Get available search facets (mime types, tags) for filtering.
   */
  async getSearchFacets(): Promise<SearchFacets> {
    return this.request<SearchFacets>('GET', '/api/search/facets');
  }

  // ==================== Labels ====================

  /**
   * List all available labels.
   */
  async listLabels(): Promise<Label[]> {
    return this.request<Label[]>('GET', '/api/labels');
  }

  /**
   * Create a new label with the given name and optional color/description.
   */
  async createLabel(params: {
    name: string;
    color?: string;
    description?: string;
  }): Promise<Label> {
    return this.request<Label>('POST', '/api/labels', { body: params });
  }

  /**
   * Get all labels assigned to a specific document.
   */
  async getDocumentLabels(documentId: number): Promise<DocumentLabel[]> {
    return this.request<DocumentLabel[]>('GET', `/api/documents/${documentId}/labels`);
  }

  /**
   * Assign a label to a document.
   */
  async addDocumentLabel(documentId: number, labelId: number): Promise<DocumentLabel> {
    return this.request<DocumentLabel>('POST', `/api/documents/${documentId}/labels`, {
      body: { labelId },
    });
  }

  /**
   * Remove a label assignment from a document.
   */
  async removeDocumentLabel(documentId: number, labelId: number): Promise<DeleteResponse> {
    return this.request<DeleteResponse>(
      'DELETE',
      `/api/documents/${documentId}/labels/${labelId}`,
    );
  }

  // ==================== Status ====================

  /**
   * Get the currently authenticated user's information.
   */
  async whoami(): Promise<UserInfo> {
    return this.request<UserInfo>('GET', '/api/auth/me');
  }

  /**
   * Get the application settings.
   */
  async getSettings(): Promise<Settings> {
    return this.request<Settings>('GET', '/api/settings');
  }

  /**
   * Get processing queue statistics.
   */
  async getQueueStats(): Promise<QueueStats> {
    return this.request<QueueStats>('GET', '/api/queue/stats');
  }

  /**
   * Get the list of available OCR languages and their installation status.
   */
  async getOcrLanguages(): Promise<OcrLanguage[]> {
    return this.request<OcrLanguage[]>('GET', '/api/ocr/languages');
  }
}
