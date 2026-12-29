"use strict";

/** Decodes a link parameter. A malformed one is returned as it is, in one pass. */
module.exports = function decode(text) {
  if (typeof text !== "string") throw new TypeError("Expected a string");
  const spaced = text.replace(/\+/g, " ");
  try {
    return decodeURIComponent(spaced);
  } catch {
    return text;
  }
};
