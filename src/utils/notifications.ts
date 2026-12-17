import type {NotificationRelaySettings} from '../types';
import {
  DEFAULT_NOTIFICATION_RELAY_SETTINGS,
  loadNotificationRelaySettings,
} from './storage';

export interface TelegramServerStatus {
  serverBotConfigured: boolean;
  serverChatConfigured: boolean;
}

export interface TelegramDetectedChat {
  id: string;
  label: string;
  type: string;
}

const TELEGRAM_BOT_TOKEN_RE = /^\d{5,15}:[A-Za-z0-9_-]{20,64}$/;
const TELEGRAM_NUMERIC_CHAT_ID_RE = /^-?\d{5,20}$/;
const TELEGRAM_USERNAME_RE = /^[a-zA-Z0-9_]{3,64}$/;

interface TelegramUpdateItem {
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

let cachedTelegramServerStatus: TelegramServerStatus | null = null;
let pendingServerStatusPromise: Promise<TelegramServerStatus> | null = null;

function normalizeBotToken(rawToken?: string): string {
  return (rawToken || '').trim().replace(/^bot(?=\d+:)/i, '');
}

function normalizeChatInput(rawChat?: string): string {
  const value = (rawChat || '').trim();
  if (!value) return '';
  return value
    .replace(/^https?:\/\/(?:t\.me|telegram\.me)\//i, '')
    .replace(/\/+$/, '')
    .trim();
}

async function parseJsonSafely<T>(res: Response): Promise<T | null> {
  try {
    const text = await res.text();
    if (!text) return null;
    const trimmed = text.trim();
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
      return null;
    }
    return JSON.parse(trimmed) as T;
  } catch {
    return null;
  }
}

function extractChatsFromUpdates(
  updates: TelegramUpdateItem[],
): TelegramDetectedChat[] {
  const seen = new Set<string>();
  const chats: TelegramDetectedChat[] = [];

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

  return chats;
}

async function detectTelegramChatsDirect(token: string): Promise<{
  ok: boolean;
  chatId?: string;
  chats?: TelegramDetectedChat[];
  error?: string;
}> {
  if (!TELEGRAM_BOT_TOKEN_RE.test(token)) {
    return {
      ok: false,
      error:
        'Enter a valid Telegram Bot Token from @BotFather (format: 123456:ABC...).',
    };
  }

  try {
    const tgRes = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(token)}/getUpdates?limit=25`,
      {method: 'GET'},
    );
    const data = await parseJsonSafely<{
      ok?: boolean;
      description?: string;
      result?: TelegramUpdateItem[];
    }>(tgRes);

    if (!tgRes.ok || !data?.ok) {
      return {
        ok: false,
        error:
          data?.description || 'Could not verify bot token with Telegram.',
      };
    }

    const updates = Array.isArray(data.result) ? data.result : [];
    const chats = extractChatsFromUpdates(updates);
    if (chats.length === 0) {
      return {
        ok: false,
        chats: [],
        error:
          'No chats found yet. Open your bot in Telegram, press Start (or send "hi"), then tap Detect ID again.',
      };
    }

    return {
      ok: true,
      chatId: chats[0].id,
      chats,
    };
  } catch {
    return {
      ok: false,
      error: 'Unable to reach Telegram API. Please check your connection.',
    };
  }
}

async function resolveTargetChatIdDirect(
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
  try {
    const updatesRes = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(token)}/getUpdates?limit=50`,
      {method: 'GET'},
    );
    const updatesData = await parseJsonSafely<{
      ok?: boolean;
      result?: TelegramUpdateItem[];
    }>(updatesRes);
    if (updatesRes.ok && updatesData?.ok && Array.isArray(updatesData.result)) {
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
  } catch {
    // Fall through to @username attempt
  }

  return {
    chatId: `@${withoutAt}`,
    resolvedLabel: `@${withoutAt}`,
  };
}

