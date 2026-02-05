import { z } from 'zod';
import { defineTool } from './schemas.js';
import { formatError } from '../errors/index.js';
import type { ReadurClient } from '../client/readur.js';

// ==================== Schemas ====================

const emptySchema = z.object({});

// ==================== Tool Definitions ====================

const whoamiTool = defineTool({
  name: 'whoami',
  description:
    'Get the currently authenticated user\'s information, including their ID, username, email, and role.',
  inputSchema: emptySchema,
  annotations: {
    readOnlyHint: true,
    title: 'Who Am I',
  },
});

const getSettingsTool = defineTool({
  name: 'get_settings',
  description:
    'Get the current Readur application settings, returned as key-value pairs.',
  inputSchema: emptySchema,
  annotations: {
    readOnlyHint: true,
    title: 'Get Settings',
  },
});

const getQueueStatsTool = defineTool({
  name: 'get_queue_stats',
  description:
    'Get processing queue statistics including counts of pending, processing, completed, failed, and total jobs.',
  inputSchema: emptySchema,
  annotations: {
    readOnlyHint: true,
    title: 'Get Queue Stats',
  },
});

const getOcrLanguagesTool = defineTool({
  name: 'get_ocr_languages',
  description:
    'Get the list of available OCR languages with their code, name, and installation status.',
  inputSchema: emptySchema,
  annotations: {
    readOnlyHint: true,
    title: 'Get OCR Languages',
  },
});

// ==================== Exports ====================

export const statusTools = [
  whoamiTool,
  getSettingsTool,
  getQueueStatsTool,
  getOcrLanguagesTool,
];

export const statusHandlers: Record<
  string,
  (
    client: ReadurClient,
    args: unknown,
  ) => Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: boolean }>
> = {
  whoami: async (client, args) => {
    try {
      const _parsed = emptySchema.parse(args);
      const user = await client.whoami();

      const text = [
        `**Current User**`,
        ``,
        `- **ID**: ${user.id}`,
        `- **Username**: ${user.username}`,
        `- **Email**: ${user.email}`,
        `- **Role**: ${user.role}`,
        `- **Created**: ${user.createdAt}`,
      ].join('\n');

      return { content: [{ type: 'text', text }] };
    } catch (error) {
      return formatError(error, 'whoami');
    }
  },

  get_settings: async (client, args) => {
    try {
      const _parsed = emptySchema.parse(args);
      const settings = await client.getSettings();

      const entries = Object.entries(settings);

      if (entries.length === 0) {
        return {
          content: [{ type: 'text', text: 'No settings found.' }],
        };
      }

      const lines = entries.map(([key, value]) => {
        const displayValue =
          typeof value === 'object' && value !== null
            ? JSON.stringify(value)
            : String(value);
        return `- **${key}**: ${displayValue}`;
      });

      const text = `**Settings**\n\n${lines.join('\n')}`;
      return { content: [{ type: 'text', text }] };
    } catch (error) {
      return formatError(error, 'get_settings');
    }
  },

  get_queue_stats: async (client, args) => {
    try {
      const _parsed = emptySchema.parse(args);
      const stats = await client.getQueueStats();

      const text = [
        `**Queue Statistics**`,
        ``,
        `- **Pending**: ${stats.pending}`,
        `- **Processing**: ${stats.processing}`,
        `- **Completed**: ${stats.completed}`,
        `- **Failed**: ${stats.failed}`,
        `- **Total**: ${stats.total}`,
      ].join('\n');

      return { content: [{ type: 'text', text }] };
    } catch (error) {
      return formatError(error, 'get_queue_stats');
    }
  },

  get_ocr_languages: async (client, args) => {
    try {
      const _parsed = emptySchema.parse(args);
      const languages = await client.getOcrLanguages();

      if (languages.length === 0) {
        return {
          content: [{ type: 'text', text: 'No OCR languages available.' }],
        };
      }

      const lines = languages.map((lang) => {
        const status = lang.installed ? 'Installed' : 'Not installed';
        return `- **${lang.name}** (\`${lang.code}\`) -- ${status}`;
      });

      const text = `**OCR Languages** (${languages.length} available)\n\n${lines.join('\n')}`;
      return { content: [{ type: 'text', text }] };
    } catch (error) {
      return formatError(error, 'get_ocr_languages');
    }
  },
};
