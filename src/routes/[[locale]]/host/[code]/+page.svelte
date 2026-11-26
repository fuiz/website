<script lang="ts">
	import { page } from '$app/state';
	import PageHead from '$lib/layout/PageHead.svelte';
	import Host from '../Host.svelte';

	let code = $derived(page.params.code ?? '');
</script>

<PageHead />

<Host {code} />
