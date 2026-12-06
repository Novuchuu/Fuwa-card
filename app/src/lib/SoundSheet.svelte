<script lang="ts">
  let { onuse }: { onuse: (file: { mime: string; name: string; data: string }) => void } = $props();

  let tab = $state<'file' | 'record'>('file');
  let rec = $state<MediaRecorder | null>(null);
  let blob = $state<Blob | null>(null);
  let url = $state('');
  let start = $state(0);
  let end = $state(0);
  let err = $state('');

  const accept = '.mp3,.m4a,.aac,.wav,.ogg,.opus,.flac,audio/mpeg,audio/mp4,audio/aac,audio/wav,audio/ogg,audio/flac,audio/webm';

  function b64(file: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
      reader.onerror = () => reject(new Error('Could not read that file.'));
      reader.readAsDataURL(file);
    });
  }

  async function chosen(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    if (file.size > 4_000_000) {
      err = 'That file is too big.';
      return;
    }
    err = '';
    onuse({ mime: (file.type || 'audio/mpeg').split(';')[0], name: file.name, data: await b64(file) });
  }

  async function down() {
    err = '';
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : '';
    const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => chunks.push(ev.data);
    recorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      const next = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
      if (url) URL.revokeObjectURL(url);
      blob = next;
      url = URL.createObjectURL(next);
      const audio = new Audio(url);
      audio.onloadedmetadata = () => (end = Number.isFinite(audio.duration) ? audio.duration : 0);
    };
    recorder.start();
    rec = recorder;
  }

  function up() {
    if (rec && rec.state === 'recording') rec.stop();
    rec = null;
  }

  async function keep() {
    if (!blob) return;
    let out = blob;
    let mime = (blob.type || 'audio/webm').split(';')[0];
    try {
      const ctx = new AudioContext();
      const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
      const rate = decoded.sampleRate;
      const a = Math.max(0, Math.floor(start * rate));
      const b = Math.min(decoded.length, Math.max(a + 1, Math.floor(end * rate)));
      const cut = ctx.createBuffer(decoded.numberOfChannels, b - a, rate);
      for (let c = 0; c < decoded.numberOfChannels; c++) cut.getChannelData(c).set(decoded.getChannelData(c).subarray(a, b));
      out = wav(cut);
      mime = 'audio/wav';
      await ctx.close();
    } catch {
      out = blob;
    }
    if (out.size > 4_000_000) {
      err = 'That recording is too big.';
      return;
    }
    onuse({ mime, name: 'recording.wav', data: await b64(out) });
  }

  function wav(buffer: AudioBuffer): Blob {
    const channels = buffer.numberOfChannels;
    const rate = buffer.sampleRate;
    const samples = buffer.length;
    const bytes = new ArrayBuffer(44 + samples * channels * 2);
    const view = new DataView(bytes);
    const write = (at: number, text: string) => {
      for (let i = 0; i < text.length; i++) view.setUint8(at + i, text.charCodeAt(i));
    };
    write(0, 'RIFF');
    view.setUint32(4, 36 + samples * channels * 2, true);
    write(8, 'WAVE');
    write(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, channels, true);
    view.setUint32(24, rate, true);
    view.setUint32(28, rate * channels * 2, true);
    view.setUint16(32, channels * 2, true);
    view.setUint16(34, 16, true);
    write(36, 'data');
    view.setUint32(40, samples * channels * 2, true);
    let offset = 44;
    for (let i = 0; i < samples; i++) {
      for (let c = 0; c < channels; c++) {
        const s = Math.max(-1, Math.min(1, buffer.getChannelData(c)[i]));
        view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        offset += 2;
      }
    }
    return new Blob([bytes], { type: 'audio/wav' });
  }
</script>

<div class="row">
  <button type="button" class="btn" class:quiet={tab !== 'file'} onclick={() => (tab = 'file')}>File</button>
  <button type="button" class="btn" class:quiet={tab !== 'record'} onclick={() => (tab = 'record')}>Record</button>
</div>
{#if tab === 'file'}
  <label>
    Sound file
    <input type="file" {accept} onchange={chosen} />
  </label>
{:else}
  <button type="button" class="btn" onpointerdown={down} onpointerup={up} onpointercancel={up}>{rec ? 'Recording' : 'Hold to record'}</button>
  {#if url}
    <audio src={url} controls></audio>
    <label>Start <input type="number" min="0" step="0.1" bind:value={start} /></label>
    <label>End <input type="number" min="0" step="0.1" bind:value={end} /></label>
    <button type="button" class="btn" onclick={keep}>Use this sound</button>
  {/if}
{/if}
{#if err}<p class="err">{err}</p>{/if}
