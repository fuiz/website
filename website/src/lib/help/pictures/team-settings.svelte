<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import Stepper from '$lib/ui/Stepper.svelte';
	import Switch from '$lib/ui/Switch.svelte';
	import AddPerson from '~icons/ui/add-person';
	import Die from '~icons/ui/die';
	import People from '~icons/ui/people';
</script>

<div class="shown options" inert>
	<Switch id="shown-teams" checked={true}>
		<People height="1.2em" width="1.2em" />{m.teams()}
	</Switch>
	<Stepper value={2} min={2} max={5}>
		<AddPerson height="1.2em" width="1.2em" />{m.optimal_team_size()}
	</Stepper>
	<Switch id="shown-random" checked={false}>
		<Die height="1.2em" width="1.2em" />{m.assign_random()}
	</Switch>
</div>

<style>
	.shown.options {
		display: grid;
		gap: 0.6em;
		max-width: 21em;
		padding: 0.9em 1em;
	}
</style>
