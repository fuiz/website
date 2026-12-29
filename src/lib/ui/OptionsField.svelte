<script lang="ts" generics="T">
	import type { Snippet } from 'svelte';
	import ExpandMore from '~icons/material-symbols/expand-more';
	import SectionLabel from './SectionLabel.svelte';

	let {
		id,
		label,
		options,
		selected = $bindable(),
		map,
		leading
	}: {
		id: string;
		label: string;
		options: readonly T[];
		selected: T | undefined;
		map: (value: T) => string;
		leading?: Snippet;
	} = $props();

	/** A choice left out of a fuiz means the same as `null`, no limit, where that is an option */
	const current = $derived(
		selected === undefined ? options.find((option) => option === null) : selected
	);

	let popoverEl = $state<HTMLDivElement>();

	const choices = () => [...(popoverEl?.querySelectorAll('button') ?? [])];

	/** Opens on the option chosen now, for the arrow keys to go on from. */
	function ontoggle(event: ToggleEvent) {
		if (event.newState !== 'open') return;
		(choices()[options.indexOf(current as T)] ?? choices()[0])?.focus({
			preventScroll: true
		});
	}

	function onkeydown(event: KeyboardEvent) {
		const all = choices();
		const at = all.indexOf(document.activeElement as HTMLButtonElement);
		const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[event.key];
		if (to === undefined) return;
		event.preventDefault();
		all[Math.min(all.length - 1, Math.max(0, to))]?.focus();
	}
</script>

<button class="trigger" type="button" popovertarget={id} style:anchor-name="--{id}">
	<SectionLabel>{label}</SectionLabel>
	<div class="value">
		{@render leading?.()}
		<span class="chosen">{current === undefined ? '' : map(current)}</span>
		<span class="chev"><ExpandMore height="1.1em" width="1.1em" /></span>
	</div>
</button>

<!-- Only listens to the options inside -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	bind:this={popoverEl}
	{ontoggle}
	{onkeydown}
	{id}
	popover="auto"
	class="dropdown"
	style:position-anchor="--{id}"
>
	{#each options as opt, i (i)}
		<button
			type="button"
			class="opt"
			class:selected={opt === current}
			aria-pressed={opt === current}
			onclick={() => {
				selected = opt;
				popoverEl?.hidePopover();
			}}
		>
			{map(opt)}
		</button>
	{/each}
</div>

<style>
	.trigger {
		appearance: none;
		font: inherit;
		color: inherit;
		text-align: start;
		border: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.2em;
		background: none;
		cursor: pointer;
		transition: background-color var(--quick) var(--ease-out);
		box-sizing: border-box;
	}

	.trigger:focus-visible {
		outline: none;
	}

	.trigger:focus-visible .value {
		outline: 3px solid var(--on-surface);
		outline-offset: 2px;
	}

	.chev {
		display: flex;
		margin-inline-start: auto;
	}

	.trigger:hover .value {
		background-image: linear-gradient(var(--hover), var(--hover));
	}

	.value {
		display: flex;
		align-items: center;
		gap: 0.3em;
		border: 1px solid var(--outline);
		border-radius: 0.7em;
		padding-block: 0.35em;
		padding-inline: 0.6em 0.5em;
		background: var(--surface);
	}

	.dropdown {
		flex-direction: column;
		gap: 0.1em;
		position: fixed;
		position-area: bottom span-right;
		position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline;
		inset: unset;
		margin: 0.3em 0;
		padding: 0.3em;
		background: var(--surface-container-high);
		border: 1px solid transparent;
		border-radius: 0.5em;
		color: inherit;
		min-width: 7em;
		box-shadow:
			0 1px 3px color-mix(in srgb, var(--shadow-color) 12%, transparent),
			0 8px 24px color-mix(in srgb, var(--shadow-color) 24%, transparent);
	}

	/* Only what shows it is said here: the rest holds while it closes too */
	.dropdown:popover-open {
		display: flex;
	}

	.dropdown:dir(rtl) {
		position-area: bottom span-left;
	}

	.dropdown::backdrop {
		background: transparent;
	}

	.opt {
		appearance: none;
		font: inherit;
		color: inherit;
		background: none;
		border: 1px solid transparent;
		border-radius: 0.4em;
		padding: 0.3em 0.55em;
		text-align: start;
		cursor: pointer;
		transition: background-color var(--quick) var(--ease-out);
	}

	.opt:hover {
		background: var(--hover);
	}

	.opt:focus-visible {
		outline: 2px solid var(--on-surface);
		outline-offset: -2px;
	}

	.opt.selected {
		background: var(--selected);
		font-weight: 700;
	}

	/* Two to a row on a phone, where names and values that take a second line would
	   leave the rows uneven. */
	@media (max-width: 30em) {
		.trigger {
			min-width: 0;
			font-size: 0.9em;
		}

		.chosen {
			white-space: nowrap;
			overflow: hidden;
			text-overflow: ellipsis;
		}
	}
</style>
