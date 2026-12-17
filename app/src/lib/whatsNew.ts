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
    v: '0.7.6',
    items: [
      {
        icon: '📶',
        title: 'Wi-Fi pairing',
        text: 'Try the QR code or six digits again. If your device stays hidden, enter its local address along with the code.'
      }
    ]
  },
  {
    v: '0.7.5',
    items: [
      { icon: '🛠️', title: 'Away folder and Google Drive', text: 'The away folder now writes to Google Drive on Android, and if it can’t, Sync shows the real reason.' },
    ]
  },
  {
    v: '0.7.4',
    items: [
      { icon: '🛠️', title: 'Away folder crash fixed', text: 'On Android, a problem with the away folder could close the app shortly after opening. It stays open now.' },
    ]
  },
  {
    v: '0.7.3',
    items: [
      { icon: '☁️', title: 'Away folder syncs', text: 'The away folder now writes after every save and every few minutes. Pick your Drive Fuwa folder once and each app uses its own subfolder. Both devices need the same key code.' },
    ]
  },
  {
    v: '0.7.2',
    items: [
      { icon: '☁️', title: 'Away folder', text: 'Optional: sync through a folder you pick, like Google Drive. Everything is encrypted before it leaves your device. Use the key code to add a new device.' },
    ]
  },
  {
    v: '0.7.1',
    items: [
      { icon: '🏠', title: 'Fuwa Hub', text: 'Fuwa Hub on your PC can add cards and start a review. It stays on your devices.' },
      {
        icon: '🤖',
        title: 'Import from AI text',
        text: 'Copy a prompt into any chat, paste the reply on a deck, and add cards in one step.'
      }
    ]
  },
  {
    v: '0.7.0',
    items: [
      { icon: '🎨', title: 'Lay out your cards', text: 'Drag, resize and layer parts on the card, then type in the boxes below.' },
      { icon: '📐', title: 'Templates', text: 'Save a layout as a template and use it for new cards in any deck.' },
      { icon: '🖼️', title: 'More part types', text: 'Add pictures from files or the camera, record audio, and use cloze and hint parts.' }
    ]
  },
  {
    v: '0.6.3',
    items: [
      { icon: '🌙', title: 'Sync while away', text: 'Background sync works in release builds on Android, not only while debugging.' },
      { icon: '🔄', title: 'Same app only', text: 'A “newer version” notice compares Fuwa Cards on each device, not another Fuwa app.' },
      { icon: '📱', title: 'One listing per device', text: 'The paired list no longer shows the same phone or computer twice.' }
    ]
  },
  {
    v: '0.6.2',
    items: [
      { icon: '📱', title: 'Stays open', text: 'The app no longer closes right after it opens on Android.' }
    ]
  },
  {
    v: '0.6.1',
    items: [
      { icon: '🔄', title: 'Quiet sync', text: 'Paired devices sync when they can see each other. No notification.' },
      { icon: '🏠', title: 'At home, and away', text: 'Background sync and an encrypted folder stay off until you turn them on.' },
      { icon: '🪟', title: 'While Fuwa is closed', text: 'On Windows, a small helper can sync once and leave. It stays off until you turn it on.' },
      { icon: '📱', title: 'A lost phone', text: 'Remove a device you no longer have, or type a hotspot address.' },
      { icon: '✅', title: 'A checked update', text: 'An update from your phone, or one you download, is checked before it is kept.' },
      { icon: '🧪', title: 'On this computer', text: 'An experimental local switch in Settings stays off, and listens only here.' }
    ]
  },
  {
    v: '0.5.1',
    items: [
      { icon: '🃏', title: 'Easier to read', text: 'A card’s answer is one quiet line, and the deck shows Study when something is due.' },
      { icon: '✏️', title: 'Making a card', text: 'The preview, the fields, and Save sit in a calmer layout.' }
    ]
  },
  {
    v: '0.5.0',
    items: [
      { icon: '🖼️', title: 'Pictures and sound', text: 'Add a picture or a sound. It stays on this device and syncs only to your other one.' },
      { icon: '✏️', title: 'Blanks', text: 'Type [[word]] and you fill that word in while you study.' },
      { icon: '🎯', title: 'Cram', text: 'Hold to pick cards, then practise. The schedule stays as it was.' },
      { icon: '📊', title: 'Stats and settings', text: 'See each deck, and open Sync from a short settings list.' },
      { icon: '📱', title: 'Home widget', text: 'On Android, a home-screen widget shows how many cards are waiting.' },
      { icon: '🔄', title: 'Update both devices', text: 'Saves are format 5. Both devices need this version before they sync again.' }
    ]
  },
  {
    v: '0.4.0',
    items: [
      { icon: '🗂️', title: 'Templates', text: 'Name the parts of a card and place them where you want.' },
      { icon: '🔒', title: 'Make a card', text: 'A live preview sits on top. Unlock it to add, remove, or move a part.' },
      { icon: '🌸', title: 'New icon', text: 'The app icon is a periwinkle flower on a stack of cards.' },
      { icon: '🔄', title: 'Update both devices', text: 'Saves are format 4. Both devices need this version before they sync again.' }
    ]
  },
  {
    v: '0.3.1',
    items: [
      { icon: '🃏', title: 'The whole answer', text: 'Turning a card over shows the whole back, including on a phone.' },
      { icon: '📱', title: 'Clear of the bars', text: 'On Android, the status bar and the gesture bar no longer cover the screen.' }
    ]
  },
  {
    v: '0.3.0',
    items: [
      { icon: '📖', title: 'Study', text: 'Open Today and tap Study. Tap the card to see the answer.' },
      { icon: '✅', title: 'Again and Good', text: 'Two buttons. A card comes back when you would still remember it.' },
      { icon: '🎉', title: 'Done for today', text: 'A quiet summary of the sitting, then back to Today.' },
      { icon: '📁', title: 'Folders', text: 'Put decks in folders, nested as deep as you like. Today stays at the top of Home.' },
      { icon: '🔍', title: 'Find a card', text: 'Search the front and the back, or filter by New, Due, Learned, and Unlearned.' },
      { icon: '✓', title: 'Hold to select', text: 'Hold a tile or a card, then move it, copy it, or delete it.' }
    ]
  },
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

/** The newest shipped version that has notes (skip `Unreleased` until a release bump). */
export const NEWS_VERSION = NEWS.find((n) => n.v !== 'Unreleased')?.v ?? NEWS[0].v;

/** This device's own key. Not written into the synced save. */
export const NEWS_KEY = 'fuwa-cards-news';
