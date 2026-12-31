<script lang="ts">
	import SmallPicture from '$lib/media/SmallPicture.svelte';
	import Formatted from '$lib/text/Formatted.svelte';
	import type { MultipleChoiceSlide } from '$lib/types';

	let { slide }: { slide: MultipleChoiceSlide } = $props();
</script>

<ul>
	{#each slide.answers.filter((a) => a.correct) as answer (answer.id)}
		<li><bdi>{#if answer.content.Media}<SmallPicture media={answer.content.Media} />{:else}<Formatted text={answer.content.Text} />{/if}</bdi></li>
	{/each}
</ul>

<style>
	ul {
		display: flex;
		flex-direction: column;
		margin: 0;
		padding-inline-start: 1.4em;
		font-size: 0.95em;
		overflow-wrap: anywhere;
	}
</style>
