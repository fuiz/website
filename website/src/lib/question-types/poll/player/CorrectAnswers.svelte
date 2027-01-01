<script lang="ts">
	import SmallPicture from '$lib/media/SmallPicture.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import Formatted from '$lib/text/Formatted.svelte';
	import type { PollSlide } from '$lib/types';

	let { slide }: { slide: PollSlide } = $props();
</script>

<ul>
	{#each slide.answers as answer (answer.id)}
		<li><bdi>{#if answer.content.Media}<SmallPicture media={answer.content.Media} />{:else}<Formatted text={answer.content.Text} />{/if}</bdi></li>
	{/each}
</ul>
<div class="note">{m.opinion_no_correct()}</div>

<style>
	ul {
		display: flex;
		flex-direction: column;
		margin: 0;
		padding-inline-start: 1.4em;
		font-size: 0.95em;
		overflow-wrap: anywhere;
	}

	.note {
		font-size: 0.8em;
		font-style: italic;
		opacity: 0.6;
	}
</style>
