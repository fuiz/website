<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import type { ScaleSlide } from '$lib/types';

	let { slide }: { slide: ScaleSlide } = $props();
</script>

<div class="summary">
	{slide.style === 'Nps' ? m.nps_scale() : m.scale()} · <bdi dir="ltr">{slide.min}–{slide.max}</bdi>
</div>
{#if slide.labels.low || slide.labels.high}
	<div class="labels">
		<bdi>{slide.labels.low ?? ''}</bdi>
		{#if slide.labels.low && slide.labels.high}<span class="arrow">→</span>{/if}
		<bdi>{slide.labels.high ?? ''}</bdi>
	</div>
{/if}
<div class="note">{m.opinion_no_correct()}</div>

<style>
	.summary {
		font-size: 0.95em;
	}

	.labels {
		font-size: 0.85em;
		opacity: 0.75;
		overflow-wrap: anywhere;
	}

	.arrow {
		display: inline-block;
	}

	/* from the first label to the second, whichever way the page runs */
	.arrow:dir(rtl) {
		transform: scaleX(-1);
	}

	.note {
		font-size: 0.8em;
		font-style: italic;
		opacity: 0.6;
	}
</style>
