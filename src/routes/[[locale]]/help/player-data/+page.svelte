<script lang="ts">
	import HelpLink from '$lib/help/HelpLink.svelte';
	import HelpPage from '$lib/help/HelpPage.svelte';
	import * as m from '$lib/paraglide/messages.js';
</script>

<HelpPage slug="player-data" description="What Fuiz knows about the players of a game, and when it is deleted.">
	<h2 id="what-players-type">What players type</h2>
	<p>
		Players type a name and their answers. They need no account and no email address, and the name can
		be made up. With <b>{m.randomized_names()}</b> on, Fuiz gives each player a name.
	</p>

	<h2 id="when-player-data-is-deleted">When player data is deleted</h2>
	<p>
		Fuiz deletes the names, answers and scores within an hour after the game ends.
	</p>

	<h2 id="what-you-keep">What you keep</h2>
	<p>
		If you save a <HelpLink to="/help/reports">report</HelpLink>, it has the names, answers and scores of
		the players. The report is saved in your browser until you delete it. If you
		<HelpLink to="/help/saving">back up to Google Drive</HelpLink>, the report is there too.
	</p>

	<h2 id="ads-and-tracking">Ads and tracking</h2>
	<p>
		Fuiz has no ads and no tracking. The <HelpLink to="/privacy">Privacy Policy</HelpLink> lists
		everything that is collected, and the companies that Fuiz runs on.
	</p>
</HelpPage>
