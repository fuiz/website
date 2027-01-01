import { describe, expect, it } from 'bun:test';
import { parse } from 'smol-toml';
import { stringifyToml } from '../src/lib/quiz/writeFuiz';
import type { IdlessLocalReferenceFuizConfig, ReferencingOnlineFuiz } from '../src/lib/types';

function makeConfig(
	overrides: Partial<IdlessLocalReferenceFuizConfig> = {}
): IdlessLocalReferenceFuizConfig {
	return {
		title: 'Test Quiz',
		slides: [],
		...overrides
	};
}

const cases: [string, IdlessLocalReferenceFuizConfig | ReferencingOnlineFuiz, string][] = [
	['empty quiz', makeConfig(), 'title = "Test Quiz"\nslides = []\n'],
	[
		'MultipleChoice slide',
		makeConfig({
			slides: [
				{
					MultipleChoice: {
						title: 'What is 1+1?',
						points_awarded: 100,
						answers: [
							{ correct: true, content: { Text: '2' } },
							{ correct: false, content: { Text: '3' } }
						]
					}
				}
			]
		}),
		[
			'title = "Test Quiz"',
			'',
			'[[slides]]',
			'[slides.MultipleChoice]',
			'title = "What is 1+1?"',
			'points_awarded = 100',
			'answers = [',
			'\t{ correct = true, content = { Text = "2" } },',
			'\t{ correct = false, content = { Text = "3" } },',
			']',
			''
		].join('\n')
	],
	[
		'TypeAnswer slide',
		makeConfig({
			slides: [
				{
					TypeAnswer: {
						title: 'Spell "cat"',
						points_awarded: 50,
						answers: ['cat'],
						case_sensitive: false
					}
				}
			]
		}),
		[
			'title = "Test Quiz"',
			'',
			'[[slides]]',
			'[slides.TypeAnswer]',
			'title = "Spell \\"cat\\""',
			'points_awarded = 50',
			'case_sensitive = false',
			'answers = ["cat"]',
			''
		].join('\n')
	],
	[
		'Order slide',
		makeConfig({
			slides: [
				{
					Order: {
						title: 'Order these',
						points_awarded: 75,
						axis_labels: { from: 'First', to: 'Last' },
						answers: ['A', 'B', 'C']
					}
				}
			]
		}),
		[
			'title = "Test Quiz"',
			'',
			'[[slides]]',
			'[slides.Order]',
			'title = "Order these"',
			'points_awarded = 75',
			'answers = ["A", "B", "C"]',
			'axis_labels = { from = "First", to = "Last" }',
			''
		].join('\n')
	],
	[
		'media as inline table',
		makeConfig({
			slides: [
				{
					MultipleChoice: {
						title: 'With image',
						points_awarded: 100,
						media: {
							Image: { Url: { url: 'photo.png', alt: 'a photo' } }
						},
						answers: []
					}
				}
			]
		}),
		[
			'title = "Test Quiz"',
			'',
			'[[slides]]',
			'[slides.MultipleChoice]',
			'title = "With image"',
			'points_awarded = 100',
			'answers = []',
			'media = { Image = { Url = { url = "photo.png", alt = "a photo" } } }',
			''
		].join('\n')
	],
	[
		'optional fields',
		makeConfig({
			slides: [
				{
					MultipleChoice: {
						title: 'Timed',
						points_awarded: 200,
						time_limit: 30,
						introduce_question: 5,
						answer_mode: 'MultipleAnswers',
						answers: []
					}
				}
			]
		}),
		[
			'title = "Test Quiz"',
			'',
			'[[slides]]',
			'[slides.MultipleChoice]',
			'title = "Timed"',
			'points_awarded = 200',
			'time_limit = 30',
			'introduce_question = 5',
			'answer_mode = "MultipleAnswers"',
			'answers = []',
			''
		].join('\n')
	],
	[
		'multiple slides',
		makeConfig({
			slides: [
				{
					MultipleChoice: {
						title: 'Q1',
						points_awarded: 10,
						answers: []
					}
				},
				{
					TypeAnswer: {
						title: 'Q2',
						points_awarded: 20,
						answers: ['ans'],
						case_sensitive: true
					}
				}
			]
		}),
		[
			'title = "Test Quiz"',
			'',
			'[[slides]]',
			'[slides.MultipleChoice]',
			'title = "Q1"',
			'points_awarded = 10',
			'answers = []',
			'',
			'[[slides]]',
			'[slides.TypeAnswer]',
			'title = "Q2"',
			'points_awarded = 20',
			'case_sensitive = true',
			'answers = ["ans"]',
			''
		].join('\n')
	],
	[
		'special characters in strings',
		makeConfig({ title: 'Quiz "with" special\nchars' }),
		'title = "Quiz \\"with\\" special\\nchars"\nslides = []\n'
	],
	[
		'ReferencingOnlineFuiz: minimal',
		{
			config: { title: 'Online', slides: [] },
			author: 'alice',
			language: 'en'
		},
		[
			'author = "alice"',
			'language = "en"',
			'',
			'[config]',
			'title = "Online"',
			'slides = []',
			''
		].join('\n')
	],
	[
		'ReferencingOnlineFuiz: with subjects, grades, keywords',
		{
			config: { title: 'Geography Quiz', slides: [] },
			author: 'bob',
			language: 'ar',
			subjects: ['Geography', 'History'],
			grades: ['Secondary-School'],
			keywords: ['maps', 'world']
		},
		[
			'author = "bob"',
			'language = "ar"',
			'subjects = ["Geography", "History"]',
			'grades = ["Secondary-School"]',
			'keywords = ["maps", "world"]',
			'',
			'[config]',
			'title = "Geography Quiz"',
			'slides = []',
			''
		].join('\n')
	],
	[
		'ReferencingOnlineFuiz: with slides and media',
		{
			config: {
				title: 'Full Online',
				slides: [
					{
						MultipleChoice: {
							title: 'Pick one',
							points_awarded: 50,
							media: { Image: { Url: { url: 'banner.webp', alt: 'banner' } } },
							answers: [
								{ correct: true, content: { Text: 'A' } },
								{ correct: false, content: { Text: 'B' } }
							]
						}
					},
					{
						Order: {
							title: 'Sort them',
							points_awarded: 75,
							axis_labels: { from: 'Smallest', to: 'Largest' },
							answers: ['1', '2', '3']
						}
					}
				]
			},
			author: 'carol',
			language: 'en'
		},
		[
			'author = "carol"',
			'language = "en"',
			'',
			'[config]',
			'title = "Full Online"',
			'',
			'[[config.slides]]',
			'[config.slides.MultipleChoice]',
			'title = "Pick one"',
			'points_awarded = 50',
			'media = { Image = { Url = { url = "banner.webp", alt = "banner" } } }',
			'answers = [',
			'\t{ correct = true, content = { Text = "A" } },',
			'\t{ correct = false, content = { Text = "B" } },',
			']',
			'',
			'[[config.slides]]',
			'[config.slides.Order]',
			'title = "Sort them"',
			'points_awarded = 75',
			'answers = ["1", "2", "3"]',
			'axis_labels = { from = "Smallest", to = "Largest" }',
			''
		].join('\n')
	],
	[
		'ReferencingOnlineFuiz: empty optional arrays',
		{
			config: { title: 'Bare', slides: [] },
			author: 'dave',
			language: 'fr',
			subjects: [],
			grades: [],
			keywords: []
		},
		[
			'author = "dave"',
			'language = "fr"',
			'subjects = []',
			'grades = []',
			'keywords = []',
			'',
			'[config]',
			'title = "Bare"',
			'slides = []',
			''
		].join('\n')
	],
	[
		'title comes first whatever the key order',
		makeConfig({
			slides: [
				{
					TypeAnswer: {
						points_awarded: 10,
						case_sensitive: false,
						answers: ['yes'],
						title: 'Asked last'
					}
				}
			]
		}),
		[
			'title = "Test Quiz"',
			'',
			'[[slides]]',
			'[slides.TypeAnswer]',
			'title = "Asked last"',
			'points_awarded = 10',
			'case_sensitive = false',
			'answers = ["yes"]',
			''
		].join('\n')
	],
	[
		'ReferencingOnlineFuiz: long arrays wrap one item per line',
		{
			config: { title: 'Wrapped', slides: [] },
			author: 'erin',
			language: 'en',
			keywords: [
				'photosynthesis',
				'chlorophyll',
				'light reactions',
				'Calvin cycle',
				'stomata',
				'glucose'
			]
		},
		[
			'author = "erin"',
			'language = "en"',
			'keywords = [',
			'\t"photosynthesis",',
			'\t"chlorophyll",',
			'\t"light reactions",',
			'\t"Calvin cycle",',
			'\t"stomata",',
			'\t"glucose",',
			']',
			'',
			'[config]',
			'title = "Wrapped"',
			'slides = []',
			''
		].join('\n')
	]
];

describe('stringifyToml', () => {
	it.each(cases)('%s: serializes correctly', (_, input, expected) => {
		expect(stringifyToml(input)).toBe(expected);
	});

	it.each(cases)('%s: roundtrips through smol-toml parse', (_, input) => {
		// bun:test types `toEqual` by the received value; a parsed table and a
		// fuiz config only compare as plain data.
		expect<unknown>(parse(stringifyToml(input))).toEqual(input);
	});

	it('keeps a library cover as a top-level table next to the metadata', () => {
		const fuiz: ReferencingOnlineFuiz = {
			author: 'Ada',
			language: 'en',
			cover: { url: 'abc.webp', alt: 'A volcano' },
			config: makeConfig()
		};
		const toml = stringifyToml(fuiz);
		expect(toml.indexOf('cover')).toBeLessThan(toml.indexOf('[config]'));
		expect<unknown>(parse(toml)).toEqual(fuiz);
	});
});
