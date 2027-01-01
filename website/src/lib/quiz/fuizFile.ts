import { type IdlessFuizConfig, questionTypes } from '$lib/types';

type Loose = Record<string, unknown>;

const isTable = (value: unknown): value is Loose =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

/** In words, or a picture */
const isContent = (value: unknown) =>
	isTable(value) &&
	(typeof value.Text === 'string' || (isTable(value.Media) && isTable(value.Media.Image)));

/** What every answer of these types has to look like. */
const answerChecks: Record<string, (answer: unknown) => boolean> = {
	MultipleChoice: (answer) => isTable(answer) && isContent(answer.content),
	// older files wrap them
	Poll: (answer) => isContent(answer) || (isTable(answer) && isContent(answer.content)),
	TypeAnswer: (answer) => typeof answer === 'string',
	Order: (answer) => typeof answer === 'string'
};

/** A slider can't be drawn without its ends. Without a step it goes by ones. */
function readRange(range: unknown): Loose {
	if (!isTable(range) || !Number.isFinite(range.min) || !Number.isFinite(range.max)) {
		throw new Error('slider without a range');
	}
	const { step } = range;
	return { ...range, step: typeof step === 'number' && step > 0 ? step : 1 };
}

function readSlide(slide: unknown): Loose {
	const kind = isTable(slide) ? questionTypes.find((type) => type in slide) : undefined;
	const body = kind && (slide as Loose)[kind];
	if (!kind || !isTable(body) || typeof body.title !== 'string') throw new Error('not a slide');

	const isAnswer = answerChecks[kind];
	if (isAnswer && !(Array.isArray(body.answers) && body.answers.every(isAnswer))) {
		throw new Error('answers missing or misshapen');
	}
	if (kind === 'Slider') return { [kind]: { ...body, range: readRange(body.range) } };
	// Labels are optional, but where they go isn't
	if (kind === 'Order') return { [kind]: { ...body, axis_labels: body.axis_labels ?? {} } };
	if (kind === 'Scale') return { [kind]: { ...body, labels: body.labels ?? {} } };
	return { [kind]: body };
}

/**
 * The fuiz a file held. Throws unless it is one, as any other TOML parses just as well, and
 * one that is missing parts would only fail later, on the page that shows it.
 */
export function readFuiz(parsed: unknown): IdlessFuizConfig {
	if (!isTable(parsed) || typeof parsed.title !== 'string' || !Array.isArray(parsed.slides)) {
		throw new Error('not a fuiz');
	}
	return { title: parsed.title, slides: parsed.slides.map(readSlide) } as IdlessFuizConfig;
}
