/**
 * "What's new", shown once on this device (WhatsNew.svelte). Newest version first. Keep each item to a title
 * and one short sentence. The seen version stays on this device only. It is not part of the synced decks.
 */
export interface NewsItem {
  icon: string;
  title: string;
  text: string;
}

export const NEWS: { v: string; items: NewsItem[] }[] = [
  {
    v: '0.2.0',
    items: [
      { icon: '📖', title: 'Study', text: 'Open Today and tap Study. Tap the card to see the answer.' },
      { icon: '✅', title: 'Again and Good', text: 'Two buttons. A card comes back when you would still remember it.' },
      { icon: '🎉', title: 'Done for today', text: 'A quiet summary of the sitting, then back to Today.' }
    ]
  },
  {
    v: '0.1.0',
    items: [
      { icon: '🃏', title: 'Decks and cards', text: 'Make a deck, add a card with a front and a back, and it is still there next time.' },
      { icon: '🔄', title: 'Sync at home', text: 'Pair another device on the same Wi-Fi. No account.' }
    ]
  }
];

/** The newest version that has notes. */
export const NEWS_VERSION = NEWS[0].v;

/** This device's own key. Not written into the synced save. */
export const NEWS_KEY = 'fuwa-cards-news';
