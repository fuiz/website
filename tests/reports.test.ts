import { describe, expect, it } from 'bun:test';
import {
	averageScore,
	formatAccuracy,
	hardestQuestion,
	hasResponses,
	headcount,
	outcomeTotals,
	overallAccuracy,
	pivotResponses,
	playerRows,
	questionMaxima,
	questionRows,
	reportToCsv,
	responsesToCsv,
	scoreLevel
} from '../src/lib/reports';
import type { ReportBody } from '../src/lib/storage';

function makeReport(overrides: Partial<ReportBody> = {}): ReportBody {
	return {
		title: 'Cell biology',
		playedAt: 1_700_000_000_000,
		playerCount: 3,
		questions: [
			{ title: 'What is ATP?', correct: 2, wrong: 1 },
			{ title: 'Name the organelle', correct: 1, wrong: 1 }
		],
		results: [
			['Amina', [1000, 800]],
			['Tomás', [900, 0]],
			['Priya', [0, 0]]
		],
		...overrides
	};
}

describe('playerRows', () => {
	it('ranks by total score and counts positive scores as correct', () => {
		const rows = playerRows(makeReport());

		expect(rows.map((r) => r.name)).toEqual(['Amina', 'Tomás', 'Priya']);
		expect(rows[0].total).toBe(1800);
		expect(rows[0].correctCount).toBe(2);
		expect(rows[2].correctCount).toBe(0);
	});

	it('tells a wrong answer from none where the answers are known', () => {
		const report = makeReport({
			questions: [{ title: 'Q', correct: 1, wrong: 2 }],
			results: [
				['Amina', [900]],
				['Bo', [0]],
				['Cy', [0]]
			]
		});
		const outcomes = (overrides: Partial<ReportBody>) =>
			playerRows({ ...report, ...overrides }).map((row) => row.outcomes[0]);
		const responses: [string, string[]][] = [
			['Amina', ['a']],
			['Bo', ['b']],
			['Cy', ['']]
		];
		expect(outcomes({ responses })).toEqual(['correct', 'wrong', 'unanswered']);
		// Counted as wrong in the bars as well then
		expect(outcomes({})).toEqual(['correct', 'wrong', 'wrong']);
	});
});

describe('questionRows', () => {
	it('derives unanswered from the player count and never goes negative', () => {
		const rows = questionRows(makeReport());

		expect(rows[0]).toMatchObject({ correct: 2, wrong: 1, unanswered: 0 });
		expect(rows[1]).toMatchObject({ correct: 1, wrong: 1, unanswered: 1 });
	});

	it('clamps unanswered when the aggregate exceeds the player count', () => {
		const rows = questionRows(
			makeReport({ playerCount: 1, questions: [{ title: 'Q', correct: 1, wrong: 1 }] })
		);

		expect(rows[0].unanswered).toBe(0);
	});
});

describe('scoreLevel', () => {
	it('treats a zero score as no points regardless of the maximum', () => {
		expect(scoreLevel(0, 1000)).toBe(0);
	});

	it('buckets by how close the score is to the best on that question', () => {
		expect(scoreLevel(1000, 1000)).toBe(3);
		expect(scoreLevel(600, 1000)).toBe(2);
		expect(scoreLevel(200, 1000)).toBe(1);
	});

	it('gives full intensity when nobody scored, rather than dividing by zero', () => {
		expect(scoreLevel(50, 0)).toBe(3);
	});
});

describe('questionMaxima', () => {
	it('takes the best score per question across all players', () => {
		expect(questionMaxima(makeReport())).toEqual([1000, 800]);
	});
});

