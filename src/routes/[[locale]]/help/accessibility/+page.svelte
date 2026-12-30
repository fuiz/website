<script lang="ts">
	import HelpLink from '$lib/help/HelpLink.svelte';
	import HelpPage from '$lib/help/HelpPage.svelte';
	import Anchor from '$lib/navigation/Anchor.svelte';
	import * as m from '$lib/paraglide/messages.js';
</script>

<HelpPage slug="accessibility" description="How to host a game that everybody can play: color blindness, screen readers, keyboards and more time.">
	<h2 id="color">Color</h2>
	<p>
		Every answer has a symbol as well as a color, on the big screen and on phones. Nobody has to tell
		the colors apart.
	</p>

	<h2 id="screen-readers">Screen readers</h2>
	<p>
		Turn on <b>{m.questions_on_players_devices()}</b> in the
		<HelpLink to="/help/settings">settings of the game</HelpLink>. A screen reader can then read the
		question and the answers on the player’s own device.
	</p>
	<p>
		Players who can’t see a picture get its description. See
		<HelpLink to="/help/pictures">Add pictures</HelpLink>.
	</p>

	<h2 id="keyboards">Keyboards</h2>
	<p>
		Players can answer with a keyboard. In <b>{m.pin_answer()}</b>, the arrow keys move the pin. In
		<b>{m.puzzle()}</b>, each answer has buttons to move it.
	</p>

	<h2 id="more-time-to-answer">More time to answer</h2>
	<p>
		Turn on <b>{m.unlimited_time()}</b> to play without a clock. To keep the clock but not reward speed,
		turn off <b>{m.speed_counts()}</b>.
	</p>

	<h2 id="less-movement">Less movement</h2>
	<p>
		If a device is set to reduce motion, Fuiz shows fewer animations on that device.
	</p>

	<h2 id="tell-us-what-is-missing">Tell us what is missing</h2>
	<p>
		If something keeps a player from taking part, write to
		<Anchor href="mailto:info@fuiz.org">info@fuiz.org</Anchor>.
	</p>
</HelpPage>
