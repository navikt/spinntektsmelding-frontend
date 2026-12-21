import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';

const appRequire = createRequire(resolve('server.js'));
const nextLoggerRequire = createRequire(appRequire.resolve('@navikt/next-logger/team-log/pages'));
const caller = nextLoggerRequire.resolve('@navikt/pino-logger/team-log');
const pino = createRequire(caller)('pino');

const address = '127.0.0.1';
const message = 'pino-socket smoke test';
const timeout = setTimeout(() => {
  throw new Error('Timed out waiting for the pino-socket worker to deliver a log and close');
}, 10_000);

const server = createServer();
const received = once(server, 'connection').then(async ([socket]) => {
  const lines = createInterface({ input: socket });
  const [line] = await once(lines, 'line');
  lines.close();
  return JSON.parse(line).msg;
});

server.listen(0, address);
await once(server, 'listening');

const transport = pino.transport({
  target: 'pino-socket',
  caller,
  options: { address, port: server.address().port, mode: 'tcp', reconnect: true }
});
await once(transport, 'ready');

const closed = Promise.all([once(transport, 'close'), once(server, 'close')]);
pino(transport).info(message);
await Promise.all([
  closed,
  received.then((msg) => {
    assert.equal(msg, message);
    transport.end();
    server.close();
  })
]);
clearTimeout(timeout);
