<script lang="ts">
	import HelpLink from '$lib/help/HelpLink.svelte';
	import HelpPage from '$lib/help/HelpPage.svelte';
	import * as m from '$lib/paraglide/messages.js';
</script>

<HelpPage slug="saving" description="Where Fuiz keeps your quizzes, and how to have them on another device.">
	<h2 id="which-browser-has-your-quizzes">Which browser has your quizzes</h2>
	<p>
		Your quizzes are saved in the browser you made them in, not on our servers. Another browser or another device
		doesn’t have them.
	</p>
	<p>
		If you clear the data of the browser, your quizzes are deleted. A private window deletes them when
		you close it. To be safe, back up to Google Drive or download your quizzes.
	</p>

	<h2 id="back-up-to-google-drive">Back up to Google Drive</h2>
	<p>
		On <HelpLink to="/create">Your quizzes</HelpLink>, press
		<b>{m.backup_to({ provider: 'Google Drive' })}</b>. Fuiz then copies your quizzes and reports to
		Google Drive each time they change.
	</p>
	<p>
		To get your quizzes on another device, press the same button there. If you change a quiz on two
		devices at once, both versions are kept.
	</p>
	<p>
		Fuiz can’t see your other files. The backup is hidden, so it doesn’t appear among your files in
		Google Drive.
	</p>

	<h2 id="download-a-quiz">Download a quiz</h2>
	<p>
		Open the quiz, then its menu, and press <b>{m.download()}</b>. The file has the questions and the
		pictures. To open the file on any device, press <b>{m.open_file()}</b> on
		<HelpLink to="/create">Your quizzes</HelpLink>.
	</p>

	<h2 id="when-a-quiz-leaves-your-browser">When a quiz leaves your browser</h2>
	<p>
		A quiz is sent to our servers when you host a game or share a link. The copy for a game is deleted
		after the game. The copy for a link is deleted when the link stops working.
	</p>
</HelpPage>
