<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import { downloadSpreadsheetTemplate } from '$lib/spreadsheet/downloadTemplate';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import Download from '~icons/ui/download';
</script>

<div class="get">
	<QuietButton onclick={() => downloadSpreadsheetTemplate('Fuiz')}>
		<Download height="1.2em" width="1.2em" aria-hidden="true" />
		{m.spreadsheet_template()}
	</QuietButton>
</div>

<style>
	.get {
		width: fit-content;
	}
</style>
