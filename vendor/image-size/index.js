"use strict";

const fs = require("fs");
const { imageSize } = require("image-size-2");

/** Version 1 also took a file name. Version 2 only takes the file's contents. */
function sizeOf(input) {
  return imageSize(typeof input === "string" ? fs.readFileSync(input) : input);
}

module.exports = sizeOf;
module.exports.default = sizeOf;
module.exports.imageSize = sizeOf;
