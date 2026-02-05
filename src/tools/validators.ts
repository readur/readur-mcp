import { z } from 'zod';

/**
 * Valid document statuses in the Readur system.
 */
export const DOCUMENT_STATUSES = ['pending', 'processing', 'completed', 'failed'] as const;

/**
 * Valid sort directions.
 */
export const SORT_ORDERS = ['asc', 'desc'] as const;

// ==================== ID Validators ====================

/**
 * Document ID validator -- positive integer.
 */
export const documentIdSchema = z.number().int().positive().describe('Document ID');

/**
 * Label ID validator -- positive integer.
 */
export const labelIdSchema = z.number().int().positive().describe('Label ID');

// ==================== Pagination ====================

/**
 * Reusable pagination parameters for list endpoints.
 */
export const paginationSchema = z.object({
  page: z
    .number()
    .int()
    .positive()
    .optional()
    .describe('Page number (default: 1)'),
  pageSize: z
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .describe('Items per page (default: 20, max: 100)'),
});

// ==================== Sorting ====================

/**
 * Reusable sort parameters for list endpoints.
 */
export const sortSchema = z.object({
  sortBy: z
    .string()
    .optional()
    .describe('Field to sort by (e.g., "createdAt", "title", "fileSize")'),
  sortOrder: z
    .enum(SORT_ORDERS)
    .optional()
    .describe('Sort direction'),
});

// ==================== Filters ====================

/**
 * Search query text -- must be non-empty.
 */
export const searchQuerySchema = z
  .string()
  .min(1)
  .describe('Search query text');

/**
 * Document status filter.
 */
export const statusFilterSchema = z
  .enum(DOCUMENT_STATUSES)
  .optional()
  .describe('Filter by document status');

/**
 * MIME type filter.
 */
export const mimeTypeFilterSchema = z
  .string()
  .optional()
  .describe('Filter by MIME type (e.g., "application/pdf")');
