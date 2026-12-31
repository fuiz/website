<script lang="ts">
	import { resolve } from '$app/paths';
	import Logo from '$lib/media/Logo.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';

	/** Without the name on a phone, where something else stands beside it */
	let { short = false }: { short?: boolean } = $props();
</script>

<div class="row">
	<a class={['link', { short }]} href={resolve(localizeHref('/'))} aria-label={m.go_home()}>
		<Logo height={40} />
	</a>
</div>

<style>
	.row {
		display: flex;
		justify-content: center;
	}

	.link {
		height: 40px;
		overflow: hidden;
		color: inherit;
	}

	@media (width <= 43.75rem) {
		.short {
			/* Up to the end of the cards */
			width: 35px;
			/* The cards come first in every language */
			direction: ltr;
		}
	}
</style>
