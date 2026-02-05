/**
 * TypeScript types for Readur API responses.
 * These interfaces represent the data structures returned by
 * the Readur document management REST API.
 */

/**
 * Document entity returned from GET /api/documents and GET /api/documents/{id}
 */
export interface ReadurDocument {
  id: number;
  title: string;
  filename: string;
  mimeType: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  pageCount: number | null;
  fileSize: number;
  hash: string;
  sourceId: number | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Generic paginated list response wrapper
 */
export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/**
 * OCR text response from GET /api/documents/{id}/ocr
 */
export interface OcrTextResponse {
  documentId: number;
  text: string;
  pages: OcrPage[];
}

/**
 * Individual page OCR data within an OcrTextResponse
 */
export interface OcrPage {
  pageNumber: number;
  text: string;
  confidence: number | null;
}

/**
 * Search result from GET /api/search
 */
export interface SearchResult {
  document: ReadurDocument;
  snippet: string;
  score: number;
}

/**
 * Enhanced search response from GET /api/search/enhanced
 */
export interface EnhancedSearchResponse {
  results: SearchResult[];
  total: number;
  page: number;
  pageSize: number;
  suggestions: string[];
}

/**
 * Search facets from GET /api/search/facets
 */
export interface SearchFacets {
  mimeTypes: FacetCount[];
  tags: FacetCount[];
}

/**
 * Single facet value with its occurrence count
 */
export interface FacetCount {
  value: string;
  count: number;
}

/**
 * Label entity from GET /api/labels
 */
export interface Label {
  id: number;
  name: string;
  color: string | null;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Document-label assignment representing the relationship
 * between a document and a label
 */
export interface DocumentLabel {
  documentId: number;
  labelId: number;
  label: Label;
  assignedAt: string;
}

/**
 * Authentication response from POST /api/auth/login
 */
export interface AuthResponse {
  token: string;
  user: UserInfo;
}

/**
 * User information from GET /api/auth/me
 */
export interface UserInfo {
  id: number;
  username: string;
  email: string;
  role: string;
  createdAt: string;
}

/**
 * Application settings from GET /api/settings
 */
export interface Settings {
  ocrLanguage: string;
  autoOcr: boolean;
  defaultPageSize: number;
  [key: string]: unknown;
}

/**
 * Queue statistics from GET /api/queue/stats
 */
export interface QueueStats {
  pending: number;
  processing: number;
  completed: number;
  failed: number;
  total: number;
}

/**
 * OCR language information from GET /api/ocr/languages
 */
export interface OcrLanguage {
  code: string;
  name: string;
  installed: boolean;
}

/**
 * Response from document upload endpoint
 */
export interface UploadResponse {
  document: ReadurDocument;
  message: string;
}

/**
 * Generic API error response
 */
export interface ReadurApiError {
  status: number;
  error: string;
  message: string;
}

/**
 * Response from document deletion
 */
export interface DeleteResponse {
  message: string;
}

/**
 * Response from OCR retry request
 */
export interface RetryOcrResponse {
  message: string;
  documentId: number;
}
