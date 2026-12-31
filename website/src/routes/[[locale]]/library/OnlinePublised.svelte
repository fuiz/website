<script lang="ts">
	import { resolve } from '$app/paths';
	import type { LibraryQuiz } from '$lib/client';
	import { namedGrades } from '$lib/gradeLabels';
	import { localizeHref } from '$lib/paraglide/runtime.js';
	import { subjectLabel } from '$lib/subjectStyle';
	import Card from '$lib/ui/Card.svelte';
	import LibraryTile from '$lib/ui/LibraryTile.svelte';

	let {
		data,
		showLanguage = false,
		showCommunity = true,
		subject = data.subjects[0]
	}: {
		data: LibraryQuiz;
		showLanguage?: boolean;
		/** Off where everything listed is community made anyway */
		showCommunity?: boolean;
		/** The subject shown, when the fuiz has several: the first unless it is listed under another.
		 *  Null under a heading that already names it, where the grade says more. */
		subject?: string | null;
	} = $props();
</script>

<Card
	href={resolve(localizeHref(`/library/public/${data.id}`))}
	padding="0"
	data-fuiz={data.id}
>
	<LibraryTile
		title={data.title}
		image={data.thumbnail ? { src: data.thumbnail, alt: data.thumbnail_alt ?? '' } : undefined}
		slidesCount={data.slides_count}
		community={showCommunity && !data.generated}
		details={subject === null ? namedGrades(data.grades).join(' · ') : subject && subjectLabel(subject)}
		language={showLanguage ? data.language : undefined}
		contentLanguage={data.language}
	/>
</Card>
