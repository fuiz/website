import look from '$design/look.json';

/** One line for each answer colour, such as `--btn-bg-0: #d31219;`. */
function colours(name: string, part: 'face' | 'edge' | 'edgeDark'): string {
	return look.answers.map((answer, i) => `--${name}-${i}: ${answer[part]};`).join('');
}

const light = colours('btn-deep', 'edge');
const dark = colours('btn-deep', 'edgeDark');

/**
 * The colours the website shares with the apps, from `design/look.json`, as the variables that
 * the styles here use. The website's other colours are in `src/routes/+layout.svelte`.
 *
 * On a dark page the darkest answers get an edge lighter than their face: a darker one is lost
 * there. Paper is always light.
 */
export const lookStyle = `<style>
:root {
	--primary: ${look.brand};
	--correct: ${look.correct};
	--incorrect: ${look.incorrect};
	${colours('btn-bg', 'face')}
	${light}
}
@media screen and (prefers-color-scheme: dark) { :root { ${dark} } }
html[data-theme='light'] { ${light} }
@media screen { html[data-theme='dark'] { ${dark} } }
</style>`;
