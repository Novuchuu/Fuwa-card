<script lang="ts">
  let { onback, onsync }: { onback: () => void; onsync: () => void } = $props();
</script>

<div class="bar">
  <button type="button" class="back" onclick={onback}>‹</button>
  <h1 class="grow">Settings</h1>
</div>
<ul class="rows">
  <li><button type="button" class="rowcard" onclick={onsync}><span class="front">Sync</span><span class="back">Pair another device on this Wi-Fi</span></button></li>
  <li class="rowcard"><span class="front">Study</span><span class="back">10 new cards a day. Again and Good. Nothing to change.</span></li>
</ul>
