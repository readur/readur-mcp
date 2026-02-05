import { z } from 'zod';
import { defineTool } from './schemas.js';
import {
  documentIdSchema,
  paginationSchema,
  sortSchema,
  statusFilterSchema,
  mimeTypeFilterSchema,
} from './validators.js';
import { formatError } from '../errors/index.js';
import type { ReadurClient } from '../client/readur.js';

// ==================== Helpers ====================

/**
 * Format a byte count into a human-readable file size string.
 * Uses binary units (KiB, MiB, GiB) for precision.
 */
function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';

  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  const base = 1024;
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(base)), units.length - 1);
  const value = bytes / Math.pow(base, exponent);

  // Show decimals only when the value is not a whole number and unit > B
  if (exponent === 0) return `${bytes} B`;
  return `${value.toFixed(1)} ${units[exponent]}`;
}

/**
 * Format an ISO date string into a shorter, readable form.
 */
function formatDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (isNaN(date.getTime())) return isoDate;
  return date.toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC');
}

// ==================== Tool Definitions ====================

const listDocumentsTool = defineTool({
  name: 'list_documents',
  description:
    'List documents in Readur with optional filtering, sorting, and pagination. ' +
    'Returns document IDs, titles, MIME types, statuses, and file sizes.',
  inputSchema: z.object({
    ...paginationSchema.shape,
    ...sortSchema.shape,
    status: statusFilterSchema,
    mimeType: mimeTypeFilterSchema,
  }),
  annotations: { readOnlyHint: true, title: 'List Documents' },
});

const getDocumentTool = defineTool({
  name: 'get_document',
  description:
    'Get full metadata for a single document by ID. Returns title, filename, MIME type, ' +
    'status, page count, file size, hash, and timestamps.',
  inputSchema: z.object({
    id: documentIdSchema,
  }),
  annotations: { readOnlyHint: true, title: 'Get Document' },
});

const getDocumentOcrTextTool = defineTool({
  name: 'get_document_ocr_text',
  description:
    'Get the OCR-extracted text content of a document. This is the primary tool for ' +
    'reading document contents. Returns the full text and per-page text with confidence scores.',
  inputSchema: z.object({
    id: documentIdSchema,
  }),
  annotations: { readOnlyHint: true, title: 'Get Document OCR Text' },
});

const uploadDocumentTool = defineTool({
  name: 'upload_document',
  description:
    'Upload a new document to Readur. The file content must be provided as a base64-encoded string. ' +
    'Supported formats include PDF, TIFF, PNG, JPG, and other image formats.',
  inputSchema: z.object({
    filename: z.string().min(1).describe('Name of the file to upload (e.g., "report.pdf")'),
    content: z.string().min(1).describe('Base64-encoded file content'),
    mimeType: z.string().min(1).describe('MIME type of the file (e.g., "application/pdf", "image/png")'),
  }),
  annotations: { readOnlyHint: false, title: 'Upload Document' },
});

const deleteDocumentTool = defineTool({
  name: 'delete_document',
  description:
    'Permanently delete a document by ID. This action cannot be undone.',
  inputSchema: z.object({
    id: documentIdSchema,
  }),
  annotations: { readOnlyHint: false, destructiveHint: true, title: 'Delete Document' },
});

const retryDocumentOcrTool = defineTool({
  name: 'retry_document_ocr',
  description:
    'Retry OCR processing for a document that previously failed or needs reprocessing. ' +
    'Use this after a document OCR failure to attempt extraction again.',
  inputSchema: z.object({
    id: documentIdSchema,
  }),
  annotations: { readOnlyHint: false, title: 'Retry Document OCR' },
});

// ==================== Handler Functions ====================

async function handleListDocuments(
  client: ReadurClient,
  args: unknown,
): Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: boolean }> {
  try {
    const parsed = listDocumentsTool.inputSchema.parse(args);
    const result = await client.listDocuments(parsed);
    const lines: string[] = [
      `Documents (page ${result.page}/${result.totalPages}, total: ${result.total}):`,
      '',
    ];

    if (result.data.length === 0) {
      lines.push('No documents found.');
    } else {
      for (const doc of result.data) {
        lines.push(
          `- [${doc.id}] ${doc.title} (${doc.mimeType}, ${doc.status}, ${formatFileSize(doc.fileSize)})`,
        );
      }
    }

    return { content: [{ type: 'text' as const, text: lines.join('\n') }] };
  } catch (error) {
    return formatError(error, 'list_documents');
  }
}