async function sendTelegramDirect({
  token,
  rawChatId,
  title,
  body,
  silent,
}: {
  token: string;
  rawChatId: string;
  title: string;
  body: string;
  silent: boolean;
}): Promise<{
  ok: boolean;
  recipient?: string;
  error?: string;
}> {
  if (!TELEGRAM_BOT_TOKEN_RE.test(token)) {
    return {ok: false, error: 'Missing or invalid Telegram Bot Token.'};
  }
  const chatInput = normalizeChatInput(rawChatId);
  if (!chatInput) {
    return {ok: false, error: 'Missing Telegram User ID or Chat ID.'};
  }

  const resolved = await resolveTargetChatIdDirect(token, chatInput);
  if (!resolved.chatId) {
    return {
      ok: false,
      error: resolved.error || 'Invalid Telegram User/Chat ID.',
    };
  }

  const fullText = title ? `${title}: ${body}` : body;
  const form = new URLSearchParams({
    chat_id: resolved.chatId,
    text: fullText.slice(0, 4096),
    disable_notification: String(silent),
  });

  try {
    // URLSearchParams uses application/x-www-form-urlencoded (CORS simple request, no preflight)
    const tgRes = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`,
      {
        method: 'POST',
        body: form,
        keepalive: true,
      },
    );
    const tgData = await parseJsonSafely<{
      ok?: boolean;
      description?: string;
      result?: {
        chat?: {
          username?: string;
          title?: string;
          first_name?: string;
        };
      };
    }>(tgRes);

    if (!tgRes.ok || !tgData?.ok) {
      const desc = tgData?.description || 'Telegram API rejected message.';
      const friendly = desc.toLowerCase().includes('chat not found')
        ? 'Chat not found. Open the bot in Telegram and send /start first, or verify the User/Chat ID.'
        : desc;
      return {ok: false, error: friendly};
    }

    const targetChat = tgData.result?.chat;
    const recipient = targetChat?.username
      ? `@${targetChat.username}`
      : targetChat?.title ||
        targetChat?.first_name ||
        resolved.resolvedLabel ||
        resolved.chatId;

    return {ok: true, recipient};
  } catch {
    return {
      ok: false,
      error: 'Unable to reach Telegram API. Please check your connection.',
    };
  }
}

export async function getTelegramServerStatus(
  forceRefresh = false,
): Promise<TelegramServerStatus> {
  if (cachedTelegramServerStatus && !forceRefresh) {
    return cachedTelegramServerStatus;
  }
  if (pendingServerStatusPromise && !forceRefresh) {
    return pendingServerStatusPromise;
  }
  pendingServerStatusPromise = (async () => {
    try {
      const res = await fetch('/api/telegram/status', {method: 'GET'});
      if (res.ok) {
        const data = await parseJsonSafely<Partial<TelegramServerStatus>>(res);
        if (data) {
          const next: TelegramServerStatus = {
            serverBotConfigured: Boolean(data.serverBotConfigured),
            serverChatConfigured: Boolean(data.serverChatConfigured),
          };
          cachedTelegramServerStatus = next;
          return next;
        }
      }
    } catch {
      // Ignore network errors (e.g. offline or static hosting)
    } finally {
      pendingServerStatusPromise = null;
    }
    return (
      cachedTelegramServerStatus || {
        serverBotConfigured: false,
        serverChatConfigured: false,
      }
    );
  })();

  return pendingServerStatusPromise;
}

function readEffectiveNotificationSettings(
  override?: Partial<NotificationRelaySettings>,
): NotificationRelaySettings {
  const base =
    typeof window !== 'undefined'
      ? loadNotificationRelaySettings()
      : DEFAULT_NOTIFICATION_RELAY_SETTINGS;

  return {
    silentNotificationEnabled:
      override?.silentNotificationEnabled ?? base.silentNotificationEnabled,
    telegramRelayEnabled:
      override?.telegramRelayEnabled ?? base.telegramRelayEnabled,
    telegramBotToken: normalizeBotToken(
      override?.telegramBotToken ?? base.telegramBotToken,
    ),
    telegramChatId: (override?.telegramChatId ?? base.telegramChatId).trim(),
  };
}

export async function detectTelegramChats(botToken?: string): Promise<{
  ok: boolean;
  chatId?: string;
  chats?: TelegramDetectedChat[];
  error?: string;
}> {
  const normalizedToken = normalizeBotToken(botToken);

  try {
    const res = await fetch('/api/telegram/detect-chat', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({botToken: normalizedToken}),
    });

    const data = await parseJsonSafely<{
      ok?: boolean;
      chatId?: string;
      chats?: TelegramDetectedChat[];
      error?: string;
    }>(res);

    if (
      data &&
      res.status !== 404 &&
      res.status !== 405 &&
      res.status < 500
    ) {
      return {
        ok: Boolean(data.ok),
        chatId: data.chatId,
        chats: Array.isArray(data.chats) ? data.chats : [],
        error: data.error,
      };
    }
  } catch {
    // Fall through to direct Telegram API fallback
  }

  // Fallback: call Telegram Bot API directly (works in static previews & standalone PWA)
  if (normalizedToken) {
    return detectTelegramChatsDirect(normalizedToken);
  }

  return {
    ok: false,
    error: 'Enter your Telegram Bot Token above first, then tap Detect ID.',
  };
}

export function getNotificationPermissionState():
  | 'granted'
  | 'denied'
  | 'default'
  | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission === 'granted') {
    return true;
  }
  if (Notification.permission === 'denied') {
    return false;
  }
  try {
    const result = await Notification.requestPermission();
    return result === 'granted';
  } catch {
    return false;
  }
}

export async function dispatchSilentNotification({
  title,
  body,
  tag = 'silent-lock-notif',
  source = 'app',
  override,
}: {
  title: string;
  body: string;
  tag?: string;
  source?: 'search' | 'calculator' | 'lock-screen' | 'test' | 'app';
  override?: Partial<NotificationRelaySettings>;
}): Promise<{
  notified: boolean;
  relayed: boolean;
  telegramRelayed: boolean;
  telegramRecipient?: string;
  telegramError?: string;
}> {
  const effective = readEffectiveNotificationSettings(override);
  let notified = false;
  let relayed = false;
  let telegramRelayed = false;
  let telegramRecipient: string | undefined;
  let telegramError: string | undefined;

  // 1. PWA / Browser Silent Notification (Lock Screen)
  if (
    effective.silentNotificationEnabled &&
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'granted'
  ) {
    const options: NotificationOptions & {renotify?: boolean} = {
      body,
      silent: true,
      tag,
      renotify: true,
      icon: './pwa-192x192.png',
      badge: './pwa-192x192.png',
    };
    try {
      const reg = await navigator.serviceWorker?.getRegistration?.();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
      } else {
        new Notification(title, options);
      }
      notified = true;
    } catch {
      try {
        new Notification(title, options);
        notified = true;
      } catch {
        // Ignore in restricted preview iframes
      }
    }
  }

  // 2. Telegram Relay (Search, Calculator, Lock Screen)
  if (effective.telegramRelayEnabled) {
    const hasClientCreds = Boolean(
      effective.telegramBotToken && effective.telegramChatId,
    );
    const serverStatus = hasClientCreds
      ? {serverBotConfigured: false, serverChatConfigured: false}
      : await getTelegramServerStatus();

    const hasBot = Boolean(
      effective.telegramBotToken || serverStatus.serverBotConfigured,
    );
    const hasChat = Boolean(
      effective.telegramChatId || serverStatus.serverChatConfigured,
    );

    if (hasBot && hasChat) {
      const telegramFetchPromise = (async () => {
        let shouldFallbackDirect = false;

        try {
          const res = await fetch('/api/telegram/send', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({
              botToken: effective.telegramBotToken,
              chatId: effective.telegramChatId,
              title,
              body,
              silent: true,
            }),
            keepalive: true,
          });
          const data = await parseJsonSafely<{
            ok?: boolean;
            recipient?: string;
            error?: string;
          }>(res);

          if (
            !data ||
            res.status === 404 ||
            res.status === 405 ||
            res.status >= 500
          ) {
            shouldFallbackDirect = true;
          } else if (res.ok && data.ok) {
            telegramRelayed = true;
            telegramRecipient = data.recipient;
            relayed = true;
            return;
          } else {
            telegramError = data.error || 'Telegram delivery failed.';
            return;
          }
        } catch {
          shouldFallbackDirect = true;
        }

        if (shouldFallbackDirect) {
          if (hasClientCreds) {
            const direct = await sendTelegramDirect({
              token: effective.telegramBotToken,
              rawChatId: effective.telegramChatId,
              title,
              body,
              silent: true,
            });
            if (direct.ok) {
              telegramRelayed = true;
              telegramRecipient = direct.recipient;
              relayed = true;
            } else {
              telegramError = direct.error || 'Telegram delivery failed.';
            }
          } else {
            telegramError =
              'Enter your Telegram Bot Token and User/Chat ID first.';
          }
        }
      })();

      // Wait briefly so test alerts and Search Log know outcome while keepalive preserves flight across redirect
      await Promise.race([
        telegramFetchPromise,
        new Promise<void>((resolve) => {
          window.setTimeout(() => {
            if (!telegramRelayed && !telegramError) {
              relayed = true;
            }
            resolve();
          }, 1500);
        }),
      ]);
    } else if (source === 'test') {
      telegramError = !hasBot
        ? 'Enter a Telegram Bot Token first.'
        : 'Enter a Telegram User/Chat ID or @username first.';
    }
  }

  return {
    notified,
    relayed,
    telegramRelayed,
    telegramRecipient,
    telegramError,
  };
}
