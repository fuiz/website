<script lang="ts">
	import { env } from '$env/dynamic/public';
	import QrCode from '$lib/game/QRCode.svelte';
	import HelpLink from '$lib/help/HelpLink.svelte';
	import HelpPage from '$lib/help/HelpPage.svelte';
	import Named from '$lib/help/Named.svelte';
	import GameScores from '$lib/landing/GameScores.svelte';
	import { limits } from '$lib/limits';
	import { formatNumber } from '$lib/numbers';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import FullScreen from '~icons/ui/full-screen';
	import People from '~icons/ui/people';
	import Skip from '~icons/ui/skip';
	import SoundOn from '~icons/ui/sound-on';
	import Unlocked from '~icons/ui/unlocked';

	const address = env.PUBLIC_DISPLAY_PLAY_URL + localizeHref('/play');
</script>

<HelpPage slug="host" description="How to host a game: letting players in, going through the questions, and the buttons on the big screen.">
	<h2 id="start-a-game">Start a game</h2>
	<p>
		Open one of <HelpLink to="/create">your quizzes</HelpLink>, or
		<HelpLink to="/help/library">a quiz from the library</HelpLink>, and press <b>{m.host()}</b>.
		Choose the <HelpLink to="/help/settings">settings</HelpLink>, then press <b>{m.start()}</b>.
	</p>

	<h2 id="let-players-in">Let players in</h2>
	<p>
		The questions are on your screen, so put it where everybody sees it: on a projector, on a TV or in a video call. Players answer on their phones. They scan
		the code, or go to {address} and type the game code.
	</p>
	<div class="shown join" inert>
		<QrCode url={env.PUBLIC_PLAY_URL + localizeHref('/play')} smallSize="8em" />
		<div>
			<div>{m.join_at()} <strong>{address}</strong></div>
			<div class="code">25317</div>
		</div>
	</div>
	<p>
		Players need no account and no app. A game holds up to
		{formatNumber(limits.fuiz.maxPlayerCount)} players. When everybody is in, press
		<b>{m.start()}</b> again.
	</p>
	<p>
		To remove a player before the game starts, press their name. New players can also join during the game, unless you press <b>{m.lock_game()}</b>.
	</p>

	<h2 id="go-through-the-questions">Go through the questions</h2>
	<p>
		A question ends when the time is up, or when everybody has answered. Press <b>{m.next()}</b> to
		show the scores, and again for the next question.
	</p>
	<div class="scores"><GameScores /></div>
	<p>
		After the last question, you can <HelpLink to="/help/reports">save a report</HelpLink> of the game.
	</p>

	<h2 id="buttons-on-the-big-screen">Buttons on the big screen</h2>
	<dl>
		<Named id="skip" icon={Skip} name={m.skip()}>Ends the question before the time is up.</Named>
		<Named id="responses" icon={People} name={m.responses()}>
			Shows how many players have answered. Press the number to read the answers. Everybody who sees
			the screen can read them too.
		</Named>
		<Named id="lock-join" icon={Unlocked} name={m.lock_game()}>
			Stops new players from joining. Players who are in the game stay in.
		</Named>
		<Named id="music" icon={SoundOn} name={m.turn_on_music()}>
			Plays music in the lobby and during questions.
		</Named>
		<Named id="fullscreen" icon={FullScreen} name={m.enter_fullscreen()}>
			Hides the browser around the game. iPhones don’t have this button.
		</Named>
	</dl>
	<p>
		The right arrow key and a presentation remote work like <b>{m.next()}</b>.
	</p>

	<h2 id="if-the-connection-is-lost">If the connection is lost</h2>
	<p>
		A player who loses the connection can refresh the page. The player’s name and points are kept. See <HelpLink to="/help/join">Join a game</HelpLink>.
	</p>
	<p>
		If you close the game by mistake, press <b>{m.host()}</b> on the same quiz in the same browser. The
		settings page then shows the button <b>{m.back_to_game()}</b>.
	</p>
</HelpPage>

<style>
	.shown.join {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 1em 2em;
	}

	.code {
		font-family: var(--alternative-font);
		font-size: 3.2em;
		font-weight: 800;
		line-height: 1.2;
	}

	.scores {
		margin: 1.1em 0 1.3em;
		font-size: 0.75em;
	}

	/* Narrower than on the main page, so without the third phone */
	@media (width > 43.75rem) {
		.scores :global(.game) {
			grid-template-columns: minmax(0, 2.2fr) repeat(2, minmax(0, 1fr));
		}

		.scores :global(.game > :last-child) {
			display: none;
		}
	}
</style>
