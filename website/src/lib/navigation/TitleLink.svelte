<script lang="ts">
	/**
	 * On a phone the name of a page looks like one button with the logo or the arrow before it, so it
	 * does the same as they do. It goes inside the heading, and covers it.
	 */
	let {
		href,
		onclick = undefined
	}: {
		/** Already resolved */
		href: string;
		onclick?: (event: MouseEvent) => void;
	} = $props();
</script>

<!-- Only for fingers: the logo or the arrow is the link for a keyboard and a screen reader -->
<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by the caller -->
<a {href} {onclick} tabindex="-1" aria-hidden="true"></a>

<style>
	a {
		display: none;
	}

	@media (width <= 43.75rem) {
		a {
			display: block;
			position: absolute;
			inset: 0;
			/* No gap after what stands before it */
			inset-inline-start: -0.6em;
		}
	}
</style>
