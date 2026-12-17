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

let cachedTelegramServerStatus: TelegramServerStatus | null = null;
let pendingServerStatusPromise: Promise<TelegramServerStatus> | null = null;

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
        const data = (await res.json()) as Partial<TelegramServerStatus>;
        const next: TelegramServerStatus = {
          serverBotConfigured: Boolean(data.serverBotConfigured),
          serverChatConfigured: Boolean(data.serverChatConfigured),
        };
        cachedTelegramServerStatus = next;
        return next;
      }
    } catch {
      // Ignore network errors (e.g. offline)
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
    telegramBotToken: (
      override?.telegramBotToken ?? base.telegramBotToken
    ).trim(),
    telegramChatId: (override?.telegramChatId ?? base.telegramChatId).trim(),
  };
}

export async function detectTelegramChats(botToken?: string): Promise<{
  ok: boolean;
  chatId?: string;
  chats?: TelegramDetectedChat[];
  error?: string;
}> {
  try {
    const res = await fetch('/api/telegram/detect-chat', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({botToken: botToken?.trim() || ''}),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      chatId?: string;
      chats?: TelegramDetectedChat[];
      error?: string;
    };
    return {
      ok: Boolean(data.ok),
      chatId: data.chatId,
      chats: Array.isArray(data.chats) ? data.chats : [],
      error: data.error,
    };
  } catch {
    return {
      ok: false,
      error: 'Could not reach server to detect Telegram chat ID.',
    };
  }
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
    const serverStatus =
      effective.telegramBotToken && effective.telegramChatId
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
          const data = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            recipient?: string;
            error?: string;
          };
          if (res.ok && data.ok) {
            telegramRelayed = true;
            telegramRecipient = data.recipient;
            relayed = true;
          } else {
            telegramError = data.error || 'Telegram delivery failed.';
          }
        } catch {
          telegramError = 'Could not connect to Telegram relay endpoint.';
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
