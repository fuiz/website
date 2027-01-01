<script lang="ts">
	import SliderTrack from '$lib/game/SliderTrack.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import AnswersLayout from '$lib/question-types/common/host/AnswersLayout.svelte';
	import type { AnswersProps } from '$lib/question-types/common/host/types';

	let { bindableGameInfo = $bindable(), task, ...shared }: AnswersProps<'Slider'> = $props();

	let { range, unit } = $derived(task);
</script>

<AnswersLayout
	bind:bindableGameInfo
	{...shared}
>
	<div class="area" data-appear="2">
		<div class="hint">{m.slider_host_hint()}</div>
		<SliderTrack {range} {unit} />
	</div>
</AnswersLayout>

<style>
	.area {
		display: flex;
		flex-direction: column;
		gap: 0.6em;
		padding: 1.5em clamp(1em, 6vw, 5em) 2em;
		font-size: 1.3em;
	}

	.hint {
		text-align: center;
		text-wrap: balance;
		opacity: 0.7;
		font-family: var(--alternative-font);
	}
</style>
