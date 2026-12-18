import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import AuthErrorPage from './page';

const render = async (locale: string, error: string | string[]) => renderToStaticMarkup(await AuthErrorPage({
  params: Promise.resolve({ locale }), searchParams: Promise.resolve({ error }),
}));

describe('NextAuth error screen', () => {
  it('shows the safe Arabic explanation before the retry link', async () => {
    const html = await render('ar', 'PiVerifyFailed');
    expect(html).toContain('تعذّر على شبكة Pi التحقق من تسجيل دخولك. ابدأ تسجيل الدخول من جديد في متصفح Pi.');
    expect(html).toContain('href="/ar/auth/signin"');
    expect(html.indexOf('التحقق')).toBeLessThan(html.indexOf('حاول مرة أخرى'));
  });

  it.each(['untrusted diagnostic', ['PiVerifyFailed', 'unknown diagnostic']])('does not echo arbitrary errors (%s)', async (error) => {
    const html = await render('en', error);
    expect(html).toContain('Va Travel could not finish signing you in. Check your connection and try again.');
    expect(html).not.toContain('diagnostic');
  });
});
