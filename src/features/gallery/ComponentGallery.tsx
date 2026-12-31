import { useState, type FC, type ReactElement } from "react";
import {
  PlusIcon,
  HeartIcon,
  StarIcon
} from "../../ui/icons";
import { Button } from "../../ui/Button";
import { getCoursePlaceholder } from "../../domain/recipe/placeholders";
import { GALLERY_ICON_INK } from "../../styles/palette";

export const ComponentGallery: FC = (): ReactElement => {
  const [rating, setRating] = useState<number>(4);
  const [isFavorite, setIsFavorite] = useState<boolean>(true);
  const [multiplier, setMultiplier] = useState<number>(2);

  return (
    <div style={{ maxWidth: "var(--px-1000)", margin: "0 auto", padding: "var(--space-6)" }}>
      <header style={{ marginBottom: "var(--space-8)", borderBottom: "var(--px-1) solid var(--border)", paddingBottom: "var(--space-4)" }}>
        <h1 style={{ fontFamily: "var(--font-serif)", fontSize: "2.5rem", marginBottom: "var(--space-2)" }}>
          Design System & Component Gallery
        </h1>
        <p style={{ color: "var(--muted)" }}>
          Internal design gallery for reviewing tokens, typography, controls, and illustrations.
        </p>
      </header>

      {/* Typography */}
      <section style={{ marginBottom: "var(--space-8)" }}>
        <h2 style={{ fontSize: "1.25rem", marginBottom: "var(--space-4)", color: "var(--accent)" }}>
          Typography & Numeral Formatting
        </h2>
        <div style={{ background: "var(--surface)", padding: "var(--space-6)", borderRadius: "var(--radius-md)", border: "var(--px-1) solid var(--border)" }}>
          <h1 style={{ fontFamily: "var(--font-serif)", fontSize: "2.25rem", marginBottom: "var(--space-2)" }}>
            Classic Buttermilk Pancakes
          </h1>
          <h2 style={{ fontFamily: "var(--font-serif)", fontSize: "1.5rem", marginBottom: "var(--space-2)" }}>
            Section Heading: Step 1. Prepare Batter
          </h2>
          <p style={{ marginBottom: "var(--space-3)", color: "var(--text)", maxWidth: "65ch" }}>
            Body text with generous line height and optimal reading measure. Fluffy, golden pancakes made from scratch with fresh buttermilk and melted butter.
          </p>
          <div style={{ fontFamily: "var(--font-mono)", fontSize: "1.1rem", fontVariantNumeric: "tabular-nums" }}>
            Tabular quantities: 2 1/4 cups flour · 1 tbsp sugar · 375 g butter
          </div>
        </div>
      </section>

      {/* Buttons & Presets */}
      <section style={{ marginBottom: "var(--space-8)" }}>
        <h2 style={{ fontSize: "1.25rem", marginBottom: "var(--space-4)", color: "var(--accent)" }}>
          Buttons & Multiplier Chips
        </h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)", alignItems: "center", marginBottom: "var(--space-4)" }}>
          <button
            type="button"
            data-testid="gallery.new_recipe_btn"
            style={{
              background: "var(--accent)",
              color: "var(--accent-contrast)",
              border: "none",
              padding: "var(--px-10) var(--px-20)",
              borderRadius: "var(--radius-full)",
              fontWeight: 600,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "var(--px-8)"
            }}
          >
            <PlusIcon width={16} height={16} /> New Recipe
          </button>

          <button
            type="button"
            data-testid="gallery.secondary_btn"
            style={{
              background: "var(--surface)",
              color: "var(--text)",
              border: "var(--px-1) solid var(--border)",
              padding: "var(--px-10) var(--px-20)",
              borderRadius: "var(--radius-full)",
              fontWeight: 500,
              cursor: "pointer"
            }}
          >
            Secondary Action
          </button>

          <button
            type="button"
            data-testid="gallery.favorite_btn"
            onClick={() => setIsFavorite(!isFavorite)}
            style={{
              background: "var(--surface)",
              color: isFavorite ? "var(--danger)" : "var(--muted)",
              border: "var(--px-1) solid var(--border)",
              width: "var(--px-44)",
              height: "var(--px-44)",
              borderRadius: "var(--radius-full)",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer"
            }}
            aria-label="Toggle favorite"
          >
            <HeartIcon fill={isFavorite ? "currentColor" : "none"} width={20} height={20} />
          </button>

          <Button type="button" variant="outline" size="sm" data-testid="ui.button">
            Outline Action
          </Button>
        </div>

        {/* Multiplier chips */}
        <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "center" }}>
          <span style={{ fontSize: "0.9rem", color: "var(--muted)", marginRight: "var(--space-2)" }}>Scale:</span>
          {[0.5, 1, 2, 3].map((val) => (
            <button
              key={val}
              type="button"
              data-testid="gallery.multiplier_btn"
              onClick={() => setMultiplier(val)}
              style={{
                background: multiplier === val ? "var(--accent)" : "var(--surface)",
                color: multiplier === val ? "var(--accent-contrast)" : "var(--text)",
                border: "var(--px-1) solid " + (multiplier === val ? "var(--accent)" : "var(--border)"),
                padding: "var(--px-6) var(--px-14)",
                borderRadius: "var(--radius-full)",
                fontSize: "0.9rem",
                fontWeight: 600,
                cursor: "pointer"
              }}
            >
              {val === 0.5 ? "1/2×" : `${val}×`}
            </button>
          ))}
        </div>
      </section>

      {/* Interactive Rating */}
      <section style={{ marginBottom: "var(--space-8)" }}>
        <h2 style={{ fontSize: "1.25rem", marginBottom: "var(--space-4)", color: "var(--accent)" }}>
          Star Rating Component
        </h2>
        <div style={{ display: "flex", gap: "var(--px-4)" }}>
          {[1, 2, 3, 4, 5].map((starIndex) => (
            <button
              key={starIndex}
              type="button"
              data-testid="gallery.star_btn"
              onClick={() => setRating(starIndex)}
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                padding: "var(--px-4)",
                color: starIndex <= rating ? "var(--hex-e17055)" : "var(--border)"
              }}
              aria-label={`${starIndex} stars`}
            >
              <StarIcon fill={starIndex <= rating ? "currentColor" : "none"} width={26} height={26} />
            </button>
          ))}
          <span style={{ marginLeft: "var(--px-8)", alignSelf: "center", color: "var(--muted)", fontSize: "0.95rem" }}>
            {rating} of 5 stars
          </span>
        </div>
      </section>

      {/* Generated Course Placeholder Art */}
      <section style={{ marginBottom: "var(--space-8)" }}>
        <h2 style={{ fontSize: "1.25rem", marginBottom: "var(--space-4)", color: "var(--accent)" }}>
          Course Placeholder Art (No Stock Photography)
        </h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(var(--px-180), 1fr))", gap: "var(--space-4)" }}>
          {["Breakfast", "Dessert", "Drink", "Soup", "Pasta", "Dinner"].map((courseName) => {
            const placeholder = getCoursePlaceholder(courseName);
            return (
              <div
                key={courseName}
                style={{
                  borderRadius: "var(--radius-md)",
                  overflow: "hidden",
                  border: "var(--px-1) solid var(--border)",
                  background: "var(--surface)"
                }}
              >
                <div
                  style={{
                    height: "var(--px-120)",
                    background: placeholder.gradient,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "var(--muted)"
                  }}
                >
                  <img
                    src={`data:image/svg+xml;utf8,${encodeURIComponent(
                      placeholder.svgContent
                        .replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ') // noqa: 26
                        .replace(/currentColor/g, GALLERY_ICON_INK)
                    )}`}
                    alt={`${courseName} illustration`}
                    style={{ width: "var(--px-64)", height: "var(--px-64)", opacity: 0.75 }}
                  />
                </div>
                <div style={{ padding: "var(--space-2) var(--space-3)", textAlign: "center", fontWeight: 600 }}>
                  {courseName}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
