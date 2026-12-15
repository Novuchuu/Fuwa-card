<script lang="ts">
  import McpSettings from '@fuwa/core/ui/McpSettings.svelte';
  import HubCommandsSettings from '@fuwa/core/ui/HubCommandsSettings.svelte';

  let { onback, onsync }: { onback: () => void; onsync: () => void } = $props();
</script>

<div class="bar">
  <button type="button" class="nav" onclick={onback}>‹</button>
  <h1 class="grow">Settings</h1>
</div>
<ul class="rows">
  <li><button type="button" class="rowcard stack" onclick={onsync}><span class="front">Sync</span><span class="subline">Pair another device on this Wi-Fi</span></button></li>
  <li class="rowcard stack"><span class="front">Study</span><span class="subline">10 new cards a day. Again and Good. Nothing to change.</span></li>
</ul>
<HubCommandsSettings />
<McpSettings />
