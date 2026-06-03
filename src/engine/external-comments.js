const fs = require('fs');
const path = require('path');

class ExternalComments {
  constructor(commentValidator) {
    this.commentValidator = commentValidator;
    this.comments = new Map();
    this.sourcePath = null;
  }

  load(filePath) {
    if (!filePath) {
      this.comments = new Map();
      this.sourcePath = null;
      return this;
    }

    const resolvedPath = path.resolve(filePath);
    if (!fs.existsSync(resolvedPath)) {
      throw new Error(`external comments file does not exist: ${resolvedPath}`);
    }

    let data;
    try {
      data = JSON.parse(fs.readFileSync(resolvedPath, 'utf8'));
    } catch (err) {
      throw new Error(`external comments JSON parse failed: ${err.message}`);
    }

    if (!Array.isArray(data)) {
      throw new Error('external comments must be a JSON array');
    }

    const comments = new Map();
    for (const [idx, item] of data.entries()) {
      if (!item || typeof item !== 'object') {
        throw new Error(`external comment at index ${idx} must be an object`);
      }

      const name = String(item.name || '').trim();
      const comment = String(item.comment || '').trim();
      if (!name) throw new Error(`external comment at index ${idx} missing name`);
      if (!comment) throw new Error(`external comment for ${name} missing comment`);
      if (comments.has(name)) throw new Error(`duplicate external comment name: ${name}`);
      if (!this.commentValidator.validate(comment)) {
        throw new Error(`external comment invalid for ${name}: ${comment}`);
      }

      comments.set(name, comment);
    }

    this.comments = comments;
    this.sourcePath = resolvedPath;
    return this;
  }

  get(name) {
    return this.comments.get(name) || null;
  }
}

module.exports = ExternalComments;
