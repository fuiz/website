<script lang="ts">
	import { tick } from 'svelte';
	import * as m from '$lib/paraglide/messages.js';
	import IconButton from '$lib/ui/IconButton.svelte';
	import ArrowDownward from '~icons/material-symbols/arrow-downward';
	import ArrowUpward from '~icons/material-symbols/arrow-upward';

	/** The arrows that move an answer among the others. */
	let {
		index,
		count,
		text,
		onmove
	}: {
		index: number;
		count: number;
		/** The answer itself, to say where it went */
		text: string;
		onmove: (to: number) => void;
	} = $props();

	let buttons = $state<HTMLElement>();
	let moved = $state('');

	async function move(to: number) {
		const up = to < index;
		onmove(to);
		await tick();
		// Taken along to its new place, a button loses the focus; at the end it is of no more use.
		const [upwards, downwards] = buttons?.querySelectorAll('button') ?? [];
		const same = up ? upwards : downwards;
		(same?.disabled ? (up ? downwards : upwards) : same)?.focus({ preventScroll: true });
		moved = `${text || m.answer_text()}, ${to + 1} / ${count}`;
	}
</script>

<div class="moves" bind:this={buttons}>
	<IconButton
		alt={m.move_up()}
		label="{m.move_up()}: {text || index + 1}"
		disabled={index === 0}
		onclick={() => move(index - 1)}
	>
		<ArrowUpward height="1.25em" />
	</IconButton>
	<IconButton
		alt={m.move_down()}
		label="{m.move_down()}: {text || index + 1}"
		disabled={index === count - 1}
		onclick={() => move(index + 1)}
	>
		<ArrowDownward height="1.25em" />
	</IconButton>
	<span class="sr-only" role="status">{moved}</span>
</div>

<style>
	.moves {
		position: relative;
		display: flex;
		--icon-pad: 0.2em;
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
