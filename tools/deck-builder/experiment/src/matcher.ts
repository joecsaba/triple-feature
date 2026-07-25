// The matcher implementation moved to the deck-builder (../../src/matcher.ts) so
// the build-time solver gate can use it too. This shim keeps existing experiment
// imports (server.ts, matcher.test.ts) working unchanged.
export { norm, lev, isMatch } from "../../src/matcher.js";
