import '@testing-library/jest-dom/vitest';
import { transferableAbortController } from 'node:util';

const nodeAbort = transferableAbortController();
const NodeAbortController = nodeAbort.constructor as typeof AbortController;
const NodeAbortSignal = Object.getPrototypeOf(nodeAbort.signal).constructor as typeof AbortSignal;

globalThis.AbortController = NodeAbortController;
globalThis.AbortSignal = NodeAbortSignal;
