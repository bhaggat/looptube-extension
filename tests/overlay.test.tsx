import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LoopOverlay } from '../src/content/LoopOverlay';
import { DEFAULT_LOOP_CONFIG } from '../src/shared/constants';

afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe('LoopOverlay UI', () => {
  it('renders repeat modes, section controls, and triggers callbacks', () => {
    const onUpdateConfig = vi.fn();
    const onStart = vi.fn();
    const onSaveLoop = vi.fn();

    render(
      <LoopOverlay
        config={{ ...DEFAULT_LOOP_CONFIG, infinite: false, repeatCount: 3, mode: 'section', startTime: 10, endTime: 40 }}
        currentRepeat={1}
        currentTime={22}
        duration={120}
        videoId="dQw4w9WgXcQ"
        onUpdateConfig={onUpdateConfig}
        onStart={onStart}
        onStop={vi.fn()}
        onReset={vi.fn()}
        onSaveLoop={onSaveLoop}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText('LoopTube')).toBeInTheDocument();
    expect(screen.queryByText(/Saved Loops/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Repeat count')).toHaveValue(3);

    fireEvent.click(screen.getByLabelText('Increase repeat count'));
    expect(onUpdateConfig).toHaveBeenCalledWith({ repeatCount: 4 });

    fireEvent.click(screen.getByText(/Set A here/i));
    expect(onUpdateConfig).toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('looptube-save-btn'));
    expect(onSaveLoop).toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('looptube-toggle-btn'));
    expect(onStart).toHaveBeenCalled();

    // Playback Speed is in its own section
    expect(screen.getByTestId('looptube-speed-section')).toBeInTheDocument();

    // Auto-start per-video toggle (enabled by default)
    const autoStartSwitch = screen.getByRole('switch', { name: 'Auto-start on video play' });
    expect(autoStartSwitch).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(autoStartSwitch);
    expect(onUpdateConfig).toHaveBeenCalledWith({ autoStart: false });
  });

  it('hides repeat count when infinite mode is selected', () => {
    render(
      <LoopOverlay
        config={{ ...DEFAULT_LOOP_CONFIG, infinite: true, repeatCount: 3 }}
        currentRepeat={1}
        currentTime={0}
        duration={120}
        videoId="dQw4w9WgXcQ"
        onUpdateConfig={vi.fn()}
        onStart={vi.fn()}
        onStop={vi.fn()}
        onReset={vi.fn()}
        onSaveLoop={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByLabelText('Repeat count')).not.toBeInTheDocument();
  });

  it('closes on backdrop click and keeps action buttons in footer outside scrollable body', () => {
    const onClose = vi.fn();

    render(
      <LoopOverlay
        config={{ ...DEFAULT_LOOP_CONFIG }}
        currentRepeat={1}
        currentTime={0}
        duration={120}
        videoId="dQw4w9WgXcQ"
        onUpdateConfig={vi.fn()}
        onStart={vi.fn()}
        onStop={vi.fn()}
        onReset={vi.fn()}
        onSaveLoop={vi.fn()}
        onClose={onClose}
      />,
    );

    const body = screen.getByTestId('looptube-body');
    const footer = screen.getByTestId('looptube-footer');
    expect(body).not.toContainElement(footer);
    expect(footer).toContainElement(screen.getByTestId('looptube-toggle-btn'));
    expect(footer).toContainElement(screen.getByTestId('looptube-save-btn'));

    const backdrop = screen.getByTestId('looptube-backdrop');
    fireEvent.pointerDown(backdrop);
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows green saved checkmark feedback for 2 seconds when save succeeds', async () => {
    vi.useFakeTimers();
    const onSaveLoop = vi.fn().mockResolvedValue(true);

    render(
      <LoopOverlay
        config={{ ...DEFAULT_LOOP_CONFIG }}
        currentRepeat={1}
        currentTime={0}
        duration={120}
        videoId="dQw4w9WgXcQ"
        onUpdateConfig={vi.fn()}
        onStart={vi.fn()}
        onStop={vi.fn()}
        onReset={vi.fn()}
        onSaveLoop={onSaveLoop}
        onClose={vi.fn()}
      />,
    );

    const saveBtn = screen.getByTestId('looptube-save-btn');
    expect(saveBtn).toHaveTextContent('Save');
    expect(saveBtn).not.toHaveClass('is-saved');
    expect(saveBtn).not.toHaveAttribute('data-saved');

    await act(async () => {
      fireEvent.click(saveBtn);
      await Promise.resolve();
    });

    expect(onSaveLoop).toHaveBeenCalledTimes(1);
    expect(saveBtn).toHaveTextContent('Saved');
    expect(saveBtn).toHaveClass('is-saved');
    expect(saveBtn).toHaveAttribute('data-saved', 'true');
    expect(saveBtn).not.toBeDisabled();

    // Still showing saved feedback just before 2 seconds
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(saveBtn).toHaveClass('is-saved');
    expect(saveBtn).toHaveTextContent('Saved');

    // Reverts after 2 seconds
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(saveBtn).not.toHaveClass('is-saved');
    expect(saveBtn).not.toHaveAttribute('data-saved');
    expect(saveBtn).toHaveTextContent('Save');
  });

  it('does not show saved feedback when save returns false', async () => {
    const onSaveLoop = vi.fn().mockResolvedValue(false);

    render(
      <LoopOverlay
        config={{ ...DEFAULT_LOOP_CONFIG }}
        currentRepeat={1}
        currentTime={0}
        duration={120}
        videoId="dQw4w9WgXcQ"
        onUpdateConfig={vi.fn()}
        onStart={vi.fn()}
        onStop={vi.fn()}
        onReset={vi.fn()}
        onSaveLoop={onSaveLoop}
        onClose={vi.fn()}
      />,
    );

    const saveBtn = screen.getByTestId('looptube-save-btn');
    await act(async () => {
      fireEvent.click(saveBtn);
      await Promise.resolve();
    });

    expect(onSaveLoop).toHaveBeenCalledTimes(1);
    expect(saveBtn).toHaveTextContent('Save');
    expect(saveBtn).not.toHaveClass('is-saved');
    expect(saveBtn).not.toHaveAttribute('data-saved');
  });

  it('does not hardcode 600s endTime when switching to Custom range before duration loads', () => {
    const onUpdateConfig = vi.fn();

    render(
      <LoopOverlay
        config={{ ...DEFAULT_LOOP_CONFIG, mode: 'full', endTime: null }}
        currentRepeat={1}
        currentTime={0}
        duration={0}
        videoId="dQw4w9WgXcQ"
        onUpdateConfig={onUpdateConfig}
        onStart={vi.fn()}
        onStop={vi.fn()}
        onReset={vi.fn()}
        onSaveLoop={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Custom range' }));
    expect(onUpdateConfig).toHaveBeenCalledWith({
      mode: 'section',
      startTime: 0,
      endTime: null,
    });
  });

  it('moves focus to Cancel on reset confirmation and restores focus to Reset when cancelled', () => {
    render(
      <LoopOverlay
        config={{ ...DEFAULT_LOOP_CONFIG }}
        currentRepeat={1}
        currentTime={0}
        duration={120}
        videoId="dQw4w9WgXcQ"
        onUpdateConfig={vi.fn()}
        onStart={vi.fn()}
        onStop={vi.fn()}
        onReset={vi.fn()}
        onSaveLoop={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const resetBtn = screen.getByRole('button', { name: 'Reset loop settings' });
    fireEvent.click(resetBtn);

    const cancelBtn = screen.getByRole('button', { name: 'Cancel' });
    expect(document.activeElement).toBe(cancelBtn);

    fireEvent.click(cancelBtn);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Reset loop settings' }));
  });
});
