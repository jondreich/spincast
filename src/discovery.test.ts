import { describe, expect, it } from 'vitest';
import { findFirst, subnetHosts } from './discovery';

describe('subnetHosts', () => {
  it('lists every host in a /24 except the network, broadcast and own address', () => {
    const hosts = subnetHosts('192.168.0.136', '255.255.255.0');
    expect(hosts).toHaveLength(253);
    expect(hosts[0]).toBe('192.168.0.1');
    expect(hosts.at(-1)).toBe('192.168.0.254');
    expect(hosts).not.toContain('192.168.0.136');
  });
  it('limits large subnets to the /24 around the TV', () => {
    const hosts = subnetHosts('10.1.2.3', '255.255.0.0');
    expect(hosts).toHaveLength(253);
    expect(hosts[0]).toBe('10.1.2.1');
  });
  it('handles small subnets', () => {
    expect(subnetHosts('192.168.5.10', '255.255.255.248')).toEqual(['192.168.5.9', '192.168.5.11', '192.168.5.12', '192.168.5.13', '192.168.5.14']);
  });
  it('returns nothing for invalid input', () => {
    expect(subnetHosts('nope', '255.255.255.0')).toEqual([]);
    expect(subnetHosts('192.168.0.1', '')).toEqual([]);
  });
});

describe('findFirst', () => {
  it('returns the first host the probe accepts', async () => {
    const found = await findFirst(['a', 'b', 'c', 'd'], async (h) => h === 'c' || h === 'd', 2);
    expect(found).toBe('c');
  });
  it('returns null when nothing answers', async () => {
    expect(await findFirst(['a', 'b'], async () => false, 4)).toBeNull();
  });
  it('never runs more probes at once than the concurrency limit', async () => {
    let running = 0;
    let peak = 0;
    await findFirst(Array.from({ length: 20 }, (_, i) => String(i)), async () => {
      peak = Math.max(peak, ++running);
      await new Promise((r) => setTimeout(r, 1));
      running--;
      return false;
    }, 5);
    expect(peak).toBe(5);
  });
});
