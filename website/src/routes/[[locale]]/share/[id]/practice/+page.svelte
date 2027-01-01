<script lang="ts">
	import { resolve } from '$app/paths';
	import PageHead from '$lib/layout/PageHead.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import Practice from '$lib/play/Practice.svelte';

	let { data } = $props();

	let title = $derived(data.fuiz.title.trim() || m.untitled());
</script>

<PageHead title={`${title} | Fuiz`} />
<svelte:head>
	<meta name="robots" content="noindex" />
</svelte:head>

<Practice
	config={data.fuiz}
	{title}
	leaveHref={resolve(localizeHref(`/share/${data.id}`))}
/>
