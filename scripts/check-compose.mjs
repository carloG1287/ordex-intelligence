import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const mode = process.argv[2];

const config = JSON.parse(readFileSync(0, 'utf8'));
assert.equal(config.name, 'ordex-bi');
assert.deepEqual(Object.keys(config.services).sort(), ['api', 'postgres', 'web']);
assert.equal(config.networks.data.internal, true);
assert.equal(config.volumes['postgres-data'].name, 'ordex-bi-postgres-data');
for (const [name, service] of Object.entries(config.services)) {
  assert.deepEqual(
    Object.keys(service.networks).sort(),
    name === 'api' ? ['app', 'data'] : [name === 'web' ? 'app' : 'data'],
  );
  assert.ok(service.healthcheck.test && service.cpus && service.mem_limit);
  assert.ok(
    !service.privileged && !service.volumes?.some((v) => v.source?.includes('docker.sock')),
  );
  assert.equal(service.logging.options['max-file'], '3');
  assert.equal(service.logging.options['max-size'], '10m');
  if (name === 'postgres') assert.ok(!service.ports?.length);
  else {
    assert.equal(service.ports.length, 1);
    assert.equal(service.ports[0].host_ip, '127.0.0.1');
    assert.equal(service.build.target, name + '-' + mode);
    assert.equal(service.user, 'node');
  }
}
console.log(mode + ' isolation checks passed');
