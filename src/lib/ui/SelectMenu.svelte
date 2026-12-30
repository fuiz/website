<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * The choices that open below a SelectTrigger with this id as its `popovertarget`:
	 * SelectOptions, with a SelectSearch above them where there are many.
	 */
	let {
		id,
		label,
		align = 'start',
		wide = false,
		onclose,
		children
	}: {
		id: string;
		/** What is being chosen, for screen readers */
		label?: string;
		/** The side of the button it lines up with */
		align?: 'start' | 'end';
		/** Takes the whole width of a phone, where neither side of the button has room for it */
		wide?: boolean;
		onclose?: () => void;
		children: Snippet;
	} = $props();

	let menu = $state<HTMLElement>();

	export function close() {
		menu?.hidePopover();
	}

	const options = () => [...(menu?.querySelectorAll<HTMLElement>('[data-option]') ?? [])];

	/** Opens ready to type, or on the option chosen now, for the arrow keys to go on from. */
	function ontoggle(event: ToggleEvent) {
		if (event.newState !== 'open') {
			onclose?.();
			return;
		}
		const all = options();
		const chosen = all.find((option) => option.ariaPressed === 'true');
		const search = menu?.querySelector('input');
		(search ?? chosen ?? all[0])?.focus({ preventScroll: true });
		chosen?.scrollIntoView({ block: 'nearest' });
	}

	function onkeydown(event: KeyboardEvent) {
		const all = options();
		// In the search field the other keys move through what is typed
		const typing = event.target instanceof HTMLInputElement;
		if (!all.length || (typing && event.key !== 'ArrowDown')) return;
		const at = all.indexOf(document.activeElement as HTMLElement);
		const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[event.key];
		if (to === undefined) return;
		event.preventDefault();
		all[Math.min(all.length - 1, Math.max(0, to))]?.focus();
	}
</script>

<!-- Only listens to the options inside -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
	{id}
	bind:this={menu}
	popover="auto"
	class={['menu', align, { wide }]}
	style:position-anchor="--{id}"
	role="group"
	aria-label={label}
	{ontoggle}
	{onkeydown}
>
	{@render children()}
</div>

<style>
	.menu {
		flex-direction: column;
		position: fixed;
		position-area: bottom span-right;
		position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline, --across, --across flip-block;
		/* All of it on the screen: no taller than the room there, on the side with more of it */
		position-try-order: most-height;
		inset: unset;
		box-sizing: border-box;
		width: max-content;
		min-width: anchor-size(width);
		max-width: calc(100vw - var(--safe-x) - 1em);
		max-height: calc(100% - 0.6em);
		/* And no option cut in half: they are 2em high, with a border */
		max-height: calc(round(down, 100% - 1.2em - 2px, 2em + 2px) + 0.6em + 2px);
		scroll-padding-block: 0.3em;
		margin: 0.3em 0;
		padding: 0.3em;
		overflow-y: auto;
		background: var(--surface-raised);
		border: 1px solid var(--outline);
		border-radius: 0.7em;
		color: inherit;
		box-shadow:
			0 1px 3px color-mix(in srgb, var(--shadow-color) 12%, transparent),
			0 8px 24px color-mix(in srgb, var(--shadow-color) 24%, transparent);
	}

	/* Too wide for either side of the button, but still off the edges of the screen */
	@position-try --across {
		position-area: bottom span-all;
		margin-inline: 0.5em;
	}

	/* Only what shows it is said here: the rest holds while it closes too */
	.menu:popover-open {
		display: flex;
	}

	.menu.end,
	.menu:dir(rtl) {
		position-area: bottom span-left;
	}

	.menu.end:dir(rtl) {
		position-area: bottom span-right;
	}

	.menu::backdrop {
		background: transparent;
	}

	/* As far to one side as it must, but not up to the edge of the screen. */
	@media (max-width: 30em) {
		.menu.wide,
		.menu.wide:dir(rtl) {
			position-area: bottom span-all;
			position-try-fallbacks: flip-block;
			inset-inline: 0.5em;
		}
	}
</style>