describe('aggregates', () => {
	it('computes accuracy over every answerable slot', () => {
		expect(overallAccuracy(makeReport())).toBeCloseTo(3 / 6);
	});

	it('averages the total score per player', () => {
		expect(averageScore(makeReport())).toBe(900);
	});

	it('picks the least accurate question', () => {
		expect(hardestQuestion(makeReport())?.index).toBe(1);
	});

	it('survives a game nobody played', () => {
		const empty = makeReport({ playerCount: 0, questions: [], results: [] });

		expect(overallAccuracy(empty)).toBeUndefined();
		expect(averageScore(empty)).toBe(0);
		expect(hardestQuestion(empty)).toBeUndefined();
	});

	it('calls no question hard when everybody got them all', () => {
		const report = makeReport({
			playerCount: 2,
			questions: [{ title: '1 + 1?', correct: 2, wrong: 0, pointsAwarded: 1000 }]
		});

		expect(hardestQuestion(report)).toBeUndefined();
	});

	it('leaves opinion slides out of the accuracy and the hardest question', () => {
		const report = makeReport({
			questions: [
				{ title: 'What is ATP?', correct: 2, wrong: 1, pointsAwarded: 1000 },
				{ title: 'Which topic was best?', correct: 0, wrong: 0, pointsAwarded: 0 }
			]
		});

		expect(overallAccuracy(report)).toBeCloseTo(2 / 3);
		expect(outcomeTotals(report)).toEqual({ correct: 2, wrong: 1, unanswered: 0 });
		expect(hardestQuestion(report)?.index).toBe(0);
	});

	it('has no accuracy for a game of only opinion slides', () => {
		const report = makeReport({
			questions: [{ title: 'Which topic was best?', correct: 0, wrong: 0, pointsAwarded: 0 }]
		});

		expect(formatAccuracy(overallAccuracy(report))).toBe('—');
		expect(hardestQuestion(report)).toBeUndefined();
	});
});

describe('reportToCsv', () => {
	it('emits a header row with per-question titles and trailing totals', () => {
		const [header] = reportToCsv(makeReport()).split('\n');

		expect(header).toBe('Name,1. What is ATP?,2. Name the organelle,Total,Correct (/2)');
	});

	it('quotes names containing a comma so columns do not shift', () => {
		const csv = reportToCsv(makeReport({ results: [['Smith, John', [500, 500]]], playerCount: 1 }));

		expect(csv.split('\n')[1]).toBe('"Smith, John",500,500,1000,2');
	});

	it('doubles embedded quotes', () => {
		const csv = reportToCsv(makeReport({ results: [['Ann "Ace"', [0, 0]]], playerCount: 1 }));

		expect(csv.split('\n')[1]).toBe('"Ann ""Ace""",0,0,0,0');
	});

	it('ranks rows the same way the players list does', () => {
		const names = reportToCsv(makeReport())
			.split('\n')
			.slice(1)
			.map((row) => row.split(',')[0]);

		expect(names).toEqual(['Amina', 'Tomás', 'Priya']);
	});

	it('blanks questions that award no points instead of claiming a zero', () => {
		const csv = reportToCsv(
			makeReport({
				playerCount: 1,
				questions: [
					{ title: 'What is ATP?', correct: 1, wrong: 0, pointsAwarded: 1000 },
					{ title: 'Your study programme?', correct: 0, wrong: 0, pointsAwarded: 0 }
				],
				results: [['Amina', [1000, 0]]]
			})
		);

		expect(csv.split('\n')[1]).toBe('Amina,1000,,1000,1');
	});

	it('keeps the unscored column so question numbers still line up', () => {
		const [header] = reportToCsv(
			makeReport({
				questions: [
					{ title: 'What is ATP?', correct: 1, wrong: 0, pointsAwarded: 1000 },
					{ title: 'Your study programme?', correct: 0, wrong: 0, pointsAwarded: 0 }
				]
			})
		).split('\n');

		expect(header).toBe('Name,1. What is ATP?,2. Your study programme?,Total,Correct (/1)');
	});
});

