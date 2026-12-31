<script lang="ts">
	import { env } from '$env/dynamic/public';
	import QrCode from '$lib/game/QRCode.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';

	const address = env.PUBLIC_DISPLAY_PLAY_URL + localizeHref('/play');
</script>

<div class="shown join" inert>
	<QrCode url={env.PUBLIC_PLAY_URL + localizeHref('/play')} smallSize="8em" />
	<div>
		<div>{m.join_at()} <strong>{address}</strong></div>
		<div class="code">25317</div>
	</div>
</div>

<style>
	.shown.join {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 1em 2em;
	}

	.code {
		font-family: var(--alternative-font);
		font-size: 3.2em;
		font-weight: 800;
		line-height: 1.2;
	}
</style>
