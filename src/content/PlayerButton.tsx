import React from "react";
import type { LoopConfig } from "../shared/types";

interface PlayerButtonProps {
  config: LoopConfig;
  configured: boolean;
  currentRepeat: number;
  overlayOpen: boolean;
  onClick: () => void;
}

export const PlayerButton: React.FC<PlayerButtonProps> = ({
  config,
  configured,
  currentRepeat,
  overlayOpen,
  onClick,
}) => {
  const isActive = config.active;

  const tooltip = isActive
    ? `LoopTube active (${config.infinite ? "∞" : `${currentRepeat}/${config.repeatCount}`}) — Click to configure`
    : "LoopTube — Loop video or A-B section (Alt+Shift+L)";

  return (
    <button
      type="button"
      className={`ytp-button lt-player-btn ${isActive ? "lt-btn-active" : ""} ${
        configured ? "lt-btn-configured" : ""
      }`}
      data-testid="looptube-player-btn"
      aria-label={tooltip}
      aria-expanded={overlayOpen}
      title={tooltip}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="m17 2 4 4-4 4" />
        <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
        <path d="m7 22-4-4 4-4" />
        <path d="M21 13v1a4 4 0 0 1-4 4H3" />
      </svg>
      {isActive && (
        <span className="lt-player-btn-pill">
          {config.infinite ? "ON" : `${currentRepeat}/${config.repeatCount}`}
        </span>
      )}
    </button>
  );
};
