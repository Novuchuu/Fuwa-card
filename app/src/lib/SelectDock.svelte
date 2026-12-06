<script lang="ts">
  let {
    onmove,
    oncopy,
    onmore,
    ondelete,
    oncram,
    more = true
  }: {
    onmove: () => void;
    oncopy: () => void;
    onmore: () => void;
    ondelete: () => void;
    oncram: () => void;
    more?: boolean;
  } = $props();
</script>

<nav class="dock" aria-label="Selection">
  <button type="button" onclick={oncram}>Cram</button>
  <button type="button" onclick={onmove}>Move</button>
  <button type="button" onclick={oncopy}>Copy</button>
  <button type="button" onclick={onmore} disabled={!more}>More</button>
  <button type="button" class="danger" onclick={ondelete}>Delete</button>
</nav>
