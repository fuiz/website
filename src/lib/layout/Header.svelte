<script lang="ts">
	import { resolve } from '$app/paths';
	import Logo from '$lib/media/Logo.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
</script>

<div class="row">
	<a class="link" href={resolve(localizeHref('/'))} aria-label={m.go_home()}>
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
</style>
