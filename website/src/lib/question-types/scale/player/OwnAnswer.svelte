<script lang="ts">
	import type { OwnAnswerProps } from '$lib/question-types/common/player/types';

	let { slide }: OwnAnswerProps<'Scale'> = $props();

	let { given, points, labels } = $derived(slide.phase === 'Open' ? slide.task : slide.outcome);

	/** What the host called this end of the scale, if it is one. */
	let end = $derived(
		given === points[0] ? labels.low : given === points.at(-1) ? labels.high : null
	);
</script>

<span class="point" data-keep="point-{given}">{given}</span>
{#if end}<bdi class="end">{end}</bdi>{/if}

<style>
	.point {
		display: inline-grid;
		place-items: center;
		min-width: 1.9em;
		height: 1.9em;
		box-sizing: border-box;
		padding-inline: 0.3em;
		margin-top: 0.2em;
		border-radius: 0.5em;
		background: var(--primary);
		color: var(--on-primary);
		font-family: var(--alternative-font);
		font-weight: 800;
	}

	.end {
		margin-inline-start: 0.3em;
	}
</style>
