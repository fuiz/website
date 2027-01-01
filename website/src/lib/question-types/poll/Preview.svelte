<script lang="ts">
	import SmallPicture from '$lib/media/SmallPicture.svelte';
	import Formatted from '$lib/text/Formatted.svelte';
	import type { IdlessPollSlide } from '$lib/types';
	import { paletteClass } from '$lib/ui/palette';

	let {
		slide
	}: {
		slide: IdlessPollSlide;
	} = $props();
</script>

<div class="answers">
	{#each slide.answers as answer, index (index)}
		<div class={['bar', paletteClass(index)]}>
			<bdi>{#if answer.Media}<SmallPicture media={answer.Media} />{:else}<Formatted text={answer.Text} />{/if}</bdi>
		</div>
	{/each}
</div>

<style>
	.answers {
		flex-shrink: 0;
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 0.3em;
		padding: 0.4em;
		font-size: 0.85em;
	}

	/* An odd one out takes the whole row rather than leaving a hole beside it. */
	.bar:last-child:nth-child(odd) {
		grid-column: 1 / -1;
	}

	.bar {
		min-height: 1.4em;
		padding: 0.15em 0.3em;
		border-radius: 0.4em;
		border: 1px solid transparent;
		background-color: var(--btn-bg);
		color: #ffffff;
		display: flex;
		align-items: center;
		justify-content: center;
		text-align: center;
		word-break: break-word;
		line-height: 1.2;
	}
</style>
