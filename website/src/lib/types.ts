import { altOf } from './answers';
import type {
	AnswerChoice,
	BrainstormConfig,
	FreeTextConfig,
	Fuiz,
	Image,
	InfoSlideConfig,
	MultipleChoiceConfig,
	OrderConfig,
	PinConfig,
	PinShape,
	PollConfig,
	ScaleConfig,
	SlideConfig,
	SliderConfig,
	TypeAnswerConfig
} from './client';

// What a quiz is and how a game can be played is written down in `shared/quiz`, for the servers and
// every app, and `client/build.sh` makes types of it. Here is only what this website adds: which
// pictures a quiz has at the moment, and ids for the editor to tell slides and answers apart.

export type {
	AnswerMode,
	BrainstormResults,
	FreeTextEntry,
	FreeTextMode,
	FreeTextResults,
	FuizOptions,
	NameStyle,
	PinPoint,
	PinResults,
	PinShape,
	PollResults,
	ScaleLabels,
	ScaleResults,
	ScaleStyle,
	SliderRange,
	SliderResults,
	SliderValueCount
} from './client';

type ImageIn<Place extends string> = Extract<Image, Record<Place, unknown>>;

/** A picture that hasn't been uploaded. The hash is what it is stored under here. */
export type Base64Media = {
	Image: { Base64: ImageIn<'Base64'>['Base64'] & { hash?: string } };
};

/** A picture on the server that keeps those of games. */
export type CorkboardMedia = { Image: ImageIn<'Corkboard'> };

/** A picture elsewhere on the internet, or in a file next to the quiz. */
export type UrlMedia = { Image: ImageIn<'Url'> };

/** Any of them. */
export type Media = { Image: (Base64Media | CorkboardMedia | UrlMedia)['Image'] };

/** An answer in words, or a picture in place of them. */
export type TextOrMedia<T = Media> =
	| { Text: string; Media?: undefined }
	| { Media: T; Text?: undefined };

// Most places take only some pictures: a stored quiz has them all with it, and one that is played
// has them all uploaded. So everything with pictures in it goes by which ones those are, as `T`.
// `Idless` is the quiz as it is stored and sent, and without that it is the one in the editor.

type WithMedia<Config, T> = Omit<Config, 'media'> & { media?: T };

type Choice<T> = Modify<AnswerChoice, { content: TextOrMedia<NonNullable<T>> }>;

export type MultipleChoiceAnswer<T = Media | undefined> = Choice<T> & { id: number };

type TextWithId = { text: string; id: number };

/** What each kind of slide holds. */
type IdlessSlides<T> = {
	MultipleChoice: Modify<WithMedia<MultipleChoiceConfig, T>, { answers: Choice<T>[] }>;
	TypeAnswer: WithMedia<TypeAnswerConfig, T>;
	Order: WithMedia<OrderConfig, T>;
	Slider: WithMedia<SliderConfig, T>;
	Scale: WithMedia<ScaleConfig, T>;
	Poll: Modify<WithMedia<PollConfig, T>, { answers: TextOrMedia<NonNullable<T>>[] }>;
	Pin: WithMedia<PinConfig, T>;
	FreeText: WithMedia<FreeTextConfig, T>;
	Brainstorm: WithMedia<BrainstormConfig, T>;
	InfoSlide: WithMedia<InfoSlideConfig, T>;
};

/** The same in the editor, where answers have ids and a label there isn't is never `null`. */
type Slides<T> = Modify<
	IdlessSlides<T>,
	{
		MultipleChoice: Modify<
			IdlessSlides<T>['MultipleChoice'],
			{ answers: MultipleChoiceAnswer<T>[] }
		>;
		TypeAnswer: Modify<IdlessSlides<T>['TypeAnswer'], { answers: TextWithId[] }>;
		Order: Modify<
			IdlessSlides<T>['Order'],
			{ answers: TextWithId[]; axis_labels: { from?: string; to?: string } }
		>;
		Poll: Modify<
			IdlessSlides<T>['Poll'],
			{ answers: { content: TextOrMedia<NonNullable<T>>; id: number }[] }
		>;
	}
>;

type KindOf<S> = S extends S ? keyof S : never;

/** Every kind of slide there is. */
export type QuestionType = KindOf<SlideConfig>;

export type GenericIdlessSlide<T> = {
	[Kind in QuestionType]: Record<Kind, IdlessSlides<T>[Kind]>;
}[QuestionType];

export type GenericSlide<T> = {
	[Kind in QuestionType]: Record<Kind, Slides<T>[Kind]> & { id: number };
}[QuestionType];

export type IdlessSlide = GenericIdlessSlide<Media | undefined>;
export type Slide = GenericSlide<Media | undefined>;

export type GenericMultipleChoiceSlide<T> = Slides<T>['MultipleChoice'];
export type GenericTypeAnswer<T> = Slides<T>['TypeAnswer'];
export type GenericOrderSlide<T> = Slides<T>['Order'];
export type GenericSliderSlide<T> = Slides<T>['Slider'];
export type GenericScaleSlide<T> = Slides<T>['Scale'];
export type GenericPollSlide<T> = Slides<T>['Poll'];
export type GenericPinSlide<T> = Slides<T>['Pin'];
export type GenericFreeTextSlide<T> = Slides<T>['FreeText'];
export type GenericBrainstormSlide<T> = Slides<T>['Brainstorm'];
export type GenericInfoSlide<T> = Slides<T>['InfoSlide'];

