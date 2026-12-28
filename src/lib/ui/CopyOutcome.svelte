<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';

	let {
		source,
		below = false
	}: {
		/** What was pressed to copy, which this shows next to */
		source: HTMLElement | undefined;
		below?: boolean;
	} = $props();

	let popover = $state<HTMLDivElement>();
	let copied = $state(true);
	let timer: ReturnType<typeof setTimeout> | undefined;

	/** Says for a moment whether the copy went through. */
	export function show(success: boolean) {
		copied = success;
		try {
			popover?.showPopover({ source });
		} catch {
			/* already shown */
		}
		clearTimeout(timer);
		// a failure is news, and longer to read
		timer = setTimeout(
			() => {
				try {
					popover?.hidePopover();
				} catch {
					/* already hidden */
				}
			},
			copied ? 1500 : 4000
		);
	}
</script>

<div
	bind:this={popover}
	popover="manual"
	role="status"
	class="fuiz-popover outcome"
	class:below
	class:failed={!copied}
>
	{copied ? m.copied() : m.copy_link_failed()}
</div>

<style>
	.outcome {
		max-width: min(18em, 90vw);
		position-try-fallbacks: flip-block, flip-inline;
	}

	.below {
		position-area: bottom;
	}

	.failed {
		background: var(--danger-container);
		color: var(--on-danger-container);
	}
</style>
