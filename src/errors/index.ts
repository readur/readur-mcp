import { ZodError, type ZodIssue } from 'zod';

/**
 * Custom error class for Readur API client errors.
 * Captures HTTP status codes and error codes from the Readur API.
 */
export class ReadurClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ReadurClientError';
    this.status = status;
    this.code = code;
  }
}

/**
 * Structured error information for MCP responses
 */
export interface StructuredError {
  message: string;
  status?: number;
  code?: string;
  suggestion?: string;
  fieldErrors?: Record<string, string>;
}

/**
 * Guidance map for common Readur error codes
 */
const READUR_ERROR_GUIDANCE: Record<string, string> = {
  DOCUMENT_NOT_FOUND:
    'The specified document ID does not exist. Use list_documents or search_documents to find valid document IDs.',
  LABEL_NOT_FOUND:
    'The specified label ID does not exist. Use list_labels to find valid label IDs.',
  OCR_NOT_AVAILABLE:
    'OCR data is not available for this document. The document may still be processing or OCR may have failed.',
  OCR_FAILED:
    'OCR processing failed for this document. Try retrying OCR with retry_ocr, or check the document format.',
  INVALID_FILE_TYPE:
    'The file type is not supported. Readur supports PDF, TIFF, PNG, JPG, and other image formats.',
  AUTHENTICATION_FAILED:
    'Authentication failed. Check your READUR_TOKEN or READUR_USERNAME/READUR_PASSWORD configuration.',
  TOKEN_EXPIRED:
    'The authentication token has expired. Restart the MCP server to obtain a new token.',
  VALIDATION_ERROR:
    'The request contains invalid data. Check the parameter values and formats.',
  QUEUE_FULL:
    'The processing queue is full. Wait for current documents to finish processing before uploading more.',
};

/**
 * Guidance based on HTTP status codes when no specific error code is available
 */
const STATUS_CODE_GUIDANCE: Record<number, string> = {
  400: 'The request was malformed. Check the parameter values and formats.',
  401: 'Authentication failed. Verify your READUR_TOKEN or credentials are correct.',
  403: 'Access denied. The token or user account may lack the required permissions.',
  404: 'The requested resource was not found. Verify the ID exists.',
  409: 'A conflict occurred. The resource may have been modified by another operation.',
  413: 'The uploaded file is too large. Check the server file size limits.',
  422: 'The request data is invalid. Check the parameter types and required fields.',
  429: 'Too many requests. Slow down and retry after a brief delay.',
  500: 'An internal server error occurred in Readur. Try again or check the Readur server logs.',
  503: 'The Readur server is temporarily unavailable. It may be starting up or under heavy load.',
};

/**
 * Format a ReadurClientError into a structured error with actionable guidance
 */
export function formatReadurError(error: ReadurClientError): StructuredError {
  const suggestion =
    READUR_ERROR_GUIDANCE[error.code] ??
    STATUS_CODE_GUIDANCE[error.status] ??
    'An unexpected error occurred. Check the error details for more information.';

  return {
    message: error.message,
    status: error.status,
    code: error.code,
    suggestion,
  };
}

/**
 * Format a single Zod issue into a human-readable message
 */
function formatZodIssue(issue: ZodIssue): string {
  const path = issue.path.join('.');
  const fieldName = path || 'input';

  switch (issue.code) {
    case 'invalid_type': {
      const typeIssue = issue as { expected?: string; message: string };
      if (typeIssue.message.includes('received undefined')) {
        return `${fieldName}: Required field is missing`;
      }
      if (typeIssue.expected) {
        return `${fieldName}: ${typeIssue.message}`;
      }
      return `${fieldName}: Invalid type`;
    }

    case 'invalid_value': {
      const valueIssue = issue as { values?: unknown[]; message: string };
      if (valueIssue.values) {
        return `${fieldName}: Invalid value. Allowed values: ${valueIssue.values.join(', ')}`;
      }
      return `${fieldName}: ${valueIssue.message}`;
    }

    case 'too_small':
      return `${fieldName}: ${issue.message}`;

    case 'too_big':
      return `${fieldName}: ${issue.message}`;

    case 'invalid_format':
      return `${fieldName}: Invalid format`;

    case 'custom': {
      const customIssue = issue as { message: string };
      return `${fieldName}: ${customIssue.message}`;
    }

    default:
      return `${fieldName}: ${issue.message}`;
  }
}

/**
 * Format a ZodError into a structured error with field-specific messages
 */
export function formatZodError(error: ZodError, toolName?: string): StructuredError {
  const fieldErrors: Record<string, string> = {};

  for (const issue of error.issues) {
    const path = issue.path.join('.') || 'input';
    const existing = fieldErrors[path];
    const formatted = formatZodIssue(issue);
    fieldErrors[path] = existing ? `${existing}; ${formatted}` : formatted;
  }

  const errorList = Object.values(fieldErrors)
    .map((e) => `  - ${e}`)
    .join('\n');
  const suggestion = `Check the following fields and correct them:\n${errorList}`;

  return {
    message: toolName ? `Invalid input for tool "${toolName}"` : 'Invalid input',
    suggestion,
    fieldErrors,
  };
}

/**
 * Format an unknown error into a structured error
 */
export function formatUnknownError(error: unknown): StructuredError {
  const message = error instanceof Error ? error.message : String(error);

  return {
    message,
    suggestion: 'An unexpected error occurred. Check the error message for details.',
  };
}

/**
 * Format a structured error into an MCP-compatible error response.
 * Returns the shape expected by MCP tool handlers.
 */
export function formatErrorForMCP(structured: StructuredError): {
  content: Array<{ type: 'text'; text: string }>;
  isError: true;
} {
  const parts: string[] = [];

  parts.push(`**Error**: ${structured.message}`);

  if (structured.status !== undefined && structured.code) {
    parts.push(`**Status**: ${structured.status} (${structured.code})`);
  } else if (structured.status !== undefined) {
    parts.push(`**Status**: ${structured.status}`);
  } else if (structured.code) {
    parts.push(`**Code**: ${structured.code}`);
  }

  if (structured.suggestion) {
    parts.push('');
    parts.push(`**Suggestion**: ${structured.suggestion}`);
  }

  return {
    content: [{ type: 'text', text: parts.join('\n') }],
    isError: true,
  };
}

/**
 * Top-level error handler that converts any error into an MCP-compatible response.
 * Handles ReadurClientError, ZodError, and unknown errors.
 */
export function formatError(
  error: unknown,
  toolName?: string,
): {
  content: Array<{ type: 'text'; text: string }>;
  isError: true;
} {
  if (error instanceof ReadurClientError) {
    return formatErrorForMCP(formatReadurError(error));
  }

  if (error instanceof ZodError) {
    return formatErrorForMCP(formatZodError(error, toolName));
  }

  return formatErrorForMCP(formatUnknownError(error));
}