export type MultipleChoiceSlide = GenericMultipleChoiceSlide<Media | undefined>;
export type TypeAnswer = GenericTypeAnswer<Media | undefined>;
export type OrderSlide = GenericOrderSlide<Media | undefined>;
export type SliderSlide = GenericSliderSlide<Media | undefined>;
export type ScaleSlide = GenericScaleSlide<Media | undefined>;
export type PollSlide = GenericPollSlide<Media | undefined>;
export type PinSlide = GenericPinSlide<Media | undefined>;
export type FreeTextSlide = GenericFreeTextSlide<Media | undefined>;
export type BrainstormSlide = GenericBrainstormSlide<Media | undefined>;
export type InfoSlide = GenericInfoSlide<Media | undefined>;

export type IdlessMultipleChoiceSlide = IdlessSlides<Media | undefined>['MultipleChoice'];
export type IdlessTypeAnswer = IdlessSlides<Media | undefined>['TypeAnswer'];
export type IdlessOrderSlide = IdlessSlides<Media | undefined>['Order'];
export type IdlessSliderSlide = IdlessSlides<Media | undefined>['Slider'];
export type IdlessScaleSlide = IdlessSlides<Media | undefined>['Scale'];
export type IdlessPollSlide = IdlessSlides<Media | undefined>['Poll'];
export type IdlessPinSlide = IdlessSlides<Media | undefined>['Pin'];
export type IdlessFreeTextSlide = IdlessSlides<Media | undefined>['FreeText'];
export type IdlessBrainstormSlide = IdlessSlides<Media | undefined>['Brainstorm'];
export type IdlessInfoSlide = IdlessSlides<Media | undefined>['InfoSlide'];

export type GenericFuizConfig<T> = Modify<Fuiz, { slides: GenericSlide<T>[] }>;
export type GenericIdlessFuizConfig<T> = Modify<Fuiz, { slides: GenericIdlessSlide<T>[] }>;

export type FuizConfig = GenericFuizConfig<Media | undefined>;
export type IdlessFuizConfig = GenericIdlessFuizConfig<Media | undefined>;
export type IdlessFullFuizConfig = GenericIdlessFuizConfig<Base64Media | undefined>;
export type IdlessLocalReferenceFuizConfig = GenericIdlessFuizConfig<UrlMedia | undefined>;

/** A tool for every shape the right area of a picture can have. */
export type PinTool = KindOf<PinShape>;

/** The ones the correct-area editor offers, in order. */
export const pinTools = ['Rectangle', 'Ellipse', 'Polygon'] as const satisfies PinTool[];

/** Every kind of slide, in the order the add-slide picker offers them. */
export const questionTypes = Object.keys({
	MultipleChoice: true,
	TypeAnswer: true,
	Slider: true,
	Pin: true,
	Order: true,
	Poll: true,
	Scale: true,
	FreeText: true,
	Brainstorm: true,
	InfoSlide: true
	// An object, because then it doesn't compile with one missing
} satisfies Record<QuestionType, true>) as QuestionType[];

export function getTitle<T>(slide: GenericIdlessSlide<T> | GenericSlide<T>): string {
	return getBody(slide).title;
}

export function getMedia<T>(slide: GenericIdlessSlide<T> | GenericSlide<T>): T | undefined {
	return getBody(slide).media;
}

/**
 * The most a slide can award. Info slides ask nothing and free-text slides
 * collect opinions, so both sit at `0`, which is how a report tells a question
 * worth no points apart from one everybody got wrong.
 */
export function getPointsAwarded<T>(slide: GenericIdlessSlide<T> | GenericSlide<T>): number {
	return getBody(slide).points_awarded ?? 0;
}

/** What an answer of a slide holds, in words or a picture, and the answer with something else in it */
function contentOf<T>(
	answer: unknown
): [TextOrMedia<T>, (content: unknown) => unknown] | undefined {
	if (typeof answer !== 'object' || answer === null) return undefined;
	if ('content' in answer) {
		return [answer.content as TextOrMedia<T>, (content) => ({ ...answer, content })];
	}
	return [answer as TextOrMedia<T>, (content) => content];
}

function pictureIn<T>(answer: unknown): T | undefined {
	const content = contentOf<T>(answer)?.[0];
	return content && typeof content === 'object' ? content.Media : undefined;
}

/** The answer with another picture in it. One that is gone leaves the words that described it. */
function withPicture(answer: unknown, media: unknown): unknown {
	const [content, put] = contentOf(answer) ?? [];
	if (!content || !put) return answer;
	return put(media === undefined ? { Text: altOf(content.Media) } : { Media: media });
}

const answersIn = (slide: object): unknown[] =>
	(Object.values(slide) as { answers?: unknown[] }[]).find((body) => body?.answers)?.answers ?? [];

