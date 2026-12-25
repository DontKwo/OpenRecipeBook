import type { ChangeEvent, FC, ReactElement } from "react";
import { SUPPORTED_LOCALES, t, type SupportedLocale } from "../../i18n/strings";
import { DEFAULT_ACCENT_HEX } from "../../styles/palette";
import { Button } from "../../ui/Button";
import styles from "./SettingsView.module.css";

interface SettingsAppearanceSectionProps {
  theme: string;
  accent: string;
  customColor: string;
  onThemeChange: (mode: string) => void;
  onAccentChange: (nextAccent: string) => void;
  onCustomColorChange: (hex: string) => void;
  locale: SupportedLocale;
  onLocaleChange?: (locale: SupportedLocale) => void;
}

export const SettingsAppearanceSection: FC<SettingsAppearanceSectionProps> = ({
  theme,
  accent,
  customColor,
  onThemeChange,
  onAccentChange,
  onCustomColorChange,
  locale,
  onLocaleChange
}): ReactElement => (
  <section className={styles.section}>
    <h2 className={styles.sectionTitle}>Appearance</h2>
    <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
      {["system", "light", "dark"].map((mode) => (
        <Button key={mode} type="button" variant={theme === mode ? "primary" : "secondary"} size="sm" data-testid="settings.theme_btn" data-theme-id={mode} onClick={(): void => onThemeChange(mode)}>
          {mode.charAt(0).toUpperCase() + mode.slice(1)}
        </Button>
      ))}
    </div>

    <div style={{ marginTop: "var(--space-3)" }}>
      <span style={{ display: "block", fontSize: "0.8125rem", fontWeight: 600, color: "var(--muted)", marginBottom: "var(--space-2)" }}>
        Accent Color
      </span>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)", alignItems: "center" }}>
        {[
          { id: "sage", label: "Sage" },
          { id: "terracotta", label: "Terracotta" },
          { id: "slate", label: "Slate" },
          { id: "berry", label: "Berry" },
          { id: "ochre", label: "Ochre" }
        ].map((item) => (
          <Button key={item.id} type="button" variant={accent === item.id ? "primary" : "secondary"} size="sm" data-testid="settings.accent_btn" data-accent-id={item.id} onClick={(): void => onAccentChange(item.id)}>
            {item.label}
          </Button>
        ))}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginTop: "var(--space-3)" }}>
        <span style={{ fontSize: "0.8125rem", color: "var(--muted)" }}>Custom Color:</span>
        <input
          type="color"
          data-testid="settings.custom_color_input"
          value={customColor}
          aria-label="Custom color picker wheel"
          onChange={(colorEvent: ChangeEvent<HTMLInputElement>): void => {
            onCustomColorChange(colorEvent.target.value);
            onAccentChange(colorEvent.target.value);
          }}
          style={{ width: 32, height: 32, border: "none", borderRadius: "var(--radius-sm)", cursor: "pointer", background: "transparent", padding: 0 }}
        />
        <input
          type="text"
          data-testid="settings.custom_hex_input"
          value={customColor}
          aria-label="Custom hex color code"
          onChange={(textEvent: ChangeEvent<HTMLInputElement>): void => {
            const nextHexColor = textEvent.target.value;
            onCustomColorChange(nextHexColor);
            if (/^#[0-9a-fA-F]{6}$/.test(nextHexColor)) onAccentChange(nextHexColor);
          }}
          placeholder={DEFAULT_ACCENT_HEX}
          style={{
            width: 85,
            padding: "var(--px-4) var(--px-8)",
            borderRadius: "var(--radius-sm)",
            border: "var(--px-1) solid var(--border)",
            background: "var(--surface)",
            color: "var(--text)",
            fontFamily: "var(--font-mono)",
            fontSize: "0.8125rem"
          }}
        />
      </div>

      {onLocaleChange && (
        <div style={{ marginTop: "var(--space-3)" }}>
          <span style={{ display: "block", fontSize: "0.8125rem", fontWeight: 600, color: "var(--muted)", marginBottom: "var(--space-2)" }}>
            {t("settings_language", locale)}
          </span>
          <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
            {SUPPORTED_LOCALES.map((entry) => (
              <Button
                key={entry.id}
                type="button"
                variant={locale === entry.id ? "primary" : "secondary"}
                size="sm"
                data-testid="settings.locale_btn"
                data-locale-id={entry.id}
                onClick={(): void => onLocaleChange(entry.id)}
              >
                {entry.label}
              </Button>
            ))}
          </div>
          <p className={styles.sectionText} style={{ marginTop: "var(--space-2)" }}>
            {t("settings_language_help", locale)}
          </p>
        </div>
      )}
    </div>
  </section>
);
