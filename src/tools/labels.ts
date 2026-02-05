import { z } from 'zod';
import { defineTool } from './schemas.js';
import { documentIdSchema, labelIdSchema } from './validators.js';
import { formatError } from '../errors/index.js';
import type { ReadurClient } from '../client/readur.js';

// ==================== Schemas ====================

const listLabelsSchema = z.object({});

const createLabelSchema = z.object({
  name: z.string().min(1, 'Label name is required').describe('Name of the label'),
  color: z.string().optional().describe('Color for the label (e.g., "#ff0000")'),
  description: z.string().optional().describe('Description of the label'),
});

const getDocumentLabelsSchema = z.object({
  documentId: documentIdSchema,
});

const addDocumentLabelSchema = z.object({
  documentId: documentIdSchema,
  labelId: labelIdSchema,
});

const removeDocumentLabelSchema = z.object({
  documentId: documentIdSchema,
  labelId: labelIdSchema,
});

// ==================== Tool Definitions ====================

const listLabelsTool = defineTool({
  name: 'list_labels',
  description:
    'List all available labels in the Readur system. Returns each label with its ID, name, color, and description.',
  inputSchema: listLabelsSchema,
  annotations: {
    readOnlyHint: true,
    title: 'List Labels',
  },
});

const createLabelTool = defineTool({
  name: 'create_label',
  description:
    'Create a new label with a name and optional color and description. The label can then be assigned to documents.',
  inputSchema: createLabelSchema,
  annotations: {
    readOnlyHint: false,
    title: 'Create Label',
  },
});

const getDocumentLabelsTool = defineTool({
  name: 'get_document_labels',
  description:
    'Get all labels assigned to a specific document. Returns each label assignment with the label details.',
  inputSchema: getDocumentLabelsSchema,
  annotations: {
    readOnlyHint: true,
    title: 'Get Document Labels',
  },
});

const addDocumentLabelTool = defineTool({
  name: 'add_document_label',
  description:
    'Assign a label to a document. Requires both the document ID and the label ID.',
  inputSchema: addDocumentLabelSchema,
  annotations: {
    readOnlyHint: false,
    title: 'Add Document Label',
  },
});

const removeDocumentLabelTool = defineTool({
  name: 'remove_document_label',
  description:
    'Remove a label assignment from a document. Requires both the document ID and the label ID.',
  inputSchema: removeDocumentLabelSchema,
  annotations: {
    readOnlyHint: false,
    destructiveHint: true,
    title: 'Remove Document Label',
  },
});

// ==================== Exports ====================

export const labelTools = [
  listLabelsTool,
  createLabelTool,
  getDocumentLabelsTool,
  addDocumentLabelTool,
  removeDocumentLabelTool,
];

export const labelHandlers: Record<
  string,
  (
    client: ReadurClient,
    args: unknown,
  ) => Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: boolean }>
> = {
  list_labels: async (client, args) => {
    try {
      const _parsed = listLabelsSchema.parse(args);
      const labels = await client.listLabels();

      if (labels.length === 0) {
        return {
          content: [{ type: 'text', text: 'No labels found.' }],
        };
      }

      const lines = labels.map((label) => {
        const parts: string[] = [
          `- **${label.name}** (ID: ${label.id})`,
        ];
        if (label.color) {
          parts.push(`  Color: ${label.color}`);
        }
        if (label.description) {
          parts.push(`  Description: ${label.description}`);
        }
        return parts.join('\n');
      });

      const text = `**Labels** (${labels.length} total)\n\n${lines.join('\n\n')}`;
      return { content: [{ type: 'text', text }] };
    } catch (error) {
      return formatError(error, 'list_labels');
    }
  },

  create_label: async (client, args) => {
    try {
      const parsed = createLabelSchema.parse(args);
      const label = await client.createLabel({
        name: parsed.name,
        color: parsed.color,
        description: parsed.description,
      });

      const parts: string[] = [
        `**Label Created**`,
        ``,
        `- **Name**: ${label.name}`,
        `- **ID**: ${label.id}`,
      ];
      if (label.color) {
        parts.push(`- **Color**: ${label.color}`);
      }
      if (label.description) {
        parts.push(`- **Description**: ${label.description}`);
      }

      return { content: [{ type: 'text', text: parts.join('\n') }] };
    } catch (error) {
      return formatError(error, 'create_label');
    }
  },

  get_document_labels: async (client, args) => {
    try {
      const parsed = getDocumentLabelsSchema.parse(args);
      const documentLabels = await client.getDocumentLabels(parsed.documentId);

      if (documentLabels.length === 0) {
        return {
          content: [
            {
              type: 'text',
              text: `No labels assigned to document ${parsed.documentId}.`,
            },
          ],
        };
      }

      const lines = documentLabels.map((dl) => {
        const parts: string[] = [
          `- **${dl.label.name}** (Label ID: ${dl.labelId})`,
        ];
        if (dl.label.color) {
          parts.push(`  Color: ${dl.label.color}`);
        }
        if (dl.label.description) {
          parts.push(`  Description: ${dl.label.description}`);
        }
        parts.push(`  Assigned: ${dl.assignedAt}`);
        return parts.join('\n');
      });

      const text = `**Labels for Document ${parsed.documentId}** (${documentLabels.length} total)\n\n${lines.join('\n\n')}`;
      return { content: [{ type: 'text', text }] };
    } catch (error) {
      return formatError(error, 'get_document_labels');
    }
  },

  add_document_label: async (client, args) => {
    try {
      const parsed = addDocumentLabelSchema.parse(args);
      const result = await client.addDocumentLabel(
        parsed.documentId,
        parsed.labelId,
      );

      const text = [
        `**Label Added**`,
        ``,
        `Label **${result.label.name}** (ID: ${result.labelId}) has been assigned to document ${result.documentId}.`,
      ].join('\n');

      return { content: [{ type: 'text', text }] };
    } catch (error) {
      return formatError(error, 'add_document_label');
    }
  },

  remove_document_label: async (client, args) => {
    try {
      const parsed = removeDocumentLabelSchema.parse(args);
      const result = await client.removeDocumentLabel(
        parsed.documentId,
        parsed.labelId,
      );

      const text = `**Label Removed**\n\n${result.message}`;
      return { content: [{ type: 'text', text }] };
    } catch (error) {
      return formatError(error, 'remove_document_label');
    }
  },
};
