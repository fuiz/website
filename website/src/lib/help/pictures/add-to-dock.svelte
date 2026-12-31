<script lang="ts">
	import InstallSteps from '$lib/help/InstallSteps.svelte';
	import * as m from '$lib/paraglide/messages.js';
</script>

<InstallSteps
	steps={[
		[{ name: m.safari_file() }, { name: m.safari_dock() }],
		[{ name: m.safari_add(), button: true }]
	]}
/>
