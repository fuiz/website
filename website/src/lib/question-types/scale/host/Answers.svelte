<script lang="ts">
	import ScalePicker from '$lib/game/ScalePicker.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import AnswersLayout from '$lib/question-types/common/host/AnswersLayout.svelte';
	import type { AnswersProps } from '$lib/question-types/common/host/types';

	let { bindableGameInfo = $bindable(), task, ...shared }: AnswersProps<'Scale'> = $props();

	let { points, labels, style } = $derived(task);
</script>

<AnswersLayout
	bind:bindableGameInfo
	{...shared}
>
	<div class="area" data-appear="2">
		<div class="hint">{style === 'Nps' ? m.nps_host_hint() : m.scale_host_hint()}</div>
		<ScalePicker {points} {labels} {style} />
	</div>
</AnswersLayout>

<style>
	.area {
		display: flex;
		flex-direction: column;
		gap: 0.8em;
		padding: 1.5em clamp(1em, 6vw, 5em) 2em;
		font-size: 1.2em;
	}

	.hint {
		text-align: center;
		text-wrap: balance;
		opacity: 0.7;
		font-family: var(--alternative-font);
	}
</style>
