<script lang="ts">
	import InstallSteps from '$lib/help/InstallSteps.svelte';
	import * as m from '$lib/paraglide/messages.js';
</script>

<InstallSteps
	steps={[
		[{ sign: 'lines' }, { sign: 'share', name: m.safari_share() }],
		[{ sign: 'add', name: m.safari_home_screen() }],
		[
			{ name: m.safari_web_app(), on: true },
			{ name: m.safari_add(), button: true }
		]
	]}
/>
