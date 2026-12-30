<script lang="ts">
	import { env } from '$env/dynamic/public';
	import HelpLink from '$lib/help/HelpLink.svelte';
	import HelpPage from '$lib/help/HelpPage.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';

	const address = env.PUBLIC_DISPLAY_PLAY_URL + localizeHref('/play');
</script>

<HelpPage slug="join" description="How to join a game as a player, and what to do if you can’t get in or lose the connection.">
	<h2 id="get-into-a-game">Get into a game</h2>
	<p>
		Scan the code on the big screen with the camera of your phone. You can also go to {address} and type
		the game code. Then type a name and press <b>{m.lets_start()}</b>.
	</p>
	<p>You need no account and no app. A tablet or a computer works too.</p>

	<h2 id="if-the-game-code-doesn-t-work">If the game code doesn’t work</h2>
	<p>
		Fuiz says <b>{m.code_not_exist()}</b> if a digit is wrong or the game is over. Compare the code
		with the big screen. Each game has a new code.
	</p>
	<p>
		If the game is locked, new players can’t join. Ask the host to press <b>{m.unlock_game()}</b>.
	</p>

	<h2 id="if-your-name-isn-t-accepted">If your name isn’t accepted</h2>
	<p>
		Each player needs a different name. If your name is taken, add a letter or a number. Rude names and
		very long names are not accepted either.
	</p>

	<h2 id="if-you-lose-the-connection">If you lose the connection</h2>
	<p>
		Refresh the page, or join again with the same game code. Use the same browser on the same device,
		and your name and points are kept. On another device, you are a new player.
	</p>

	<h2 id="change-the-language">Change the language</h2>
	<p>
		During a game, press <b>{m.options()}</b> to change the language of the buttons on your phone. The
		quiz stays in its own language.
	</p>
</HelpPage>