async function handleGetDocument(
  client: ReadurClient,
  args: unknown,
): Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: boolean }> {
  try {
    const parsed = getDocumentTool.inputSchema.parse(args);
    const doc = await client.getDocument(parsed.id);
    const lines: string[] = [
      `Document #${doc.id}`,
      '',
      `  Title:      ${doc.title}`,
      `  Filename:   ${doc.filename}`,
      `  MIME Type:  ${doc.mimeType}`,
      `  Status:     ${doc.status}`,
      `  Page Count: ${doc.pageCount ?? 'N/A'}`,
      `  File Size:  ${formatFileSize(doc.fileSize)}`,
      `  Hash:       ${doc.hash}`,
      `  Source ID:  ${doc.sourceId ?? 'N/A'}`,
      `  Created:    ${formatDate(doc.createdAt)}`,
      `  Updated:    ${formatDate(doc.updatedAt)}`,
    ];

    return { content: [{ type: 'text' as const, text: lines.join('\n') }] };
  } catch (error) {
    return formatError(error, 'get_document');
  }
}

async function handleGetDocumentOcrText(
  client: ReadurClient,
  args: unknown,
): Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: boolean }> {
  try {
    const parsed = getDocumentOcrTextTool.inputSchema.parse(args);
    const result = await client.getDocumentOcrText(parsed.id);
    const lines: string[] = [
      `OCR Text for Document #${result.documentId}`,
      `Pages: ${result.pages.length}`,
      '',
    ];

    if (result.text.trim().length === 0) {
      lines.push('No text content was extracted from this document.');
    } else {
      lines.push(result.text);
    }

    if (result.pages.length > 0) {
      lines.push('');
      lines.push('--- Per-Page Details ---');
      for (const page of result.pages) {
        const confidence =
          page.confidence !== null ? `${(page.confidence * 100).toFixed(1)}%` : 'N/A';
        lines.push(`Page ${page.pageNumber} (confidence: ${confidence}):`);
        lines.push(page.text);
        lines.push('');
      }
    }

    return { content: [{ type: 'text' as const, text: lines.join('\n') }] };
  } catch (error) {
    return formatError(error, 'get_document_ocr_text');
  }
}

async function handleUploadDocument(
  client: ReadurClient,
  args: unknown,
): Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: boolean }> {
  try {
    const parsed = uploadDocumentTool.inputSchema.parse(args);
    const result = await client.uploadDocument(parsed.filename, parsed.content, parsed.mimeType);
    const doc = result.document;
    const lines: string[] = [
      result.message,
      '',
      `  Document ID: ${doc.id}`,
      `  Title:       ${doc.title}`,
      `  Filename:    ${doc.filename}`,
      `  MIME Type:   ${doc.mimeType}`,
      `  Status:      ${doc.status}`,
      `  File Size:   ${formatFileSize(doc.fileSize)}`,
    ];

    return { content: [{ type: 'text' as const, text: lines.join('\n') }] };
  } catch (error) {
    return formatError(error, 'upload_document');
  }
}

async function handleDeleteDocument(
  client: ReadurClient,
  args: unknown,
): Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: boolean }> {
  try {
    const parsed = deleteDocumentTool.inputSchema.parse(args);
    const result = await client.deleteDocument(parsed.id);
    return {
      content: [{ type: 'text' as const, text: result.message || `Document #${parsed.id} deleted successfully.` }],
    };
  } catch (error) {
    return formatError(error, 'delete_document');
  }
}

async function handleRetryDocumentOcr(
  client: ReadurClient,
  args: unknown,
): Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: boolean }> {
  try {
    const parsed = retryDocumentOcrTool.inputSchema.parse(args);
    const result = await client.retryDocumentOcr(parsed.id);
    return {
      content: [
        {
          type: 'text' as const,
          text: `${result.message}\nDocument ID: ${result.documentId}`,
        },
      ],
    };
  } catch (error) {
    return formatError(error, 'retry_document_ocr');
  }
}

// ==================== Exports ====================

/**
 * All document tool definitions for MCP registration.
 */
export const documentTools = [
  listDocumentsTool,
  getDocumentTool,
  getDocumentOcrTextTool,
  uploadDocumentTool,
  deleteDocumentTool,
  retryDocumentOcrTool,
];

/**
 * Union type of all document tool names.
 */
export type DocumentToolName = (typeof documentTools)[number]['name'];

/**
 * Map of document tool names to their handler functions.
 * Each handler accepts a ReadurClient and the parsed arguments,
 * returning MCP-compatible text content.
 */
export const documentHandlers: Record<
  string,
  (client: ReadurClient, args: unknown) => Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: boolean }>
> = {
  list_documents: handleListDocuments,
  get_document: handleGetDocument,
  get_document_ocr_text: handleGetDocumentOcrText,
  upload_document: handleUploadDocument,
  delete_document: handleDeleteDocument,
  retry_document_ocr: handleRetryDocumentOcr,
};
