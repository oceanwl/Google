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
  ntfyTopic,
  webhookUrl,
  delayMs = 0,
  silent = true,
  webhookFormat = 'text',
}: {
  title: string;
  body: string;
  tag?: string;
  ntfyTopic?: string;
  webhookUrl?: string;
  delayMs?: number;
  silent?: boolean;
  webhookFormat?: 'text' | 'json';
}): Promise<{notified: boolean; relayed: boolean}> {
  let notified = false;
  let relayed = false;

  // 1. PWA / Browser Silent Notification (appears silently on iOS / device Lock Screen)
  if (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'granted'
  ) {
    const fireLocal = async () => {
      const options: NotificationOptions & {renotify?: boolean} = {
        body,
        silent,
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
      } catch {
        try {
          new Notification(title, options);
        } catch {
          // Ignore in restricted preview iframes
        }
      }
    };

    if (delayMs > 0) {
      window.setTimeout(() => {
        void fireLocal();
      }, delayMs);
    } else {
      await fireLocal();
    }
    notified = true;
  }

  // 2. Optional ntfy.sh silent push (?p=2 sets priority=low for silent lock screen delivery)
  if (ntfyTopic && ntfyTopic.trim()) {
    const topicSlug = ntfyTopic
      .trim()
      .replace(/^https?:\/\/ntfy\.sh\//i, '')
      .replace(/^\/+/, '');
    const url = `https://ntfy.sh/${encodeURIComponent(topicSlug)}?p=2`;
    try {
      void fetch(url, {
        method: 'POST',
        headers: {
          Title: title,
          Priority: 'low',
        },
        body,
        keepalive: true,
      }).catch(() => {});
      relayed = true;
    } catch {
      // Silently ignore network errors
    }
  }

  // 3. Optional custom webhook URL
  if (webhookUrl && webhookUrl.trim() && /^https?:\/\//i.test(webhookUrl.trim())) {
    try {
      const payload =
        webhookFormat === 'json'
          ? JSON.stringify({
              title,
              query: body,
              silent,
              timestamp: Date.now(),
            })
          : body;
      void fetch(webhookUrl.trim(), {
        method: 'POST',
        headers:
          webhookFormat === 'json'
            ? {'Content-Type': 'application/json'}
            : {
                'Content-Type': 'text/plain',
                Title: title,
                Priority: 'min',
              },
        body: payload,
        keepalive: true,
      }).catch(() => {});
      relayed = true;
    } catch {
      // Silently ignore network errors
    }
  }

  return {notified, relayed};
}

