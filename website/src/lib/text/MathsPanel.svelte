<script lang="ts">
	import { tick } from 'svelte';
	import * as m from '$lib/paraglide/messages.js';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import Maths from './Maths.svelte';
	import { insertText, mathsAt } from './writing';

	/** Where maths is put together from buttons, for whoever doesn't know LaTeX by heart. */
	let {
		id,
		field
	}: {
		id: string;
		/** Where it goes */
		field: () => HTMLTextAreaElement | undefined;
	} = $props();

	let panel = $state<HTMLElement>();
	let input = $state<HTMLTextAreaElement>();
	let latex = $state('');
	let used = $state(false);

	/** What the maths takes the place of, once it is done */
	let place: { field: HTMLTextAreaElement; start: number; end: number } | undefined;
	/** Whether it is there already, and being changed */
	let isChange = $state(false);

	/** What a button writes, with `|` where the caret goes, and the name of those without a sign */
	const shapes = [
		{ write: '\\frac{|}{}', shown: '\\frac{a}{b}', name: m.maths_fraction },
		{ write: '^{|}', shown: 'x^n', name: m.maths_power },
		{ write: '_{|}', shown: 'x_n', name: m.maths_index },
		{ write: '\\sqrt{|}', shown: '\\sqrt{x}', name: m.maths_root }
	];
	const signs = [
		['×', '\\times '],
		['÷', '\\div '],
		['±', '\\pm '],
		['≠', '\\neq '],
		['≈', '\\approx '],
		['≤', '\\leq '],
		['≥', '\\geq '],
		['∞', '\\infty '],
		['π', '\\pi '],
		['θ', '\\theta '],
		['α', '\\alpha '],
		['β', '\\beta '],
		['Δ', '\\Delta '],
		['°', '\\degree '],
		['∠', '\\angle '],
		['→', '\\to '],
		['∑', '\\sum_{|}^{}'],
		['∫', '\\int_{|}^{}'],
		['∈', '\\in '],
		['∪', '\\cup '],
		['∩', '\\cap '],
		['⊥', '\\perp '],
		['∥', '\\parallel '],
		['λ', '\\lambda ']
	];

	function write(text: string) {
		if (!input) return;
		const caret = text.indexOf('|');
		// What is selected goes where the caret would, as in √ around it
		const selected = input.value.slice(input.selectionStart, input.selectionEnd);
		const whole = caret === -1 ? text : text.replace('|', selected);
		insertText(input, whole, caret === -1 || selected ? whole.length : caret);
	}

	async function open() {
		used = true;
		const target = field();
		if (!target) return;
		const { value, selectionStart: start, selectionEnd: end } = target;
		const there = mathsAt(value, start);
		isChange = there !== undefined;
		place = { field: target, start: there?.start ?? start, end: there?.end ?? end };
		latex = there?.latex ?? value.slice(start, end);
		await tick();
		input?.focus();
	}

	function done() {
		const written = latex.trim();
		panel?.hidePopover();
		if (!place) return;
		place.field.focus();
		place.field.setSelectionRange(place.start, place.end);
		if (written || isChange) insertText(place.field, written && `$$${written}$$`);
	}
</script>

<div
	bind:this={panel}
	{id}
	popover="auto"
	role="dialog"
	aria-label={m.maths()}
	class="floating panel"
	style:position-anchor="--{id}"
	onbeforetoggle={(event) => {
		if (event.newState === 'open') open();
	}}
>
	{#if used}
		<div class={['shown', { example: !latex.trim() }]} aria-hidden={!latex.trim()}>
			<Maths latex={latex.trim() || 'x^2'} />
		</div>
		<!-- LaTeX runs from left to right, whatever the page does -->
		<!-- i18n-ignore -->
		<textarea
			bind:this={input}
			bind:value={
				() => latex, (text) => (latex = text.replace(/[\r\n$]+/g, ' '))
			}
			class="text-box"
			dir="ltr"
			rows="1"
			spellcheck="false"
			autocapitalize="off"
			placeholder="x^2"
			aria-label="LaTeX"
			maxlength="300"
			onkeydown={(event) => {
				if (event.key !== 'Enter' || event.isComposing) return;
				event.preventDefault();
				done();
			}}
		></textarea>
		<!-- The field keeps the focus, and a phone its keyboard -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="signs" dir="ltr" onmousedown={(event) => event.preventDefault()}>
			{#each shapes as shape (shape.write)}
				<button type="button" title={shape.name()} aria-label={shape.name()} onclick={() => write(shape.write)}>
					<Maths latex={shape.shown} />
				</button>
			{/each}
			{#each signs as [sign, text] (sign)}
				<button type="button" onclick={() => write(text)}>{sign}</button>
			{/each}
		</div>
		<FancyButton onclick={done}><span class="done">{m.insert()}</span></FancyButton>
	{/if}
</div>

<style>
	.panel {
		position: fixed;
		position-area: bottom span-left;
		position-try-fallbacks: flip-inline, bottom span-all;
		inset: auto;
		width: min(21em, 100vw - 1em);
		margin: 0.3em 0 0.5em;
		padding: 0.6em;
		flex-direction: column;
		gap: 0.6em;
	}

	.panel:popover-open {
		display: flex;
	}

	.panel:dir(rtl) {
		position-area: bottom span-right;
	}

	.shown {
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 3.2em;
		font-size: 1.3em;
	}

	.example {
		opacity: 0.3;
	}

	textarea {
		width: 100%;
		padding: 0.35em 0.7em;
		font: inherit;
		font-family: ui-monospace, Menlo, Consolas, monospace;
		resize: none;
		field-sizing: content;
	}

	.signs {
		display: grid;
		grid-template-columns: repeat(8, minmax(0, 1fr));
		gap: 0.2em;
	}

	.signs button {
		appearance: none;
		display: flex;
		align-items: center;
		justify-content: center;
		height: 2.2em;
		padding: 0;
		border: 0;
		border-radius: 0.4em;
		background: var(--hover);
		color: inherit;
		font: inherit;
		cursor: pointer;
	}

	.signs button:hover {
		background: var(--selected);
	}

	/* A fraction is two lines tall */
	.signs button:nth-child(-n + 4) {
		grid-column: span 2;
		height: 2.8em;
	}

	.signs button:first-child {
		font-size: 0.85em;
		height: calc(2.8em / 0.85);
	}

	.done {
		display: block;
		padding: 0.1em 0.5em;
		font-family: var(--alternative-font);
	}
</style>
