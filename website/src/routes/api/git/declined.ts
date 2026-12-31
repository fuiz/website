/**
 * Where someone goes who chose not to sign in: back to their quiz. The publish page itself
 * would only send them to sign in again.
 */
export function afterDeclining(returnUrl: string): string {
	const publish = /^(.*)\/publish\/?(?:\?(.*))?$/.exec(returnUrl);
	if (!publish) return returnUrl;
	const [, site, query] = publish;
	const id = new URLSearchParams(query).get('id');
	return id && /^\d+$/.test(id) ? `${site}/quiz/${id}/edit` : `${site}/create`;
}
