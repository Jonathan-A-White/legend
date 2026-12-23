// The tutor box's hold bar on the kit's microphone fake, pressed the moment it is drawn (mw-06ggew.33): a late effect in voice-kit
// wiped such a press, so letting go called nothing and the microphone stayed open. No act() and no testing-library here: act
// runs the effects before the press can land, which hides the fault.
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clips, installMic } from 'voice-kit/testing/mic';
import { AskBox } from '../../src/tutor/AskBox';

let mic: ReturnType<typeof installMic>;
let box: HTMLDivElement;
let root: Root;

beforeEach(() => {
  mic = installMic(window, { clip: clips.english });
  box = document.body.appendChild(document.createElement('div'));
  root = createRoot(box);
});

afterEach(() => {
  root.unmount();
  box.remove();
  mic.uninstall();
});

const button = (name: string) => [...box.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === name || b.textContent === name);
const send = (target: Element, type: string) => target.dispatchEvent(new MouseEvent(type, { bubbles: true }));

/** Resolves in the microtask after `done()` turns true: after React's commit, before its passive effects. */
function seen(done: () => boolean): Promise<void> {
  return new Promise((resolve) => {
    const observer = new MutationObserver(() => {
      if (!done()) return;
      observer.disconnect();
      resolve();
    });
    observer.observe(box, { childList: true, subtree: true, attributes: true });
  });
}

describe('a hold that begins the moment the bar is drawn', () => {
  it('lets go: the words are in the box, the microphone is idle and nothing was sent', async () => {
    const onAsk = vi.fn();
    const drawn = seen(() => button('Hold to ask') !== undefined);
    root.render(<AskBox questions={[]} state={{ phase: 'idle' }} onAsk={onAsk} />);
    await drawn;
    const bar = button('Hold to ask')!;
    // how many recognisers are listening: the fake's own, counted from each start to its end, restarts and all
    let listening = 0;
    const proto = mic.SpeechRecognition.prototype;
    const start = proto.start;
    vi.spyOn(proto, 'start').mockImplementation(function (this: typeof proto, track) {
      listening += 1;
      this.addEventListener('end', () => (listening -= 1));
      start.call(this, track);
    });
    send(bar, 'pointerdown');
    await vi.waitFor(() => expect(box.querySelector('[data-testid="live-transcript"]')?.textContent).toMatch(/first chapter/i), { timeout: 10_000 });
    expect(listening).toBeGreaterThan(0);

    send(bar, 'pointerup');

    // the fault: the release was ignored, so the bar went on listening
    await vi.waitFor(() => expect(button('Release to keep it in the box')).toBeUndefined(), { timeout: 2_000 });
    await vi.waitFor(() => expect(box.querySelector('textarea')?.value).toMatch(/read me the first chapter/i), { timeout: 5_000 });
    await vi.waitFor(() => expect(listening).toBe(0), { timeout: 5_000 });
    expect(onAsk).not.toHaveBeenCalled();
  }, 30_000);
});
