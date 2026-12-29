<script lang="ts">
	import type { Snippet } from 'svelte';
	import { news, spokenParts } from './spoken';

	/**
	 * Tells screen readers what each new screen of a game says. Screens change by themselves,
	 * when the host or the clock moves on, which is silent otherwise.
	 */
	let {
		prompt = '',
		children
	}: {
		/** Said ahead of the screen's own words while there is something to do. */
		prompt?: string;
		children: Snippet;
	} = $props();

	let announcement = $state('');
	let look = () => {};

	/** Long enough for a screen to be put together, too short to notice. */
	const SETTLE_MS = 250;

	function listen(root: HTMLElement) {
		let before: string[] = [];
		let timer: ReturnType<typeof setTimeout> | undefined;

		look = () => {
			timer ??= setTimeout(() => {
				timer = undefined;
				const now = [prompt, ...spokenParts(root)].filter((part) => part !== '');
				if (now.join('\n') === before.join('\n')) return;
				const said = news(before, now);
				before = now;
				// Emptied first, or the same words twice in a row would only be said once.
				announcement = '';
				if (said === '') return;
				requestAnimationFrame(() => {
					announcement = said;
				});
			}, SETTLE_MS);
		};

		const observer = new MutationObserver(() => look());
		observer.observe(root, { childList: true, subtree: true, characterData: true });
		look();

		return () => {
			observer.disconnect();
			clearTimeout(timer);
		};
	}

	$effect(() => {
		void prompt;
		look();
	});
</script>

<div class="screens" {@attach listen}>
	{@render children()}
</div>
<div class="announcement" role="status">{announcement}</div>

<style>
	/* adds no box of its own */
	.screens {
		display: contents;
	}

	.announcement {
		position: absolute;
		/* Under the screen it would make the page a pixel too tall, and bring up a scroll bar. */
		top: 0;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
