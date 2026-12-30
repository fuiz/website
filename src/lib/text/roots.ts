const MATHS = 'http://www.w3.org/1998/Math/MathML';

function make(name: string, className: string, ...children: Node[]): Element {
	const element = document.createElementNS(MATHS, name);
	if (className) element.setAttribute('class', className);
	element.append(...children);
	return element;
}

/** Whether this is Chrome or one of its kin, which are the only ones to need it */
const isChromium = () => 'chrome' in window;

/**
 * Chrome draws the bar of a root a little above the tick it should go on from. This puts a sign
 * drawn as one shape (maths.css) in place of its own.
 */
export function joinRoots(drawn: string): string {
	if (!isChromium() || !/<m(?:sqrt|root)/.test(drawn)) return drawn;
	const template = document.createElement('template');
	template.innerHTML = drawn;
	// The ones inside others first
	for (const root of [...template.content.querySelectorAll('msqrt, mroot')].reverse()) {
		const [base, index] = root.localName === 'mroot' ? root.children : [];
		const under = make('mrow', '', ...(base ? [base] : root.childNodes));
		const strut = make('mspace', '');
		strut.setAttribute('height', '0.72em');
		const joined = make('mrow', 'root', make('mtext', 'root-sign'), strut, under);
		root.replaceWith(
			index ? make('mrow', '', make('msup', 'root-index', make('mrow', ''), index), joined) : joined
		);
	}
	return template.innerHTML;
}
