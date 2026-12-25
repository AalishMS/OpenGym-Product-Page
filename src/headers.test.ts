import { describe, expect, it } from 'vitest';
import appPage from '../app/index.html?raw';
import page from '../index.html?raw';
import vercel from '../vercel.json';
import { PROJECT_URL } from './app/lib/supabase';
import { config } from './config';

/** The headers every page is served with, on the site itself and on a preview of it. */
const values = (key: string) => vercel.headers.flatMap((rule) => rule.headers.filter((header) => header.key === key).map((header) => header.value));
const policies = values('Content-Security-Policy').map((value) => new Map(value.split('; ').map((directive) => [directive.split(' ')[0], directive.split(' ').slice(1)])));
const [site] = vercel.headers;

const hashOf = async (script: string) => {
  // Browsers read every line ending as one line feed before they compare.
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(script.replace(/\r\n/g, '\n')));
  return `'sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}'`;
};

describe('security headers', () => {
  it('cover every page, with nothing a preview could drop', () => {
    expect(site.source).toBe('/(.*)');
    expect(policies).toHaveLength(2);
    for (const policy of policies) {
      expect(policy.get('frame-ancestors')).toEqual(["'none'"]);
      expect(policy.get('object-src')).toEqual(["'none'"]);
      expect(policy.get('script-src')).not.toContain("'unsafe-inline'");
    }
    expect(values('X-Frame-Options')).toEqual(['DENY']);
    expect(values('X-Content-Type-Options')).toEqual(['nosniff']);
  });

  it('are strictest on the site’s own address: only previews may load Vercel’s toolbar', () => {
    const [, preview] = vercel.headers;
    expect(preview.missing).toEqual([{ type: 'host', value: new URL(config.meta.siteUrl).host }]);
    expect(JSON.stringify(site.headers)).not.toContain('vercel');
  });

  it('let the pages’ own inline scripts run: after editing one, put its new hash in vercel.json', async () => {
    const scripts = [page, appPage].flatMap((html) => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, script]) => script));
    expect(scripts).toHaveLength(2);
    for (const script of scripts) {
      const hash = await hashOf(script);
      for (const policy of policies) expect(policy.get('script-src')).toContain(hash);
    }
  });

  it('let the pages reach the account server and the list of releases', () => {
    for (const policy of policies) {
      expect(policy.get('connect-src')).toEqual(expect.arrayContaining(["'self'", PROJECT_URL, new URL(config.releasePage.apiUrl).origin]));
    }
  });
});
