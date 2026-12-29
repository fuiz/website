<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import ErrorPage from '$lib/feedback/ErrorPage.svelte';
	import Loading from '$lib/feedback/Loading.svelte';
	import PageHead from '$lib/layout/PageHead.svelte';
	import { copyOnce } from '$lib/libraryCopies';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';

	let { data } = $props();

	let failed = $state(false);

	async function keep() {
		const id = await copyOnce(`share_${page.params.id}`, async () => data.fuiz);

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

<PageHead title={data.fuiz.title || undefined} />

{#if failed}
	<ErrorPage title={m.quiz_not_saved()} />
{:else}
	<Loading />
{/if}
