<script lang="ts">
	import { page } from '$app/state';
	import PageHead from '$lib/layout/PageHead.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import Host from '../Host.svelte';

	let code = $derived(page.params.code ?? '');
</script>

<PageHead title={`${m.game_code_display({ code })} | Fuiz`} />

<Host {code} />
