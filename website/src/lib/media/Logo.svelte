<script lang="ts">
	import logo from '$design/logo/logo.svg';
	import * as m from '$lib/paraglide/messages.js';

	let { height = 60 }: { height?: number } = $props();
</script>

<div class="outer">
	<div class="inner" style:--h="{height}px">
		<img src={logo} alt={m.logo_alt()} />
	</div>
</div>

<style>
	.outer {
		height: 100%;
		display: flex;
		/* The picture's own shape, so it is centred where its box is */
		aspect-ratio: 268 / 108;
	}

	.inner {
		display: flex;
		width: auto;
		height: var(--h);
	}

	img {
		height: 100%;
	}
</style>
