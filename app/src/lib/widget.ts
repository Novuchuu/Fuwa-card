/** Tell the Android home-screen widget the latest numbers. Ignored in the browser. */
export async function publishWidget(text: string): Promise<void> {
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('write_widget', { text });
  } catch {
    /* The browser has no widget. */
  }
}
