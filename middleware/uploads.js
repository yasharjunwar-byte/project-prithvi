const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { AsyncLocalStorage } = require('node:async_hooks');
const db = require('../data/database');
const uploadContexts = new WeakMap();

function uploadSection(req) {
  const section = req.body.section ?? req.query.section;
  return (typeof section === 'string' ? section.toLowerCase().replace(/[^a-z0-9_-]/g, '') : '') || 'general';
}

function uploadMiddleware(parser) {
  return (req, res, next) => {
    const run = AsyncLocalStorage.snapshot();
    uploadContexts.set(req, run);
    parser(req, res, error => run(next, error));
  };
}

function streamToBuffer(stream) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    stream.on('data', chunk => chunks.push(chunk));
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', reject);
  });
}

function uploadStorage(prefix, sectionFor = () => '') {
  return {
    _handleFile(req, file, done) {
      const store = req.app.locals.uploadStore;
      const section = sectionFor(req);
      if (store) {
        return uploadContexts.get(req)(store.save, file, prefix, section).then(result => done(null, result), done);
      }

      const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
      const filename = `${prefix}-${randomUUID()}${ext}`;
      const key = [section, filename].filter(Boolean).join('/');
      const uploadDir = path.join(db.getUploadRootDir(), section);
      const targetPath = path.join(uploadDir, filename);

      streamToBuffer(file.stream)
        .then(async buffer => {
          fs.mkdirSync(uploadDir, { recursive: true });
          fs.writeFileSync(targetPath, buffer);
          if (db.isPostgresActive()) {
            await db.saveUpload(key, file.mimetype, buffer);
          }
          done(null, {
            destination: uploadDir,
            filename,
            path: targetPath,
            size: buffer.length,
            key
          });
        })
        .catch(done);
    },
    _removeFile(req, file, done) {
      const store = req.app.locals.uploadStore;
      if (store) {
        return uploadContexts.get(req)(store.remove, file.key).then(() => done(null), done);
      }
      Promise.resolve()
        .then(async () => {
          if (file.path && fs.existsSync(file.path)) {
            fs.unlinkSync(file.path);
          }
          if (file.key && db.isPostgresActive()) {
            await db.deleteUpload(file.key);
          }
          done(null);
        })
        .catch(done);
    }
  };
}

module.exports = { uploadMiddleware, uploadSection, uploadStorage };
