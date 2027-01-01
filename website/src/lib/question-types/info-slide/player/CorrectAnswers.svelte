<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import Formatted from '$lib/text/Formatted.svelte';
	import type { InfoSlide } from '$lib/types';

	let { slide }: { slide: InfoSlide } = $props();
</script>

{#if slide.body}
	<p class="body" dir="auto"><Formatted text={slide.body} /></p>
{/if}
<div class="note">{m.info_slide_note()}</div>

<style>
	.body {
		margin: 0;
		font-size: 0.9em;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.note {
		font-size: 0.8em;
		font-style: italic;
		opacity: 0.6;
	}
</style>