describe('spreadsheet safety', () => {
	const nameCell = (name: string) =>
		reportToCsv(makeReport({ results: [[name, [0, 0]]], playerCount: 1 }))
			.split('\n')[1]
			.split(',0,')[0];

	it('keeps a name that reads as a formula from running', () => {
		expect(nameCell('=1+1')).toBe("'=1+1");
		expect(nameCell('@SUM')).toBe("'@SUM");
		expect(nameCell('-2+3|cmd')).toBe("'-2+3|cmd");
		expect(nameCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
	});

	it('knows the wide signs and a space before one', () => {
		expect(nameCell('＝1+1')).toBe("'＝1+1");
		expect(nameCell(' =1+1')).toBe("' =1+1");
	});

	it('keeps what looks like a date or a number to shorten as it was typed', () => {
		const cell = (answer: string, separator: ',' | ';') =>
			responsesToCsv(
				makeReport({ results: [['Amina', [0, 0]]], responses: [['Amina', [answer, '']]] }),
				{ separator } as Parameters<typeof responsesToCsv>[1]
			)
				.split('\n')[1]
				.split(separator)[1];
		for (const typed of ['3/4', '1-2', '12:30', '007', '12345678901234567', '1e5', '1.2.2020']) {
			expect(cell(typed, ',')).toBe(`"=""${typed}"""`);
			expect(cell(typed, ';')).toBe(`"=""${typed}"""`);
		}
		expect(cell('1.5', ';')).toBe('"=""1.5"""');
		for (const plain of ['1.5', '0', '0.5', '42', 'A/B', '3/4 cup']) {
			expect(cell(plain, ',')).toBe(plain);
		}
	});

	it('leaves dates in words as they were typed', () => {
		for (const typed of ['july 4', '4. Juli', 'May 1950', '1:30 pm']) {
			expect(nameCell(typed)).toBe(typed);
		}
	});

	it('leaves amounts below zero as numbers', () => {
		expect(nameCell('-5')).toBe('-5');
		expect(nameCell('-5.5 °C')).toBe('-5.5 °C');
	});

	it('writes the columns the way the sheet is asked for', () => {
		const sheet = { separator: ';', name: 'Nom', team: 'Équipe', total: 'Total', correct: 'Bon' };
		const [header, row] = reportToCsv(
			makeReport({ results: [['Smith; John', [500, 0]]], playerCount: 1 }),
			sheet as Parameters<typeof reportToCsv>[1]
		).split('\n');
		expect(header).toMatch(/^Nom;1\. .*;Total;Bon \(\/2\)$/);
		expect(row).toBe('"Smith; John";500;0;500;1');
	});
});

describe('pivotResponses', () => {
	it('lays each slide out as a column against the player who answered it', () => {
		const rows = pivotResponses(
			2,
			{
				0: [
					{ name: 'Amina', answer: 'Mitochondria' },
					{ name: 'Tomás', answer: 'Ribosome' }
				],
				1: [{ name: 'Amina', answer: 'Physics' }]
			},
			['Amina', 'Tomás']
		);

		expect(rows).toEqual([
			['Amina', ['Mitochondria', 'Physics']],
			['Tomás', ['Ribosome', '']]
		]);
	});

	it('keeps a row for a player who answered nothing, so the gap is visible', () => {
		const rows = pivotResponses(1, { 0: [{ name: 'Amina', answer: 'Physics' }] }, [
			'Amina',
			'Priya'
		]);

		expect(rows).toContainEqual(['Priya', ['']]);
	});

	it('adds back someone who answered and then left before the final scores', () => {
		const rows = pivotResponses(1, { 0: [{ name: 'Ghost', answer: 'Chemistry' }] }, ['Amina']);

		expect(rows).toContainEqual(['Ghost', ['Chemistry']]);
	});

	it('returns nothing when no answer was ever captured', () => {
		expect(pivotResponses(2, {}, ['Amina', 'Tomás'])).toEqual([]);
	});

	it('ignores a slide index the config does not have', () => {
		const rows = pivotResponses(1, { 5: [{ name: 'Amina', answer: 'stray' }] }, ['Amina']);

		expect(rows).toEqual([]);
	});
});

describe('responsesToCsv', () => {
	function withResponses() {
		return makeReport({
			responses: [
				['Tomás', ['Ribosome', 'Maths']],
				['Amina', ['Mitochondria', 'Physics']]
			]
		});
	}

	it('shares its question columns with the results export', () => {
		const report = withResponses();

		expect(responsesToCsv(report).split('\n')[0]).toBe(
			reportToCsv(report)
				.split('\n')[0]
				.replace(/,Total,Correct.*/, '')
		);
	});

	it('sorts by name, because this sheet is for looking someone up', () => {
		const names = responsesToCsv(withResponses())
			.split('\n')
			.slice(1)
			.map((row) => row.split(',')[0]);

		expect(names).toEqual(['Amina', 'Tomás']);
	});

	it('escapes an answer containing a comma', () => {
		const csv = responsesToCsv(makeReport({ responses: [['Amina', ['Yes, always', 'Physics']]] }));

		expect(csv.split('\n')[1]).toBe('Amina,"Yes, always",Physics');
	});

	it('pads a row that is short of the question count', () => {
		const csv = responsesToCsv(makeReport({ responses: [['Amina', ['Mitochondria']]] }));

		expect(csv.split('\n')[1]).toBe('Amina,Mitochondria,');
	});

	it('names each player their team, since the scoreboard only knows teams', () => {
		const csv = responsesToCsv(
			makeReport({
				teams: [['Red', ['Amina', 'Priya']]],
				responses: [['Amina', ['Mitochondria', 'Physics']]]
			})
		);

		expect(csv.split('\n')[0]).toBe('Name,Team,1. What is ATP?,2. Name the organelle');
		expect(csv.split('\n')[1]).toBe('Amina,Red,Mitochondria,Physics');
	});

	it('leaves the team cell empty for someone no team claims', () => {
		const csv = responsesToCsv(
			makeReport({
				teams: [['Red', ['Priya']]],
				responses: [['Amina', ['Mitochondria', 'Physics']]]
			})
		);

		expect(csv.split('\n')[1]).toBe('Amina,,Mitochondria,Physics');
	});
});

describe('hasResponses', () => {
	it('is false for a report saved before answers were recorded', () => {
		expect(hasResponses(makeReport())).toBe(false);
	});

	it('is true once there is a log to export', () => {
		expect(hasResponses(makeReport({ responses: [['Amina', ['Physics', '']]] }))).toBe(true);
	});
});

describe('who left a question empty', () => {
	const responses: [string, string[]][] = [
		['Amina', ['energy', '']],
		['Tomás', ['', '']],
		['Priya', ['heat', '']]
	];
	const questions = [
		{ title: 'What is ATP?', correct: 1, wrong: 2 },
		{ title: 'Name the organelle', correct: 1, wrong: 2 }
	];

	it('is not counted as wrong, where the answers are on file', () => {
		const report = makeReport({ questions, responses });
		const [first, second] = questionRows(report);
		expect(first).toMatchObject({ correct: 1, wrong: 1, unanswered: 1 });
		// nobody's answer to this one was captured, so nothing is known
		expect(second).toMatchObject({ correct: 1, wrong: 2, unanswered: 0 });
		expect(outcomeTotals(report)).toEqual({ correct: 2, wrong: 3, unanswered: 1 });
	});

	it('is left out of it in a team game, whose counts are of teams', () => {
		const report = makeReport({ questions, responses, teams: [['Reds', ['Amina', 'Tomás']]] });
		expect(questionRows(report)[0]).toMatchObject({ wrong: 2, unanswered: 0 });
	});
});

describe('a team game', () => {
	const report = makeReport({
		playerCount: 2,
		results: [
			['Reds', [1000, 0]],
			['Blues', [0, 0]]
		],
		teams: [
			['Reds', ['Amina', 'Tomás']],
			['Blues', ['Priya']]
		]
	});

	it('counts people rather than teams', () => {
		expect(headcount(report)).toBe(3);
		expect(headcount(makeReport())).toBe(3);
	});

	it('names who was in each team in the results', () => {
		const [header, reds] = reportToCsv(report).split('\n');
		expect(header.startsWith('Team,Players,1. ')).toBe(true);
		expect(reds.startsWith('Reds,"Amina, Tomás",1000')).toBe(true);
	});
});

describe('small things of the reports', () => {
	it('says 100% and 0% only when it was so', () => {
		expect(formatAccuracy(0.999)).toBe('99%');
		expect(formatAccuracy(0.001)).toBe('1%');
		expect(formatAccuracy(1)).toBe('100%');
		expect(formatAccuracy(0)).toBe('0%');
	});

	it('lists numbered players in the order of their numbers', () => {
		const csv = responsesToCsv(
			makeReport({ responses: ['P 10', 'P 2', 'P 1'].map((name) => [name, ['x', 'y']]) })
		);
		expect(
			csv
				.split('\n')
				.slice(1)
				.map((row) => row.split(',')[0])
		).toEqual(['P 1', 'P 2', 'P 10']);
	});
});