/** Every picture of a slide: its own, then those among its answers */
export function allMedia<T>(slide: GenericIdlessSlide<T> | GenericSlide<T>): NonNullable<T>[] {
	const pictures = answersIn(slide).map((answer) => pictureIn<NonNullable<T>>(answer));
	return [getMedia(slide), ...pictures].filter((media) => media != null);
}

async function mapIdlessMedia<T, O>(
	slide: GenericIdlessSlide<T | undefined>,
	map: (media: T | undefined) => Promise<O>
): Promise<GenericIdlessSlide<O>> {
	const kind = getQuestionType(slide);
	const body = getBody(slide);
	const [media, ...answers] = await Promise.all([
		map(body.media),
		...answersIn(slide).map(async (answer) => {
			const picture = pictureIn<T>(answer);
			return picture === undefined ? answer : withPicture(answer, await map(picture));
		})
	]);
	return {
		[kind]: { ...body, media, ...(answers.length && { answers }) }
	} as GenericIdlessSlide<O>;
}

export async function mapIdlessSlidesMedia<T, O>(
	config: GenericIdlessFuizConfig<T | undefined>,
	map: (media: T | undefined) => Promise<O>
): Promise<GenericIdlessFuizConfig<O>> {
	return {
		...config,
		slides: await Promise.all(
			config.slides.map(async (slide, index) => {
				try {
					return await mapIdlessMedia(slide, map);
				} catch (error) {
					if (error instanceof Error) {
						(error as any).slideContext = slide;
						(error as any).slideIndex = index;
					}
					throw error;
				}
			})
		)
	};
}

function mapIdlessMediaSync<T, O>(
	slide: GenericIdlessSlide<T | undefined>,
	map: (media: T | undefined) => O
): GenericIdlessSlide<O> {
	const kind = getQuestionType(slide);
	const body = getBody(slide);
	const media = map(body.media);
	const answers = answersIn(slide).map((answer) => {
		const picture = pictureIn<T>(answer);
		return picture === undefined ? answer : withPicture(answer, map(picture));
	});
	return {
		[kind]: { ...body, media, ...(answers.length && { answers }) }
	} as GenericIdlessSlide<O>;
}

export function mapIdlessSlidesMediaSync<T, O>(
	config: GenericIdlessFuizConfig<T | undefined>,
	map: (media: T | undefined) => O
): GenericIdlessFuizConfig<O> {
	return {
		...config,
		slides: config.slides.map((slide) => mapIdlessMediaSync(slide, map))
	};
}

/** Which question type a slide holds. */
export function getQuestionType<T>(slide: GenericIdlessSlide<T> | GenericSlide<T>): QuestionType {
	for (const kind of questionTypes) {
		if (kind in slide) return kind;
	}
	throw new Error('Unknown slide type');
}

/** The slide's own body, keyed off whichever question type it turned out to be. */
type SlideBody<T> = {
	title: string;
	media?: T;
	points_awarded?: number;
	/** Why the right answer is right, shown with the results. Opinion slides have none. */
	explanation?: string | null;
};

export function getBody<T>(slide: GenericIdlessSlide<T> | GenericSlide<T>): SlideBody<T> {
	return (slide as Record<QuestionType, SlideBody<T>>)[getQuestionType(slide)];
}

export type Creation = {
	id: number;
	/** Stable across devices, unlike `id`; this is what reports link back to. */
	uniqueId: string;
	title: string;
	lastEdited: number;
	slidesCount: number;
	media?: Media;
};

export const grades = ['University', 'Secondary-School', 'Primary-School', 'Other'] as const;

export const subjects = [
	'Art',
	'Business',
	'Computer Science',
	'Culture and Traditions',
	'English Language Arts',
	'Film and TV',
	'Finance',
	'Games',
	'General Knowledge',
	'Geography',
	'History',
	'Languages',
	'Law',
	'Math',
	'Music',
	'Science',
	'Seasonal',
	'Social Emotional Learning',
	'Social Studies',
	'Sports',
	'Trivia'
] as const;

// https://gist.github.com/ackvf/de21847e78083034252961d550963579#file-global-d-ts-L154
export type Modify<T, R extends PartialAny<T>> = Omit<T, keyof R> & R;
/* eslint-disable */
type PartialAny<T> = {
	[P in keyof T]?: any;
};

/** Where a fuiz's content comes from, for attribution */
export type Source = {
	title: string;
	url?: string;
	license?: string;
	author?: string;
};

export type OnlineFuizMetadata = {
	author: string;
	subjects?: string[];
	grades?: string[];
	keywords?: string[];
	language: string;
	sources?: Source[];
	/** License of the fuiz itself, e.g. "CC BY-SA 4.0"; sources keep their own */
	license?: string;
	generated?: boolean;
};

/** An image for the library tile and quiz page only, never shown in the game */
export type LibraryCover = { url: string; alt: string };

export type ReferencingOnlineFuiz = {
	config: IdlessLocalReferenceFuizConfig;
	/** false for no picture; without it the first slide image is the cover */
	cover?: LibraryCover | false;
} & OnlineFuizMetadata;
