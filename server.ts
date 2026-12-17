import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';

const PORT = Number(process.env.PORT) || 3000;
const TELEGRAM_BOT_TOKEN_RE = /^\d{5,15}:[A-Za-z0-9_-]{20,64}$/;
const TELEGRAM_NUMERIC_CHAT_ID_RE = /^-?\d{5,20}$/;
const TELEGRAM_USERNAME_RE = /^[a-zA-Z0-9_]{3,64}$/;

interface TelegramUpdate {
  message?: {
    chat?: {
      id: number;
      type?: string;
      username?: string;
      first_name?: string;
      title?: string;
    };
    from?: {
      id: number;
      username?: string;
      first_name?: string;
    };
  };
  my_chat_member?: {
    chat?: {
      id: number;
      type?: string;
      username?: string;
      first_name?: string;
      title?: string;
    };
    from?: {
      id: number;
      username?: string;
      first_name?: string;
    };
  };
}

interface TelegramGetUpdatesResponse {
  ok: boolean;
  description?: string;
  result?: TelegramUpdate[];
}

interface TelegramSendResponse {
  ok: boolean;
  description?: string;
  result?: {
    message_id?: number;
    chat?: {
      id?: number;
      username?: string;
      first_name?: string;
      title?: string;
    };
  };
}

