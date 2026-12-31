<script lang="ts">
	import Formatted from '$lib/text/Formatted.svelte';
	import type { OrderSlide } from '$lib/types';

	let { slide }: { slide: OrderSlide } = $props();
</script>

{#if slide.axis_labels.from}
	<div class="axis-label"><bdi>{slide.axis_labels.from}</bdi></div>
{/if}
<ol>
	{#each slide.answers as answer (answer.id)}
		<li><bdi><Formatted text={answer.text} /></bdi></li>
	{/each}
</ol>
{#if slide.axis_labels.to}
	<div class="axis-label"><bdi>{slide.axis_labels.to}</bdi></div>
{/if}

<style>
	ol {
		display: flex;
		flex-direction: column;
		margin: 0;
		padding-inline-start: 1.4em;
		font-size: 0.95em;
		overflow-wrap: anywhere;
	}

	.axis-label {
		font-size: 0.85em;
		font-style: italic;
		opacity: 0.7;
	}
</style>
