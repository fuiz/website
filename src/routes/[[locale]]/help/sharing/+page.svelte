<script lang="ts">
	import HelpLink from '$lib/help/HelpLink.svelte';
	import HelpPage from '$lib/help/HelpPage.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import MenuItem from '$lib/ui/MenuItem.svelte';
	import Download from '~icons/ui/download';
	import PaperPlane from '~icons/ui/paper-plane';
	import Share from '~icons/ui/share';
</script>

<HelpPage slug="sharing" description="How to send somebody a quiz as a link or a file.">
	<h2 id="send-a-link">Send a link</h2>
	<p>
		Open the quiz, then its menu, and press <b>{m.share()}</b>. The link is copied, so you can paste it into a message. Whoever opens the link gets their own copy of your quiz.
	</p>
	<div class="shown menu" inert>
		<MenuItem icon={Share} label={m.share()} onclick={() => {}} />
		<MenuItem icon={PaperPlane} label={m.publish()} onclick={() => {}} />
		<MenuItem icon={Download} label={m.download()} onclick={() => {}} />
	</div>
	<p>The link works for 30 days. Copies that people already made are kept.</p>

	<h2 id="changes-after-sharing">Changes after sharing</h2>
	<p>
		Your later changes don’t reach the copies. To pass on your changes, send a new link. Changes that
		other people make in their copies don’t reach your quiz.
	</p>

	<h2 id="send-a-quiz-as-a-file">Send a quiz as a file</h2>
	<p>
		A quiz with many pictures can be too big for a link. Press <b>{m.download()}</b> in the menu and send
		the file. The other person opens it with <b>{m.open_file()}</b> on
		<HelpLink to="/create">Your quizzes</HelpLink>.
	</p>

	<h2 id="share-with-everybody">Share with everybody</h2>
	<p>
		To let anyone find your quiz, <HelpLink to="/help/publishing">publish it to the library</HelpLink>.
	</p>
</HelpPage>

<style>
	.shown.menu {
		width: 14em;
		padding: 0.35em;
	}
</style>
