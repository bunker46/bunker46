import { lookup } from 'node:dns';
import type { LookupFunction } from 'node:net';
import { Logger } from '@nestjs/common';
import { isPrivateAddress, SafeRelayUrlSchema } from '@bunker46/shared-types';
import { SimplePool, useWebSocketImplementation } from 'nostr-tools/pool';
import WebSocket from 'ws';
import { logSafe } from '../common/log-safe.js';

/**
 * DNS lookup that leaves out private addresses. The connection uses exactly the addresses returned
 * here, so a name can't change between the check and the connection.
 */
export const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, '');
    const allowed = addresses.filter(({ address }) => !isPrivateAddress(address));
    const [first] = allowed;
    if (!first) return callback(new Error(`${hostname} points to a private address`), '');
    if (options.all) callback(null, allowed);
    else callback(null, first.address, first.family);
  });
};

/** A host name can point anywhere, so the check of the URL alone is not enough. */
class RelayWebSocket extends WebSocket {
  constructor(url: string) {
    super(url, { lookup: publicLookup });
    // nostr-tools removes its own handler when it closes a connection, but the relay can still send
    // something invalid until the socket is really closed. Without any handler, that error would end
    // the whole server.
    this.on('error', () => undefined);
  }
}

useWebSocketImplementation(RelayWebSocket);

/** The only way the server connects to relays. */
export class RelayPool extends SimplePool {
  private readonly logger = new Logger(RelayPool.name);

  /**
   * nostr-tools reports EOSE by itself when a relay stays silent, by default after 4.4 seconds, which
   * is also within reach of a slow relay. Here it comes late enough to tell the two apart.
   */
  eoseFallbackMs = 60_000;

  /** SSRF prevention for every connection, whichever way its URL got here. */
  override allowConnectingToRelay = (url: string) => SafeRelayUrlSchema.safeParse(url).success;

  override async ensureRelay(...args: Parameters<SimplePool['ensureRelay']>) {
    const relay = await super.ensureRelay(...args);
    relay.baseEoseTimeout = this.eoseFallbackMs;
    relay.onnotice = (message) =>
      this.logger.debug(`Notice from ${relay.url}: ${logSafe(String(message))}`);
    return relay;
  }
}
