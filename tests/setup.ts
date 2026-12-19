import '@testing-library/jest-dom/vitest';
import { transferableAbortController } from 'node:util';

// Why this is here, and why it is a test change rather than a product one:
// the test environment, not the app, is what breaks. jsdom installs its own
// AbortController and AbortSignal on the global object. Node's fetch (undici)
// captured Node's own AbortSignal class when the process started, and it
// validates every signal it is handed against that exact class. Inside the
// jsdom environment even the signal a Request creates for itself belongs to
// jsdom's class, so re-wrapping that Request throws
// "RequestInit: Expected signal ("AbortSignal {}") to be an instance of
// AbortSignal" on Node 24. That is a realm mismatch between the test harness
// and the runtime, not a defect in the app: the same call runs unchanged in a
// real browser and in plain Node, where the classes match. Putting Node's two
// classes back on the global object makes the tests run on the classes
// production runs on.
const nodeAbort = transferableAbortController();
const NodeAbortController = nodeAbort.constructor as typeof AbortController;
const NodeAbortSignal = Object.getPrototypeOf(nodeAbort.signal).constructor as typeof AbortSignal;

globalThis.AbortController = NodeAbortController;
globalThis.AbortSignal = NodeAbortSignal;
