<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ErrorPage from '$lib/feedback/ErrorPage.svelte';
	import Loading from '$lib/feedback/Loading.svelte';
	import PageHead from '$lib/layout/PageHead.svelte';
	import { copyOnce } from '$lib/library/libraryCopies';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';

	let { data } = $props();

	let failed = $state(false);

	/** Someone who goes elsewhere while a big quiz is saved isn't pulled into the editor */
	let left = false;
	onDestroy(() => {
		left = true;
	});

	async function keep() {
		const id = await copyOnce(`share_${data.id}`, async () => data.fuiz);
		if (left) return;

		// In place of this page, or going back would land here and add the quiz again.
		await goto(resolve(localizeHref(`/quiz/${id}/edit`)), { replaceState: true });
	}

	onMount(() => {
		keep().catch((error) => {
			console.error('Failed to save the quiz', error);
			failed = true;
		});
	});
</script>

<PageHead
	title={`${data.fuiz.title.trim() || m.untitled()} | Fuiz`}
	description={m.shared_quiz_desc()}
/>
<svelte:head>
	<!-- Meant for whoever was given the link -->
	<meta name="robots" content="noindex" />
</svelte:head>

{#if failed}
	<ErrorPage title={m.quiz_not_saved()} retry />
{:else}
	<Loading />
{/if}
