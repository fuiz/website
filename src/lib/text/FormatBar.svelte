<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import Bold from '~icons/ui/bold';
	import Code from '~icons/ui/code';
	import Root from '~icons/ui/root';
	import MathsPanel from './MathsPanel.svelte';
	import { toggleCode, toggleMark } from './writing';

	/** Makes what is selected bold or code, and brings maths into the field being written. */
	let {
		field
	}: {
		/** Where the text goes: the field being written, or the last that was */
		field: () => HTMLTextAreaElement | undefined;
	} = $props();

	function apply(change: (field: HTMLTextAreaElement) => void) {
		const target = field();
		if (!target) return;
		target.focus();
		change(target);
	}
</script>

<!-- The field keeps the focus, with what is selected in it -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="bar" onmousedown={(event) => event.preventDefault()}>
	<button
		type="button"
		title={m.bold()}
		aria-label={m.bold()}
		onclick={() => apply((target) => toggleMark(target, '**'))}
	>
		<Bold height="1.15em" width="1.15em" />
	</button>
	<button
		type="button"
		title={m.code()}
		aria-label={m.code()}
		onclick={() => apply((target) => toggleCode(target, target.dataset.rich === 'lines'))}
	>
		<Code height="1.15em" width="1.15em" />
	</button>
	<button
		type="button"
		title={m.maths()}
		aria-label={m.maths()}
		popovertarget="maths"
		style:anchor-name="--maths"
	>
		<Root height="1.15em" width="1.15em" />
	</button>
</div>
<MathsPanel id="maths" {field} />

<style>
	.bar {
		display: flex;
		justify-content: flex-end;
		gap: 0.15em;
	}

	button {
		appearance: none;
		display: flex;
		padding: 0.35em;
		border: 0;
		border-radius: 0.4em;
		background: none;
		color: var(--on-surface-variant);
		font: inherit;
		cursor: pointer;
	}

	button:hover {
		background: var(--hover);
		color: var(--on-surface);
	}
</style>
