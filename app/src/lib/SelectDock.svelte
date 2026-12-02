<script lang="ts">
  let {
    onmove,
    oncopy,
    onmore,
    ondelete,
    more = true
  }: {
    onmove: () => void;
    oncopy: () => void;
    onmore: () => void;
    ondelete: () => void;
    more?: boolean;
  } = $props();
</script>

<nav class="dock" aria-label="Selection">
  <button type="button" disabled title="Cram is not in this version yet">Cram</button>
  <button type="button" onclick={onmove}>Move</button>
  <button type="button" onclick={oncopy}>Copy</button>
  <button type="button" onclick={onmore} disabled={!more}>More</button>
  <button type="button" class="danger" onclick={ondelete}>Delete</button>
</nav>
