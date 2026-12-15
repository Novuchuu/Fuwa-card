import { startHubInbox, stopHubInbox } from '@fuwa/core/hub';
import { hubWriteToday, onDesktopApp } from '@fuwa/core/native';
import { cardsHubHandlers } from './hubHandlers';
import { buildCardsToday, mergePrevCardsToday } from './hubToday';
import { hubSnapshot, onChange, saveNow } from './store.svelte';

let todayTimer: ReturnType<typeof setTimeout> | null = null;

async function pushToday(): Promise<void> {
  if (!onDesktopApp()) return;
  const now = Date.now();
  const prev = await mergePrevCardsToday(now);
  const body = JSON.stringify(buildCardsToday(hubSnapshot(), now, prev));
  await hubWriteToday('cards', body);
}

function scheduleToday(): void {
  if (todayTimer) clearTimeout(todayTimer);
  todayTimer = setTimeout(() => {
    todayTimer = null;
    void pushToday();
  }, 1500);
}

export function startCardsHub(): () => void {
  if (!onDesktopApp()) return () => {};
  startHubInbox({
    app: 'cards',
    handlers: cardsHubHandlers(),
    buildToday: () => buildCardsToday(hubSnapshot(), Date.now(), null),
    onApplied: async () => {
      await saveNow();
      await pushToday();
    },
  });
  const stopChange = onChange(scheduleToday);
  void pushToday();
  return () => {
    stopHubInbox();
    stopChange();
    if (todayTimer) clearTimeout(todayTimer);
  };
}