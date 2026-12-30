<script lang="ts">
	import HelpLink from '$lib/help/HelpLink.svelte';
	import HelpPage from '$lib/help/HelpPage.svelte';
	import * as m from '$lib/paraglide/messages.js';
</script>

<HelpPage slug="library" description="How to find a quiz in the Fuiz library, and host, practice or change it.">
	<h2 id="find-a-quiz">Find a quiz</h2>
	<p>
		In <HelpLink to="/library">the library</HelpLink>, type a word, or choose a language, a subject or
		a grade. Open a quiz to see its questions. Press <b>{m.show_answers()}</b> to check the answers
		before a game.
	</p>

	<h2 id="play-a-quiz-from-the-library">Play a quiz from the library</h2>
	<p>
		Press <b>{m.host()}</b> to <HelpLink to="/help/host">host a game</HelpLink>. Fuiz copies the quiz to
		<HelpLink to="/create">Your quizzes</HelpLink>, then shows the settings of the game.
	</p>
	<p>
		Press <b>{m.practice()}</b> to <HelpLink to="/help/practice">practice alone</HelpLink>.
	</p>

	<h2 id="change-a-quiz-from-the-library">Change a quiz from the library</h2>
	<p>
		Press <b>{m.import_fuiz()}</b>. Your own copy opens in the editor. The quiz in the library stays the
		same.
	</p>
</HelpPage>
