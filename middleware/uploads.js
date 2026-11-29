const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { AsyncLocalStorage } = require('node:async_hooks');
const multer = require('multer');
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

function uploadStorage(prefix, sectionFor = () => '') {
  const disk = multer.diskStorage({
    destination(req, file, done) {
      const directory = path.join(__dirname, '..', 'public', 'uploads', sectionFor(req));
      fs.mkdir(directory, { recursive: true }, error => done(error, directory));
    },
    filename(req, file, done) {
      done(null, `${prefix}-${randomUUID()}${path.extname(file.originalname).toLowerCase() || '.jpg'}`);
    }
  });

  return {
    _handleFile(req, file, done) {
      const store = req.app.locals.uploadStore;
      const section = sectionFor(req);
      if (!store) {
        return disk._handleFile(req, file, (error, result) => {
          if (error) return done(error);
          done(null, { ...result, key: [section, result.filename].filter(Boolean).join('/') });
        });
      }
      uploadContexts.get(req)(store.save, file, prefix, section).then(result => done(null, result), done);
    },
    _removeFile(req, file, done) {
      const store = req.app.locals.uploadStore;
      if (!store) return disk._removeFile(req, file, done);
      uploadContexts.get(req)(store.remove, file.key).then(() => done(null), done);
    }
  };
}

module.exports = { uploadMiddleware, uploadSection, uploadStorage };
