<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import ErrorPage from '$lib/feedback/ErrorPage.svelte';
	import Loading from '$lib/feedback/Loading.svelte';
	import PageHead from '$lib/layout/PageHead.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import { remembered } from '$lib/remembered';
	import Host from '../Host.svelte';

	let code = $derived(page.params.code ?? '');

	// Only the browser that started a game holds the key to it. Any other would wait
	// forever for a game the server won't let it run.
	let mounted = $state(false);
	let hosting = $derived(mounted && remembered.get(code + '_host') !== undefined);

	onMount(() => {
		mounted = true;
	});
</script>

<PageHead title={`${m.game_code_display({ code })} | Fuiz`} />

{#if hosting}
	<!-- "Play again" goes from one game to the next, which has nothing of the last one -->
	{#key code}
		<Host {code} />
	{/key}
{:else if mounted}
	<ErrorPage
		title={m.hosted_elsewhere()}
		detail={m.hosted_elsewhere_detail()}
		action={{
			label: m.join(),
			href: resolve(localizeHref('/play?code=' + encodeURIComponent(code)))
		}}
	/>
{:else}
	<Loading />
{/if}
