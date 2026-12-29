<script lang="ts">
	import type { IdlessScaleSlide } from '$lib/types';

	let {
		slide
	}: {
		slide: IdlessScaleSlide;
	} = $props();

	let points = $derived(
		slide.max >= slide.min
			? Array.from({ length: slide.max - slide.min + 1 }, (_, i) => slide.min + i)
			: []
	);
</script>

<div class="preview">
	<div class="points">
		{#each points as point (point)}
			<span class="point">{point}</span>
		{/each}
	</div>
	<div class="labels">
		<bdi>{slide.labels.low ?? ''}</bdi>
		<bdi class="high">{slide.labels.high ?? ''}</bdi>
	</div>
</div>

<style>
	.preview {
		flex-shrink: 0;
		padding: 0.4em 0.5em;
		display: flex;
		flex-direction: column;
		gap: 0.25em;
	}

	.points {
		display: flex;
		gap: 0.2em;
		justify-content: center;
	}

	.point {
		/* all of them on one line, 0 to 10 included */
		flex: 0 1 1.9em;
		min-width: 0;
		padding-block: 0.1em;
		text-align: center;
		border-radius: 0.3em;
		/* Only visible in forced-colors mode, where the fill is dropped. */
		border: 1px solid transparent;
		background: var(--surface-container-high);
		font-family: var(--alternative-font);
		font-size: 0.8em;
	}

	.labels {
		display: flex;
		justify-content: space-between;
		gap: 0.4em;
		font-size: 0.7em;
		opacity: 0.75;
	}

	.labels > * {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.high {
		text-align: end;
	}
</style>
