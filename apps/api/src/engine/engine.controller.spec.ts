import { runInNewContext } from 'node:vm';
import { DEFAULT_REDIRECT_TIMING, readTimingMs, redirectPage } from './engine.controller';

const LA =
  '<script charset="UTF-8" id="LA_COLLECT" src="//sdk.51.la/js-sdk-pro.min.js"></script>' +
  '<script>LA.init({id:"X",ck:"X"})</script>';

/** Phần script chuyển trang (khối script đầu tiên, đứng trước mã thống kê). */
function redirectScript(html: string): string {
  return /<script>[\s\S]*?<\/script>/.exec(html)?.[0] ?? '';
}

/** Chạy script chuyển trang trong trình duyệt giả, thời gian do test điều khiển. */
function boot(html: string) {
  let now = 0;
  let timers: { at: number; fn: () => void }[] = [];
  const events: Record<string, () => void> = {};
  const redirects: { url: string; at: number }[] = [];
  class FakeXhr {
    private handlers: (() => void)[] = [];
    sent = false;
    open(..._args: unknown[]) {}
    send() {
      this.sent = true;
    }
    addEventListener(_type: string, fn: () => void) {
      this.handlers.push(fn);
    }
    removeEventListener(_type: string, fn: () => void) {
      this.handlers = this.handlers.filter((h) => h !== fn);
    }
    finish() {
      [...this.handlers].forEach((h) => h.call(this));
    }
  }
  const listen = (type: string, fn: () => void) => {
    events[type] = fn;
  };
  runInNewContext(redirectScript(html).replace(/<\/?script>/g, ''), {
    XMLHttpRequest: FakeXhr,
    document: { readyState: 'loading', addEventListener: listen },
    window: { addEventListener: listen },
    location: { replace: (url: string) => redirects.push({ url, at: now }) },
    setTimeout: (fn: () => void, ms: number) => timers.push({ at: now + ms, fn }),
  });
  return {
    redirects,
    fire: (type: string) => events[type](),
    xhr(url: string) {
      const x = new FakeXhr();
      x.open('POST', url);
      x.send();
      return x;
    },
    advance(ms: number) {
      const end = now + ms;
      for (;;) {
        const next = timers.filter((t) => t.at <= end).sort((p, r) => p.at - r.at)[0];
        if (!next) break;
        timers = timers.filter((t) => t !== next);
        now = next.at;
        next.fn();
      }
      now = end;
    },
  };
}

const COLLECT = 'https://collect-v6.51.la/v6/collect?dt=4';

describe('redirectPage', () => {
  const page = () => boot(redirectPage('https://ad.example/x', [LA]));

  it('redirects afterLoadMs after load when nothing is being sent', () => {
    const b = page();
    b.fire('DOMContentLoaded');
    b.fire('load');
    b.advance(299);
    expect(b.redirects).toEqual([]);
    b.advance(5000);
    expect(b.redirects).toEqual([{ url: 'https://ad.example/x', at: 300 }]);
  });

  it('waits for a pending 51la request, then redirects at once', () => {
    const b = page();
    const x = b.xhr(COLLECT);
    expect(x.sent).toBe(true);
    b.fire('DOMContentLoaded');
    b.fire('load');
    b.advance(900);
    expect(b.redirects).toEqual([]);
    x.finish();
    expect(b.redirects).toEqual([{ url: 'https://ad.example/x', at: 900 }]);
  });

  it('waits for every pending 51la request', () => {
    const b = page();
    const x = b.xhr(COLLECT);
    const y = b.xhr(COLLECT);
    b.fire('DOMContentLoaded');
    b.fire('load');
    b.advance(400);
    x.finish();
    expect(b.redirects).toEqual([]);
    y.finish();
    expect(b.redirects).toHaveLength(1);
  });

  it('stops waiting maxWaitMs after the HTML is parsed', () => {
    const b = page();
    b.xhr(COLLECT);
    b.advance(200);
    b.fire('DOMContentLoaded');
    b.fire('load');
    b.advance(5000);
    expect(b.redirects).toEqual([{ url: 'https://ad.example/x', at: 1700 }]);
  });

  it('does not wait for requests to other hosts', () => {
    const b = page();
    b.xhr('https://other.example/?u=https://collect-v6.51.la/');
    b.xhr('https://not51.la/collect');
    b.fire('DOMContentLoaded');
    b.fire('load');
    b.advance(300);
    expect(b.redirects).toHaveLength(1);
  });

  it('redirects at hardMaxMs even if a tracker script hangs and the page never finishes', () => {
    const b = page();
    b.advance(10000);
    expect(b.redirects).toEqual([{ url: 'https://ad.example/x', at: 5000 }]);
  });

  it('uses the configured timing', () => {
    const b = boot(
      redirectPage('https://ad.example/x', [LA], {
        afterLoadMs: 800,
        maxWaitMs: 3000,
        hardMaxMs: 9000,
      }),
    );
    b.fire('DOMContentLoaded');
    b.fire('load');
    b.advance(9000);
    expect(b.redirects).toEqual([{ url: 'https://ad.example/x', at: 800 }]);
  });

  it('puts the redirect script before the trackers and keeps the noscript fallback', () => {
    const html = redirectPage('https://ad.example/x', [LA]);
    expect(html.indexOf('location.replace')).toBeLessThan(html.indexOf('sdk.51.la'));
    expect(html).toContain('LA.init({id:"X",ck:"X"})');
    expect(html).toContain(
      '<noscript><meta http-equiv="refresh" content="0;url=https://ad.example/x">',
    );
  });

  it('cannot be broken out of by a target URL containing </script> or quotes', () => {
    const html = redirectPage('https://ad.example/a"</script><script>alert(1)</script>', [LA]);
    expect(html).not.toContain('</script><script>alert(1)');
    expect(redirectScript(html)).toContain('\\u003c/script>');
  });
});

describe('readTimingMs', () => {
  it('falls back on missing or invalid values', () => {
    expect(readTimingMs(undefined, 300)).toBe(300);
    expect(readTimingMs('', 300)).toBe(300);
    expect(readTimingMs('abc', 300)).toBe(300);
  });

  it('parses numbers and clamps to [0, 10000]', () => {
    expect(readTimingMs('800', 300)).toBe(800);
    expect(readTimingMs(-5, 300)).toBe(0);
    expect(readTimingMs('99999', 300)).toBe(10000);
    expect(readTimingMs('250.6', 300)).toBe(251);
  });

  it('exposes the agreed defaults', () => {
    expect(DEFAULT_REDIRECT_TIMING).toEqual({
      afterLoadMs: 300,
      maxWaitMs: 1500,
      hardMaxMs: 5000,
    });
  });
});
