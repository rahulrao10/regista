import { useState, useEffect, useRef } from "react";
import cx from "classix";
import { Tooltip } from "@app/components/tooltip";

type TokenGroup = Record<string, string[]>;

const V2_TOKEN_GROUPS: TokenGroup = {
  "Surfaces & Neutrals": [
    "regista-canvas",
    "regista-surface",
    "regista-surface-subtle",
    "regista-surface-hover",
    "regista-border",
    "regista-border-strong",
    "regista-text",
    "regista-text-muted",
  ],
  "Workspace Rail": [
    "regista-rail-bg",
    "regista-rail-fg",
    "regista-rail-muted",
    "regista-rail-active",
    "regista-rail-border",
    "regista-rail-focus",
  ],
  "Brand & Reggie AI": [
    "regista-primary",
    "regista-primary-hover",
    "regista-primary-tint",
    "regista-on-primary",
    "regista-reggie",
    "regista-reggie-hover",
    "regista-reggie-tint",
    "regista-on-reggie",
    "regista-focus",
  ],
  "Workflow Statuses": [
    "regista-status-todo",
    "regista-status-todo-bg",
    "regista-status-in-progress",
    "regista-status-in-progress-bg",
    "regista-status-in-review",
    "regista-status-in-review-bg",
    "regista-status-done",
    "regista-status-done-bg",
    "regista-status-closed",
    "regista-status-closed-bg",
  ],
  "Feedback & Logo Accents": [
    "regista-danger",
    "regista-danger-bg",
    "regista-on-danger",
    "regista-caution",
    "regista-caution-bg",
    "regista-success",
    "regista-success-bg",
    "regista-info",
    "regista-info-bg",
    "regista-accent-teal",
    "regista-accent-coral",
    "regista-on-accent",
  ],
};

export const ColorPalettes = () => {
  return (
    <div className="sb-unstyled flex flex-col gap-6 bg-canvas p-6 font-sans text-ink">
      <div>
        <h2 className="text-section font-bold text-ink">
          Regista UI v2 Semantic Colour Tokens
        </h2>
        <p className="mt-1 text-body text-muted">
          Switch between Light and Dark in Storybook toolbar to inspect resolved token values.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {Object.entries(V2_TOKEN_GROUPS).map(([name, tokens]) => (
          <div key={name} className="rounded-lg border border-line bg-surface p-4">
            <h3 className="mb-3 text-card font-semibold text-ink">{name}</h3>
            <ColorPalette tokens={tokens} />
          </div>
        ))}
      </div>
    </div>
  );
};

const ColorPalette = ({ tokens }: { tokens: string[] }) => {
  const getColorValue = (variable: string) => {
    if (typeof document === "undefined") return "";
    const style = getComputedStyle(document.documentElement);
    return style.getPropertyValue(variable).trim();
  };

  const isLightHex = (hex: string) => {
    const clean = hex.replace("#", "");
    if (clean.length !== 6) return false;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return r * 0.299 + g * 0.587 + b * 0.114 > 145;
  };

  return (
    <div className="overflow-hidden rounded border border-line">
      {tokens.map((token, i) => {
        const cssVar = `--${token}`;
        const resolved = getColorValue(cssVar);
        const fg = isLightHex(resolved) ? "#171726" : "#F2F3F9";

        return (
          <div
            key={token}
            className={cx(
              "flex items-center justify-between px-3 py-2 text-meta font-medium",
              i > 0 && "border-t border-line/40"
            )}
            style={{ backgroundColor: `var(${cssVar})`, color: fg }}
          >
            <span>--{token}</span>
            <CopyButton colorValue={resolved || cssVar} />
          </div>
        );
      })}
    </div>
  );
};

const CopyButton = ({ colorValue }: { colorValue: string }) => {
  const [hover, setHover] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [buttonWidth, setButtonWidth] = useState(0);
  const btnRef = useRef<HTMLButtonElement>(null);

  const handleCopyClick = () => {
    if ("clipboard" in navigator) {
      navigator.clipboard
        .writeText(colorValue)
        .then(() => {
          setIsCopied(true);
          setTimeout(() => setIsCopied(false), 1500);
        })
        .catch(() => undefined);
    }
  };

  useEffect(() => {
    if (btnRef.current) {
      setButtonWidth(btnRef.current.offsetWidth);
    }
  }, []);

  return (
    <Tooltip
      title={isCopied ? "Copied!" : `Copy '${colorValue.toUpperCase()}'`}
      className="z-50"
    >
      <button
        ref={btnRef}
        type="button"
        onClick={handleCopyClick}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        className="rounded px-1.5 py-0.5 tabular-nums"
        style={{ width: buttonWidth ? `${buttonWidth}px` : "auto" }}
      >
        {hover ? "Copy" : colorValue}
      </button>
    </Tooltip>
  );
};
