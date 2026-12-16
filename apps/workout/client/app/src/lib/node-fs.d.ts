// Only tests read files from disk; this is the one call they use.
declare module 'node:fs' {
	export function readFileSync(path: URL, encoding: 'utf8'): string;
}
