// The sim's own DHT (netsim, decision 0921): a first node and more, each on an address of its own on the sim's
// internet, so a device's NAT is sampled by four or more nodes at different addresses, as on the public DHT
// (hyperdht's nat.js needs four samples to tell a consistent router from one that changes its port). As
// hyperdht/testnet.js makes one, with addresses of the sim's own.
//
//   node --import tsx dev/netsim/dht.ts <ip:port> [<ip:port>...]   the first is the one the others start from
import HyperDHT from 'hyperdht';

const nodes = process.argv.slice(2).map((a) => {
  const i = a.lastIndexOf(':');
  return { host: a.slice(0, i), port: Number(a.slice(i + 1)) };
});
if (!nodes.length) throw new Error('Usage: dht.ts <ip:port> [<ip:port>...]');

const bootstrap = [{ host: nodes[0]!.host, port: nodes[0]!.port }];
const all: HyperDHT[] = [];
for (const [i, n] of nodes.entries()) {
  const node = new HyperDHT({ bootstrap: i ? bootstrap : [], port: n.port, host: n.host, ephemeral: false, firewalled: false } as never);
  await (node as unknown as { fullyBootstrapped(): Promise<void> }).fullyBootstrapped();
  all.push(node);
}
console.log(`dht ready: ${nodes.map((n) => `${n.host}:${n.port}`).join(' ')}`);

const stop = () => void Promise.all(all.map((n) => n.destroy())).then(() => process.exit(0));
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
