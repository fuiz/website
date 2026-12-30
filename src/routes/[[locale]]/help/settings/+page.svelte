<script lang="ts">
	import HelpLink from '$lib/help/HelpLink.svelte';
	import HelpPage from '$lib/help/HelpPage.svelte';
	import Named from '$lib/help/Named.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import Masks from '~icons/ui/masks';
	import NotAllowedText from '~icons/ui/not-allowed-text';
	import Phone from '~icons/ui/phone';
	import Podium from '~icons/ui/podium';
	import Shapes from '~icons/ui/shapes';
	import Shuffle from '~icons/ui/shuffle';
	import Stopwatch from '~icons/ui/stopwatch';
	import Endless from '~icons/ui/stopwatch-endless';
	import AutoPlay from '~icons/ui/stopwatch-play';
	import Tiles from '~icons/ui/trading-tiles';
</script>

<HelpPage slug="settings" description="What each setting of a game does: names, teams, time, points and order.">
	<h2 id="where-the-settings-are">Where the settings are</h2>
	<p>
		Press <b>{m.host()}</b> on a quiz. The settings are shown before the game starts. Your browser
		remembers them for the next game.
	</p>

	<h2 id="names-of-players">Names of players</h2>
	<dl>
		<Named id="randomized-names" icon={Masks} name={m.randomized_names()}>
			Fuiz gives each player a name, such as Swift Fox. Players type nothing.
		</Named>
		<Named id="censor-names" icon={NotAllowedText} name={m.censor_names()}>
			Players can’t join with a rude name. This setting is on unless you turn it off.
		</Named>
	</dl>

	<h2 id="teams">Teams</h2>
	<p>
		With <b>{m.teams()}</b> on, players answer together. {m.help_teams({}, { locale: 'en' })} See
		<HelpLink to="/help/teams">Play in teams</HelpLink>.
	</p>

	<h2 id="what-players-see">What players see</h2>
	<dl>
		<Named id="questions-on-players-devices" icon={Phone} name={m.questions_on_players_devices()}>
			{m.help_questions_on_devices({}, { locale: 'en' })} It also helps players who can’t see the big screen.
		</Named>
		<Named id="leaderboard" icon={Podium} name={m.leaderboard()}>
			Shows the points and places of players. Turn it off to play without a winner.
		</Named>
		<Named id="symbols" icon={Shapes} name={m.symbols()}>
			Chooses the pictures on the answers: plants, shapes, chess or cards.
		</Named>
	</dl>

	<h2 id="time-and-points">Time and points</h2>
	<dl>
		<Named id="speed-counts" icon={Stopwatch} name={m.speed_counts()}>
			A fast right answer earns more points. Turn it off to give every right answer the same points.
			See <HelpLink to="/help/points">How points work</HelpLink>.
		</Named>
		<Named id="unlimited-time" icon={Endless} name={m.unlimited_time()}>
			There is no clock. A question ends when everybody has answered, or when you press
			<b>{m.skip()}</b>.
		</Named>
		<Named id="auto-advance" icon={AutoPlay} name={m.auto_advance()}>
			{m.help_auto_advance({}, { locale: 'en' })}
		</Named>
	</dl>

	<h2 id="random-order">Random order</h2>
	<dl>
		<Named id="shuffle-slides" icon={Shuffle} name={m.shuffle_slides()}>
			Asks the questions in a different order in each game.
		</Named>
		<Named id="shuffle-answers" icon={Tiles} name={m.shuffle_answers()}>
			Mixes the answers of each question. All players see the same order.
		</Named>
	</dl>
</HelpPage>
