import { chromium, expect, test } from '@playwright/test';
import { createTable } from './helpers.js';

declare global {
  interface Window {
    voiceTest: { captures: MediaStream[]; peers: RTCPeerConnection[] };
  }
}

test('voice audio, participant mute, reconnect and capture teardown', async ({ baseURL }) => {
  test.skip(process.env.VOICE_ENABLED === 'false', 'Voice is disabled by server configuration.');
  test.setTimeout(30000);
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  try {
    const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const mobile = await browser.newContext({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
    const host = await desktop.newPage();
    const guest = await mobile.newPage();
    for (const page of [host, guest]) {
      await page.addInitScript(() => {
        const captures: MediaStream[] = [];
        const peers: RTCPeerConnection[] = [];
        window.voiceTest = { captures, peers };
        const capture = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = async constraints => {
          const stream = await capture(constraints);
          captures.push(stream);
          return stream;
        };
        window.RTCPeerConnection = class extends window.RTCPeerConnection {
          constructor(configuration?: RTCConfiguration) {
            super(configuration);
            peers.push(this);
          }
        };
        const sockets: WebSocket[] = [];
        window.WebSocket = class extends window.WebSocket {
          constructor(url: string | URL, protocols?: string | string[]) {
            super(url, protocols);
            sockets.push(this);
          }
        };
        window.addEventListener('voice-test-disconnect', () => {
          sockets.filter(socket => socket.readyState === WebSocket.OPEN).forEach(socket => socket.close());
        });
      });
    }

    await host.goto(baseURL!);
    await guest.goto(await createTable(host, 'Avery'));
    const profile = guest.getByRole('dialog', { name: 'Set up your guest profile' });
    await profile.getByLabel('Display name').fill('Blair');
    await profile.getByRole('checkbox').check();
    await profile.getByRole('button', { name: 'Continue' }).click();
    for (const page of [host, guest]) {
      await expect(page.getByRole('button', { name: 'Enable microphone' })).toBeVisible();
      expect(await page.evaluate(() => voiceTest.captures.length)).toBe(0);
    }
    await host.getByRole('button', { name: 'Enable microphone' }).click();
    await guest.getByRole('button', { name: 'Enable microphone' }).click();
    for (const page of [host, guest]) {
      await expect(page.getByRole('button', { name: 'Mute microphone' })).toBeVisible();
      await expect.poll(() => page.evaluate(async () => {
        for (const peer of voiceTest.peers) {
          const stats = await peer.getStats();
          const reports = [...stats.values()];
          if (peer.connectionState === 'connected' && reports.some(report =>
            report.type === 'inbound-rtp' && report.kind === 'audio' && report.packetsReceived > 0
          )) return 'Audio received';
        }
        return voiceTest.peers.map(peer => ({
          connection: peer.connectionState, ice: peer.iceConnectionState,
          signaling: peer.signalingState, tracks: peer.getTransceivers().map(item => ({
            direction: item.currentDirection, sending: Boolean(item.sender.track),
          })),
        }));
      }), { timeout: 10000 }).toBe('Audio received');
    }
    await guest.getByRole('button', { name: 'Voice participants' }).click();
    const dialog = guest.getByRole('dialog', { name: 'Voice participants' });
    await dialog.getByRole('button', { name: 'Mute Avery' }).click();
    await dialog.getByRole('button', { name: 'Close' }).click();
    const receivingAudio = guest.locator('#poker-voice-audio-container audio');
    await expect(receivingAudio).toHaveJSProperty('muted', true);

    await guest.getByRole('button', { name: 'Mute microphone' }).click();
    await guest.evaluate(() => window.dispatchEvent(new Event('voice-test-disconnect')));
    await expect.poll(() => guest.evaluate(() => voiceTest.peers.length), { timeout: 10000 }).toBeGreaterThan(1);
    await expect(guest.getByRole('button', { name: 'Unmute microphone' })).toBeEnabled();
    await expect(receivingAudio).toHaveJSProperty('muted', true);
    expect(await guest.evaluate(() => voiceTest.captures.map(stream => stream.getAudioTracks()[0].enabled))).toEqual([false]);

    await guest.getByRole('button', { name: 'I’m ready' }).click();
    await host.getByRole('button', { name: 'Start game' }).click();
    await expect(guest.getByRole('main', { name: 'Poker table' })).toBeVisible();
    await expect(guest.getByRole('banner').getByRole('button', { name: 'Unmute microphone' })).toBeVisible();
    await guest.getByRole('banner').getByRole('button', { name: 'Leave table' }).click();
    await guest.getByRole('dialog').getByRole('button', { name: 'Confirm and leave table' }).click();
    await expect.poll(() => guest.evaluate(() => voiceTest.captures[0].getAudioTracks()[0].readyState)).toBe('ended');
    await expect(receivingAudio).toHaveCount(0);
  } finally {
    await browser.close();
  }
});
