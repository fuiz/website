<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import MenuItem from '$lib/ui/MenuItem.svelte';
	import Download from '~icons/ui/download';
	import PaperPlane from '~icons/ui/paper-plane';
	import Share from '~icons/ui/share';
</script>

<div class="shown menu" inert>
	<MenuItem icon={Share} label={m.share()} onclick={() => {}} />
	<MenuItem icon={PaperPlane} label={m.publish()} onclick={() => {}} />
	<MenuItem icon={Download} label={m.download()} onclick={() => {}} />
</div>

<style>
	.shown.menu {
		width: 14em;
		padding: 0.35em;
	}
</style>
