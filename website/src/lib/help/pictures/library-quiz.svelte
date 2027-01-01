<script lang="ts">
	import planet from '$lib/assets/example_planet.svg';
	import { subjectLabel } from '$lib/library/subjectStyle';
	import * as m from '$lib/paraglide/messages.js';
	import LibraryTile from '$lib/ui/LibraryTile.svelte';
</script>

<div class="shown tile" inert>
	<LibraryTile
		title={m.example_solar_system()}
		image={{ src: planet, alt: '' }}
		slidesCount={12}
		community
		details={subjectLabel('Science')}
	/>
</div>

<style>
	.shown.tile {
		width: 15em;
		padding: 0.5em;
	}
</style>
