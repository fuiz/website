<script lang="ts">
	import HelpPage from '$lib/help/HelpPage.svelte';
	import TeamPhones from '$lib/landing/TeamPhones.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import Stepper from '$lib/ui/Stepper.svelte';
	import Switch from '$lib/ui/Switch.svelte';
	import AddPerson from '~icons/ui/add-person';
	import Die from '~icons/ui/die';
	import People from '~icons/ui/people';
</script>

<HelpPage slug="teams" description="How teams work in Fuiz: what each phone shows, how teams are made, and how a team scores.">
	<h2 id="turn-on-teams">Turn on teams</h2>
	<p>
		Press <b>{m.host()}</b> on a quiz. In the settings, turn on <b>{m.teams()}</b> and choose how many
		players go in each team, from 2 to 5.
	</p>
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

	<h2 id="what-each-phone-shows">What each phone shows</h2>
	<p>
		In a multiple choice question, the answers are split between the teammates. The other answers show
		only a color and a symbol. They can still be pressed. The big screen doesn’t show the words either,
		so teammates have to tell each other.
	</p>
	<div class="shown"><TeamPhones /></div>
	<p>All other kinds of questions look the same on every phone.</p>

	<h2 id="how-teams-are-made">How teams are made</h2>
	<p>
		With <b>{m.assign_random()}</b> on, Fuiz makes the teams. With it off, players type the names of the
		teammates they want. Two players are put together only if each typed the other’s name.
	</p>
	<p>
		The teams are made when you press <b>{m.make_teams()}</b>. Nobody plays alone if there is a team to
		join, so one team can have one more player than the team size.
	</p>

	<h2 id="how-a-team-scores">How a team scores</h2>
	<p>
		A team shares one score. The first answer from a team counts for the whole team, right or wrong. After that, the teammates’
		answers are not counted.
	</p>

	<h2 id="if-a-player-comes-late-or-leaves">If a player comes late or leaves</h2>
	<p>
		A player who joins late is put in a team. When a player leaves, the next question is split between
		the teammates who are still playing.
	</p>
</HelpPage>

<style>
	.shown.options {
		display: grid;
		gap: 0.6em;
		max-width: 21em;
		padding: 0.9em 1em;
	}
</style>
