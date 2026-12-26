<script lang="ts">
	import type { Snippet } from 'svelte';
	import { glideTiles } from '$lib/tileTransition';

	let { children }: { children: Snippet } = $props();

	glideTiles('/[[locale]]/library', '/[[locale]]/library/public/[id]');
</script>

{@render children()}
