<script lang="ts">
	import { onMount } from 'svelte';
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import { env } from '$env/dynamic/public';
	import { readGameCode } from '$lib/game/connection';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import { loadScreens } from '$lib/play/screens';
	import Join from './Join.svelte';
	import { readSummary } from './keptSummary';
	import Play from './Play.svelte';

	// A link that lost its code asks for one, like the page without.
	let code = $derived(readGameCode(page.url.searchParams.get('code') ?? ''));

	// Going back out of a game by accident, the code is still there to go in again. One that
	// was played to its end would only have to be deleted for the next.
	let lastCode = $state('');
	$effect(() => {
		if (code !== '') lastCode = code;
	});

	/** Whether a code was typed here, whose form stays until the game takes over. */
	let typed = $state(false);
	$effect(() => {
		if (code === '') typed = true;
	});

	// While the code is being typed there is time to fetch the rest.
	onMount(() => {
		if (code !== '') return;
		return loadScreens(
			() => {},
			() => false
		);
	});

	// Known only once playing: a link with a code in it is still an invitation to join.
	let title = $derived(
		browser && code !== '' ? `${m.game_code_display({ code })} | Fuiz` : m.play_title()
	);
	const description = m.play_desc();
</script>

<svelte:head>
	<title>{title}</title>
	<meta property="og:title" content={title} />
	<meta name="description" content={description} />
	<meta property="og:description" content={description} />
	<link rel="canonical" href={localizeHref(`${env.PUBLIC_PLAY_URL}/play`)} />
</svelte:head>

{#if code !== ''}
	<div class="play-shell">
		<Play {code} {typed} />
	</div>
{:else}
	<Join left={readSummary(lastCode) ? '' : lastCode} />
{/if}

<style>
	/* Dragging an answer down the screen shouldn't pull the page into reloading. */
	:global(html:has(.play-shell)) {
		overscroll-behavior: none;
	}

	.play-shell {
		display: contents;
		font-size: 0.75em;
	}
</style>
