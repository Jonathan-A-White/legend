// The banner after a tap the old worker would not let go (mw-mr4xgrw.110): he tapped 'Update ready', the page reloaded
// into the old build with the same worker still waiting, and the banner stayed up offering it again. That page says to
// close the app and open it again, with nothing to tap, and the banner goes by itself when the new worker takes over.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { startAppUpdates, type AppUpdates } from 'pwa-kit/app-update';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { APP_SEMVER } from '../../src/config';
import { UpdateBanner } from '../../src/UpdateBanner';
import { fakeSetup, fakeWorker } from '../support/fake-registration';

const WORDS = 'Close the app and open it again to finish the update.';
// Where pwa-kit/app-update keeps a tap across the reload, with the version that ran when it was made (its README).
const TAPPED_KEY = 'pwa-kit:app-update:tapped';

let updates: AppUpdates | undefined;

afterEach(() => {
  cleanup();
  updates?.stop();
  updates = undefined;
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

// The changelog has a line after this build, so an offered build has a summary under it.
function newsWaits() {
  const changelog = [{ version: '999.0.0', date: '2026-12-23', story: 'mw-x', kind: 'new', text: 'A thing.' }];
  const read = vi.fn(async () => new Response(JSON.stringify(changelog), { headers: { 'content-type': 'application/json' } }));
  vi.stubGlobal('fetch', read);
  return read;
}

// The page that opens after his tap: the same build runs, and the new worker still waits behind the old one.
function openedAfterTheTap() {
  sessionStorage.setItem(TAPPED_KEY, APP_SEMVER);
  const waiting = fakeWorker('installed');
  const setup = fakeSetup({ waiting });
  updates = startAppUpdates({ container: setup.container, registration: setup.registration, reload: setup.reload }, { version: APP_SEMVER });
  return { setup, waiting };
}

describe('the banner when the old version will not let go', () => {
  it('offers an update with its summary to a page that has not been tapped', async () => {
    newsWaits();
    const setup = fakeSetup({ waiting: fakeWorker('installed') });
    updates = startAppUpdates({ container: setup.container, registration: setup.registration, reload: setup.reload }, { version: APP_SEMVER });
    render(<UpdateBanner />);

    expect(screen.getByRole('button', { name: 'Update ready, tap to reload' })).toBeEnabled();
    await waitFor(() => expect(screen.getByRole('button', { name: /What.s new/ })).toBeInTheDocument());
  });

  it('says to close the app and open it again, with no button and no summary', async () => {
    const read = newsWaits();
    openedAfterTheTap();
    const { container } = render(<UpdateBanner />);
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

    expect(screen.getByRole('status')).toHaveTextContent(WORDS);
    expect(screen.queryByRole('button')).toBeNull();
    expect(container.textContent).toBe(WORDS);
    expect(read).not.toHaveBeenCalled();
  });

  it('goes, and the page reloads, once the new worker takes over', () => {
    newsWaits();
    const { setup } = openedAfterTheTap();
    const { container } = render(<UpdateBanner />);

    act(() => setup.controllerChanges());

    expect(container).toBeEmptyDOMElement();
    expect(setup.reload).toHaveBeenCalledTimes(1);
  });
});
