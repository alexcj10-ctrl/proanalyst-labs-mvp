import { createReadStream } from 'node:fs';
import { buffer } from 'node:stream/consumers';
import media from '../../src/data/media.json' with { type: 'json' };

const videos = new Map(Object.entries(media).map(([name, { url, size }]) => [
  url, { path: new URL(`../../../backend/videos/${name}`, import.meta.url), size },
]));

export async function serveLocalVideos(page) {
  await page.route((url) => videos.has(url.href), async (route) => {
    const request = route.request();
    const { path, size } = videos.get(request.url());
    const headers = { 'accept-ranges': 'bytes', 'content-type': 'video/mp4' };
    if (request.method() === 'HEAD') return route.fulfill({ headers: { ...headers, 'content-length': String(size) } });

    const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers().range);
    if (!range) return route.fulfill({ headers, body: await buffer(createReadStream(path)) });
    const start = Number(range[1]);
    // Bound Chrome's open-ended requests so a metadata probe needn't copy a whole MP4.
    const end = Math.min(size - 1, range[2] ? Number(range[2]) : start + 1024 * 1024 - 1);
    if (start > end) return route.fulfill({ status: 416, headers: { 'content-range': `bytes */${size}` } });
    headers['content-range'] = `bytes ${start}-${end}/${size}`;
    return route.fulfill({ status: 206, headers, body: await buffer(createReadStream(path, { start, end })) });
  });
}
