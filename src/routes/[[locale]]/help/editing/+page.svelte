<script lang="ts">
	import HelpLink from '$lib/help/HelpLink.svelte';
	import HelpPage from '$lib/help/HelpPage.svelte';
	import Named from '$lib/help/Named.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import Bold from '~icons/ui/bold';
	import Code from '~icons/ui/code';
	import Root from '~icons/ui/root';
</script>

<HelpPage slug="editing" description="How to edit a quiz: moving, copying and deleting questions, undoing a change, and writing math.">
	<h2 id="move-a-question">Move a question</h2>
	<p>
		Open the quiz and press <b>{m.edit()}</b>. Drag the question to another place in the list. On a keyboard, select the question in the list, then
		press Alt and an arrow key.
	</p>

	<h2 id="copy-or-delete-a-question">Copy or delete a question</h2>
	<p>
		Select the question in the list, then press <b>{m.duplicate()}</b> or <b>{m.delete_confirm()}</b>.
	</p>

	<h2 id="undo-a-change">Undo a change</h2>
	<p>
		Your changes are saved as you type. To take back a change, press <b>{m.undo()}</b> at the top of the editor. This also brings back a deleted question. Press
		<b>{m.redo()}</b> to make the change again.
	</p>

	<h2 id="write-bold-text-code-or-math">Write bold text, code or math</h2>
	<p>Select the words in the question or an answer, then press a button:</p>
	<dl>
		<Named id="bold" icon={Bold} name={m.bold()}>Makes the text bold.</Named>
		<Named id="code" icon={Code} name={m.code()}>Shows the text as code.</Named>
		<Named id="math" icon={Root} name={m.maths()}>Opens a panel with fractions, roots and other signs.</Named>
	</dl>

	<h2 id="delete-a-quiz">Delete a quiz</h2>
	<p>
		On <HelpLink to="/create">Your quizzes</HelpLink>, open the menu of the quiz and press
		<b>{m.delete_confirm()}</b>. A deleted quiz can’t be brought back.
	</p>
	<p>
		To delete several quizzes at once, press <b>{m.select()}</b> in the menu first.
	</p>
</HelpPage>