function normalizeToken(rawToken?: unknown): string {
  const raw =
    typeof rawToken === 'string' && rawToken.trim()
      ? rawToken.trim()
      : (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  return raw.replace(/^bot(?=\d+:)/i, '');
}

function normalizeChatInput(rawChat?: unknown): string {
  let value = '';
  if (typeof rawChat === 'string' && rawChat.trim()) {
    value = rawChat.trim();
  } else {
    value = (process.env.TELEGRAM_CHAT_ID || '').trim();
  }
  if (!value) return '';
  return value
    .replace(/^https?:\/\/(?:t\.me|telegram\.me)\//i, '')
    .replace(/\/+$/, '')
    .trim();
}

async function resolveTargetChatId(
  token: string,
  chatInput: string,
): Promise<{chatId: string; resolvedLabel?: string; error?: string}> {
  if (TELEGRAM_NUMERIC_CHAT_ID_RE.test(chatInput)) {
    return {chatId: chatInput};
  }

  const withoutAt = chatInput.startsWith('@') ? chatInput.slice(1) : chatInput;
  if (!TELEGRAM_USERNAME_RE.test(withoutAt)) {
    return {
      chatId: '',
      error:
        'Invalid Telegram User/Chat ID. Enter a numeric Chat ID (e.g. 123456789) or @username.',
    };
  }

  const targetLower = withoutAt.toLowerCase();

  // Check recent bot updates so @username for private users resolves cleanly to numeric chat ID
  try {
    const updatesRes = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(token)}/getUpdates?limit=50`,
      {method: 'GET'},
    );
    if (updatesRes.ok) {
      const updatesData = (await updatesRes.json()) as TelegramGetUpdatesResponse;
      if (updatesData.ok && Array.isArray(updatesData.result)) {
        for (let i = updatesData.result.length - 1; i >= 0; i--) {
          const item = updatesData.result[i];
          const candidates = [
            item.message?.chat,
            item.message?.from,
            item.my_chat_member?.chat,
            item.my_chat_member?.from,
          ];
          for (const candidate of candidates) {
            if (
              candidate?.id &&
              candidate.username &&
              candidate.username.toLowerCase() === targetLower
            ) {
              return {
                chatId: String(candidate.id),
                resolvedLabel: `@${candidate.username}`,
              };
            }
          }
        }
      }
    }
  } catch {
    // Fall through to @username attempt (works directly for public @channels)
  }

  return {
    chatId: `@${withoutAt}`,
    resolvedLabel: `@${withoutAt}`,
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({limit: '32kb'}));

  // Status check without exposing secrets
  app.get('/api/telegram/status', (_req, res) => {
    const serverBotConfigured = TELEGRAM_BOT_TOKEN_RE.test(
      (process.env.TELEGRAM_BOT_TOKEN || '').trim(),
    );
    const serverChatConfigured = Boolean(
      (process.env.TELEGRAM_CHAT_ID || '').trim(),
    );
    res.json({
      serverBotConfigured,
      serverChatConfigured,
    });
  });

  // Auto-detect recent user/chat IDs that messaged the bot (/start)
  app.post('/api/telegram/detect-chat', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const token = normalizeToken(body.botToken);

    if (!TELEGRAM_BOT_TOKEN_RE.test(token)) {
      res.status(400).json({
        ok: false,
        error:
          'Enter a valid Telegram Bot Token from @BotFather (format: 123456:ABC...).',
      });
      return;
    }

    try {
      const tgRes = await fetch(
        `https://api.telegram.org/bot${encodeURIComponent(token)}/getUpdates?limit=25`,
        {method: 'GET'},
      );
      const data = (await tgRes.json()) as TelegramGetUpdatesResponse;

      if (!tgRes.ok || !data.ok) {
        res.status(400).json({
          ok: false,
          error:
            data.description || 'Could not verify bot token with Telegram.',
        });
        return;
      }

      const seen = new Set<string>();
      const chats: Array<{
        id: string;
        label: string;
        type: string;
      }> = [];

      const updates = Array.isArray(data.result) ? data.result : [];
      for (let i = updates.length - 1; i >= 0; i--) {
        const u = updates[i];
        const chat = u.message?.chat || u.my_chat_member?.chat;
        if (!chat || typeof chat.id !== 'number') continue;
        const idStr = String(chat.id);
        if (seen.has(idStr)) continue;
        seen.add(idStr);

        const namePart = chat.username
          ? `@${chat.username}`
          : chat.title || chat.first_name || 'Telegram Chat';
        chats.push({
          id: idStr,
          label: `${namePart} (${idStr})`,
          type: chat.type || 'private',
        });
      }

      if (chats.length === 0) {
        res.json({
          ok: false,
          chats: [],
          error:
            'No chats found yet. Open your bot in Telegram, press Start (or send "hi"), then tap Detect again.',
        });
        return;
      }

      res.json({
        ok: true,
        chatId: chats[0].id,
        chats,
      });
    } catch {
      res.status(502).json({
        ok: false,
        error: 'Unable to reach Telegram API. Please check your connection.',
      });
    }
  });

  // Relay a silent notification to a Telegram user, bot chat, group, or channel
  app.post('/api/telegram/send', async (req, res) => {
    const reqBody = (req.body ?? {}) as Record<string, unknown>;
    const token = normalizeToken(reqBody.botToken);
    const chatInput = normalizeChatInput(reqBody.chatId);
    const title =
      typeof reqBody.title === 'string' ? reqBody.title.trim() : '';
    const messageBody =
      typeof reqBody.body === 'string' ? reqBody.body.trim() : '';
    const silent =
      typeof reqBody.silent === 'boolean' ? reqBody.silent : true;

    if (!TELEGRAM_BOT_TOKEN_RE.test(token)) {
      res.status(400).json({
        ok: false,
        error: 'Missing or invalid Telegram Bot Token.',
      });
      return;
    }

    if (!chatInput) {
      res.status(400).json({
        ok: false,
        error: 'Missing Telegram User ID or Chat ID.',
      });
      return;
    }

    if (!messageBody) {
      res.status(400).json({
        ok: false,
        error: 'Notification message body cannot be empty.',
      });
      return;
    }

    const resolved = await resolveTargetChatId(token, chatInput);
    if (!resolved.chatId) {
      res.status(400).json({
        ok: false,
        error: resolved.error || 'Invalid Telegram User/Chat ID.',
      });
      return;
    }

    const fullText = title ? `${title}: ${messageBody}` : messageBody;
    const text = fullText.slice(0, 4096);

    try {
      const tgRes = await fetch(
        `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`,
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            chat_id: resolved.chatId,
            text,
            disable_notification: silent,
          }),
        },
      );

      const tgData = (await tgRes.json()) as TelegramSendResponse;
      if (!tgRes.ok || !tgData.ok) {
        const desc = tgData.description || 'Telegram API rejected message.';
        const friendly = desc.toLowerCase().includes('chat not found')
          ? 'Chat not found. Open the bot in Telegram and send /start first, or verify the User/Chat ID.'
          : desc;
        res.status(400).json({
          ok: false,
          error: friendly,
        });
        return;
      }

      const targetChat = tgData.result?.chat;
      const recipientLabel = targetChat?.username
        ? `@${targetChat.username}`
        : targetChat?.title ||
          targetChat?.first_name ||
          resolved.resolvedLabel ||
          resolved.chatId;

      res.json({
        ok: true,
        recipient: recipientLabel,
        chatId: resolved.chatId,
      });
    } catch {
      res.status(502).json({
        ok: false,
        error: 'Network error communicating with Telegram API.',
      });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const {createServer} = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createServer({
      server: {
        middlewareMode: {server: httpServer},
        ws: {server: httpServer},
        hmr: hmrDisabled ? false : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

void startServer();
