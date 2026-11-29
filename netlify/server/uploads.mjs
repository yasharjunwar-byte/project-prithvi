import { randomUUID } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { getContext } from '@netlify/server';

const extensions = new Map([
  ['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/gif', 'gif'],
  ['image/webp', 'webp'], ['image/avif', 'avif'], ['image/bmp', 'bmp'],
  ['image/tiff', 'tiff'], ['image/heic', 'heic'], ['application/pdf', 'pdf'],
]);
const contentTypes = new Map([...extensions].map(([type, extension]) => [extension, type]));

function store() {
  return getStore({ name: 'prithvi-uploads', consistency: 'strong' });
}

function blobKey(key) {
  const { branch, context } = getContext().deploy;
  return `${encodeURIComponent(context || 'dev')}/${encodeURIComponent(branch || 'local')}/${key}`;
}

export const uploadStore = {
  async save(file, prefix, section) {
    const extension = extensions.get(file.mimetype);
    if (!extension) throw new Error('Unsupported upload type.');
    const filename = `${prefix}-${randomUUID()}.${extension}`;
    const key = [section, filename].filter(Boolean).join('/');
    const target = blobKey(key);
    const blobs = store();
    const data = Buffer.concat(await file.stream.toArray());
    if (!file.stream.truncated) await blobs.set(target, new Blob([data]));
    return { filename, key, size: data.length };
  },
  async remove(key) {
    await store().delete(blobKey(key));
  },
  async serve(req, res, next) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const key = req.path.slice(1);
    const extension = key.split('.').pop();
    const contentType = contentTypes.get(extension);
    if (!contentType || !/^(?:[a-z0-9_-]+\/)?[a-z]+-[a-f0-9-]{36}\.[a-z]+$/.test(key)) return next();
    const data = await store().get(blobKey(key), { type: 'arrayBuffer' });
    if (!data) return next();
    res.set({
      'Content-Security-Policy': 'sandbox',
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff',
    });
    if (contentType === 'application/pdf') res.attachment(key.split('/').pop());
    return res.send(Buffer.from(data));
  },
};
