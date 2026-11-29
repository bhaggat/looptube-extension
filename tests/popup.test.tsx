import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PopupPanel } from '../src/popup/PopupPanel';
import { DEFAULT_LOOP_CONFIG, PINNED_LOOPS_KEY, RECENT_LOOPS_KEY, STORAGE_KEY_PREFIX } from '../src/shared/constants';

afterEach(async () => {
  cleanup();
  await chrome.storage.local.remove(RECENT_LOOPS_KEY);
  await chrome.storage.local.remove(PINNED_LOOPS_KEY);
  vi.clearAllMocks();
});

describe('PopupPanel empty state', () => {
  it('shows the autoplay guide placeholder illustration when there are no saved videos', async () => {
    render(<PopupPanel />);

    const guide = await screen.findByTestId('looptube-empty-autoplay-guide');
    expect(guide).toBeInTheDocument();
    expect(
      screen.getByRole('img', {
        name: /how to open looptube in the youtube player and click save to auto-start loops/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('No saved videos yet')).toBeInTheDocument();
    expect(screen.getByText(/automatically loop it next time you open the video/i)).toBeInTheDocument();
  });

  it('hides the autoplay guide placeholder when saved recent videos exist', async () => {
    await chrome.storage.local.set({
      [RECENT_LOOPS_KEY]: [
        {
          videoId: 'abc123',
          title: 'Guitar Practice Loop',
          summary: '0:10 – 0:30 · ∞',
          updatedAt: Date.now(),
        },
      ],
    });

    vi.mocked(chrome.tabs.query).mockResolvedValueOnce([]);
    render(<PopupPanel />);

    expect(await screen.findByText('Guitar Practice Loop')).toBeInTheDocument();
    expect(screen.queryByTestId('looptube-empty-autoplay-guide')).not.toBeInTheDocument();
  });

  it('renders all recent loops beyond 5 items', async () => {
    const entries = Array.from({ length: 7 }, (_, i) => ({
      videoId: `vid-${i + 1}`,
      title: `Recent Video ${i + 1}`,
      summary: 'Full · ∞',
      updatedAt: Date.now() - i * 1000,
    }));
    await chrome.storage.local.set({ [RECENT_LOOPS_KEY]: entries });

    vi.mocked(chrome.tabs.query).mockResolvedValueOnce([]);
    render(<PopupPanel />);

    expect(await screen.findByText('Recent Video 1')).toBeInTheDocument();
    for (let i = 1; i <= 7; i++) {
      expect(screen.getByText(`Recent Video ${i}`)).toBeInTheDocument();
    }
  });

  it('uses "Saved Loops" heading and renders scrollable saved list container', async () => {
    render(<PopupPanel />);
    expect(await screen.findByText('Saved Loops')).toBeInTheDocument();
    expect(screen.queryByText('Recent Loops')).not.toBeInTheDocument();
  });

  it('opens confirmation dialog on delete click, cancels safely, and deletes on confirm', async () => {
    await chrome.storage.local.set({
      [RECENT_LOOPS_KEY]: [
        {
          videoId: 'vid-a',
          title: 'Bassline Groove',
          summary: '0:05–0:20 · ∞',
          updatedAt: Date.now(),
        },
        {
          videoId: 'vid-b',
          title: 'Drum Fill',
          summary: '0:30–0:45 · 3×',
          updatedAt: Date.now() - 1000,
        },
      ],
      [`${STORAGE_KEY_PREFIX}vid-a`]: {
        videoId: 'vid-a',
        title: 'Bassline Groove',
        savedLoops: [],
        lastConfig: { ...DEFAULT_LOOP_CONFIG, active: true },
        updatedAt: Date.now(),
      },
    });

    vi.mocked(chrome.tabs.query).mockResolvedValue([{ id: 42 } as chrome.tabs.Tab]);
    vi.mocked(chrome.tabs.sendMessage).mockResolvedValue({
      videoId: 'vid-a',
      title: 'Bassline Groove',
      duration: 120,
      currentTime: 10,
      active: true,
      configured: true,
      currentRepeat: 1,
      config: { ...DEFAULT_LOOP_CONFIG, active: true },
      savedLoops: [],
      isShorts: false,
    });

    render(<PopupPanel />);

    const deleteBtn = await screen.findByRole('button', {
      name: 'Delete saved loop for Bassline Groove',
    });
    fireEvent.click(deleteBtn);

    const dialog = await screen.findByRole('dialog', { name: 'Delete saved loop?' });
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveTextContent('Bassline Groove');
    expect(dialog).toHaveTextContent('0:05–0:20 · ∞');

    const cancelBtn = screen.getByRole('button', { name: 'Cancel' });
    expect(document.activeElement).toBe(cancelBtn);

    // Cancel keeps the saved video intact
    fireEvent.click(cancelBtn);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    const savedList = screen.getByTestId('looptube-saved-list');
    expect(within(savedList).getByText('Bassline Groove')).toBeInTheDocument();

    // Confirm deletion removes it from UI, storage, and notifies active tab
    fireEvent.click(screen.getByRole('button', { name: 'Delete saved loop for Bassline Groove' }));
    await screen.findByRole('dialog', { name: 'Delete saved loop?' });
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(within(savedList).queryByText('Bassline Groove')).not.toBeInTheDocument();
    });
    expect(within(savedList).getByText('Drum Fill')).toBeInTheDocument();

    const storedRecent = await chrome.storage.local.get(RECENT_LOOPS_KEY);
    expect(storedRecent[RECENT_LOOPS_KEY]).toHaveLength(1);
    expect((storedRecent[RECENT_LOOPS_KEY] as Array<{ videoId: string }>)[0].videoId).toBe('vid-b');

    const storedVideo = await chrome.storage.local.get(`${STORAGE_KEY_PREFIX}vid-a`);
    expect(storedVideo[`${STORAGE_KEY_PREFIX}vid-a`]).toBeUndefined();

    expect(chrome.tabs.sendMessage).toHaveBeenCalledWith(42, {
      type: 'deleteSavedVideo',
      videoId: 'vid-a',
    });

    await chrome.storage.local.remove(`${STORAGE_KEY_PREFIX}vid-b`);
  });

  it('shows total saved count, highlights currently playing video with play icon, and supports up to 2 pinned videos', async () => {
    await chrome.storage.local.set({
      [RECENT_LOOPS_KEY]: [
        { videoId: 'vid-1', title: 'Current Track', summary: '0:05–0:20 · ∞', updatedAt: 3000 },
        { videoId: 'vid-2', title: 'Second Track', summary: '0:10–0:40 · 2×', updatedAt: 2000 },
        { videoId: 'vid-3', title: 'Third Track', summary: 'Full video · ∞', updatedAt: 1000 },
      ],
    });

    vi.mocked(chrome.tabs.query).mockResolvedValue([{ id: 7 } as chrome.tabs.Tab]);
    vi.mocked(chrome.tabs.sendMessage).mockResolvedValue({
      videoId: 'vid-1',
      title: 'Current Track',
      duration: 180,
      currentTime: 12,
      active: true,
      configured: true,
      currentRepeat: 1,
      config: { ...DEFAULT_LOOP_CONFIG, active: true },
      savedLoops: [],
      isShorts: false,
    });

    render(<PopupPanel />);

    // Total count badge besides Saved Loops
    expect(await screen.findByTestId('looptube-saved-count')).toHaveTextContent('3');

    // Pinned section does not render when nothing is pinned
    expect(screen.queryByTestId('looptube-pinned-section')).not.toBeInTheDocument();

    // Currently playing video has highlight class and play indicator
    const playingIndicator = screen.getByTestId('looptube-playing-indicator-vid-1');
    expect(playingIndicator).toBeInTheDocument();
    expect(playingIndicator.closest('.pp-recent-item')).toHaveClass('is-current');
    expect(screen.queryByTestId('looptube-playing-indicator-vid-2')).not.toBeInTheDocument();

    // Pin 1st and 2nd videos -> pinned section appears on top and Saved Loops count reflects unpinned items
    fireEvent.click(screen.getByRole('button', { name: 'Pin saved loop for Current Track' }));
    const pinnedSection = await screen.findByTestId('looptube-pinned-section');
    expect(within(pinnedSection).getByText('Current Track')).toBeInTheDocument();
    expect(screen.getByTestId('looptube-pinned-count')).toHaveTextContent('1/2');
    expect(screen.getByTestId('looptube-saved-count')).toHaveTextContent('2');

    fireEvent.click(screen.getByRole('button', { name: 'Pin saved loop for Second Track' }));
    await waitFor(() => {
      expect(screen.getByTestId('looptube-pinned-count')).toHaveTextContent('2/2');
      expect(screen.getByTestId('looptube-saved-count')).toHaveTextContent('1');
    });
    expect(within(pinnedSection).getByText('Second Track')).toBeInTheDocument();

    // Trying to pin a 3rd video shows limit notice and keeps max 2 pinned
    fireEvent.click(screen.getByRole('button', { name: 'Pin saved loop for Third Track' }));
    expect(await screen.findByTestId('looptube-pin-limit-notice')).toHaveTextContent(/Only 2 pinned videos allowed/i);
    expect(within(pinnedSection).queryByText('Third Track')).not.toBeInTheDocument();

    // Unpin both -> pinned section disappears completely and Saved Loops count returns to 3
    fireEvent.click(screen.getByRole('button', { name: 'Unpin saved loop for Current Track' }));
    fireEvent.click(screen.getByRole('button', { name: 'Unpin saved loop for Second Track' }));
    await waitFor(() => {
      expect(screen.queryByTestId('looptube-pinned-section')).not.toBeInTheDocument();
      expect(screen.getByTestId('looptube-saved-count')).toHaveTextContent('3');
    });
  });

  it('hides Saved Loops count when 0 unpinned videos remain after pinning all saved videos', async () => {
    await chrome.storage.local.set({
      [RECENT_LOOPS_KEY]: [
        { videoId: 'vid-1', title: 'Track One', summary: '0:05–0:20 · ∞', updatedAt: 2000 },
        { videoId: 'vid-2', title: 'Track Two', summary: '0:10–0:40 · 2×', updatedAt: 1000 },
      ],
    });

    render(<PopupPanel />);

    expect(await screen.findByTestId('looptube-saved-count')).toHaveTextContent('2');

    fireEvent.click(screen.getByRole('button', { name: 'Pin saved loop for Track One' }));
    await waitFor(() => {
      expect(screen.getByTestId('looptube-saved-count')).toHaveTextContent('1');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Pin saved loop for Track Two' }));
    await waitFor(() => {
      expect(screen.queryByTestId('looptube-saved-count')).not.toBeInTheDocument();
    });
    expect(screen.getByTestId('looptube-pinned-count')).toHaveTextContent('2/2');
  });
});
