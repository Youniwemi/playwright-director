import { createServer, type Server } from 'http';
import { createReadStream, existsSync, statSync } from 'fs';
import { extname, join } from 'path';

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webm': 'video/webm', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.xml': 'application/xml' };

/** Static server with Range support: the video page seeks only on a host that answers Range requests */
export function serveStatic(dir: string): Promise<{ origin: string; server: Server }> {
	const server = createServer((req, res) => {
		let file = join(dir, decodeURIComponent(new URL(req.url!, 'http://x').pathname));
		if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
		if (!existsSync(file)) return res.writeHead(404).end();
		const size = statSync(file).size;
		const headers = { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'accept-ranges': 'bytes' };
		const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? '');
		if (!range) return createReadStream(file).pipe(res.writeHead(200, { ...headers, 'content-length': size }));
		const start = Number(range[1] || 0);
		const end = range[2] ? Number(range[2]) : size - 1;
		createReadStream(file, { start, end }).pipe(
			res.writeHead(206, { ...headers, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1 })
		);
	});
	return new Promise((resolve) =>
		server.listen(0, '127.0.0.1', () => resolve({ origin: `http://127.0.0.1:${(server.address() as { port: number }).port}/`, server }))
	);
}
