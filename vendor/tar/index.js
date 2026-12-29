"use strict";

const { once } = require("events");
const { PassThrough, Writable } = require("stream");
const tar = require("tar-8");

/**
 * Version 7 returned a stream to write the archive into when no file was given.
 * Expo unpacks its project template that way. Version 8 wants the input up front.
 */
function extract(options, files) {
  if (options.file || options.input) return tar.extract(options, files);

  const input = new PassThrough();
  let finished = false;
  const done = tar.extract({ ...options, input }, files).finally(() => { finished = true; });
  const target = new Writable({
    write(chunk, _encoding, next) {
      if (finished || input.write(chunk)) return next();
      Promise.race([once(input, "drain"), done]).then(() => next(), next);
    },
    final(end) {
      input.end();
      done.then(() => end(), end);
    },
  });
  done.catch((error) => target.destroy(error));
  return target;
}

module.exports = { ...tar, extract, x: extract };
