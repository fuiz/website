import { expect, test } from 'bun:test';
import {
	guessLanguage,
	isOtherLanguage,
	startingLanguage
} from '../src/lib/language/guessLanguage';

const vietnamese = [
	'Vua nào nổi tiếng là người khôn ngoan nhất trong các vua Y-sơ-ra-ên?',
	'Ai đã khuyên Môi-se nên chia sẻ trách nhiệm lãnh đạo với những người khác?'
];
const kazakh = [
	'Адам ақпаратты қандай мүшелерінің көмегімен қабылдайды?',
	'Дыбыстық ақпаратқа қайсысы мысал бола алады?'
];

test('tells the language of a quiz', () => {
	expect(guessLanguage(vietnamese)).toBe('vi');
	expect(guessLanguage(kazakh)).toBe('kk');
	expect(guessLanguage(['地球绕太阳转一圈需要多长时间？', '哪个行星最大？'])).toBe('zh-cn');
});

test('says nothing when there is too little to go by', () => {
	expect(guessLanguage([])).toBeUndefined();
	expect(guessLanguage(['Paris', 'London'])).toBeUndefined();
	expect(guessLanguage(['2 + 2 = ?', '4', '5', '9 × 4 = ?', '36', '45'])).toBeUndefined();
});

test('questions a language only when it can be sure', () => {
	expect(isOtherLanguage('en', 'vi')).toBe(true);
	expect(isOtherLanguage('ru', 'kk')).toBe(true);
	expect(isOtherLanguage('vi', 'vi')).toBe(false);
	expect(isOtherLanguage('en', undefined)).toBe(false);
	// Almost the same in writing
	expect(isOtherLanguage('pt-br', 'pt')).toBe(false);
	expect(isOtherLanguage('hr', 'sr')).toBe(false);
	// Basque is not among those it knows
	expect(isOtherLanguage('eu', 'es')).toBe(false);
});

test('starts with the language of the quiz, else that of the site', () => {
	expect(startingLanguage('vi', 'en')).toBe('vi');
	expect(startingLanguage(undefined, 'de')).toBe('de');
	expect(startingLanguage('pt', 'pt-br')).toBe('pt-br');
});
