<script lang="ts">
	import HelpLink from '$lib/help/HelpLink.svelte';
	import HelpPage from '$lib/help/HelpPage.svelte';
	import Anchor from '$lib/navigation/Anchor.svelte';
</script>

<HelpPage slug="problems" description="What to do if Fuiz doesn’t work: whether it is down, which devices it needs, and what a school network has to allow.">
	<h2 id="check-if-fuiz-is-down">Check if Fuiz is down</h2>
	<p>
		<Anchor href="https://status.fuiz.org">status.fuiz.org</Anchor> shows whether the website, the games
		and the pictures are working.
	</p>

	<h2 id="which-devices-work">Which devices work</h2>
	<p>
		Fuiz runs in the browser of phones, tablets and computers. Use an up-to-date Chrome, Edge, Firefox
		or Safari. Each player needs a device, also in a team.
	</p>

	<h2 id="if-a-school-or-company-blocks-fuiz">If a school or company blocks Fuiz</h2>
	<p>
		Try Fuiz on mobile data. If it works there, the network blocks it. Send these addresses to the
		people who run the network, and ask them to allow all of them:
	</p>
	<ul>
		<li><code>fuiz.org</code> is the website.</li>
		<li><code>api.fuiz.org</code> runs the games. It uses secure WebSockets on port 443.</li>
		<li><code>corkboard.fuiz.org</code> has the pictures during a game.</li>
		<li>
			<code>api.openverse.org</code> and <code>upload.wikimedia.org</code> are only for finding pictures.
		</li>
	</ul>

	<h2 id="if-a-player-can-t-join">If a player can’t join</h2>
	<p>
		<HelpLink to="/help/join">Join a game</HelpLink> explains what to do about the code, the name and a
		lost connection.
	</p>

	<h2 id="run-fuiz-on-your-own-server">Run Fuiz on your own server</h2>
	<p>
		Anyone can run a copy of Fuiz. <Anchor href="https://gitlab.com/fuiz/self-hosted">The guide on
		GitLab</Anchor> explains how to do it with Docker.
	</p>

	<h2 id="write-to-us">Write to us</h2>
	<p>
		If something is still wrong, write to <Anchor href="mailto:info@fuiz.org">info@fuiz.org</Anchor>. Say
		what happens, and which device and browser you use.
	</p>
</HelpPage>
