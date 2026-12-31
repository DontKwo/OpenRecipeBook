import { useMemo, type FC, type ReactElement } from "react";
import type { Recipe, DictionaryIngredient } from "../../domain/recipe/types";
import {
  generateCookbookHtml, generateCookbookMarkdown, generateCookbookText, type CookbookOptions
} from "../../domain/export/cookbookGenerator";
import styles from "./CookbookBuilderModal.module.css";

const htmlPreviewTitle = "HTML export preview";

interface CookbookPreviewPaneProps {
  recipes: Recipe[];
  options: CookbookOptions;
  outputFormat: "html" | "md" | "txt";
  userIngredients: DictionaryIngredient[];
}

export const CookbookPreviewPane: FC<CookbookPreviewPaneProps> = ({
  recipes, options, outputFormat, userIngredients
}): ReactElement => {
  const content = useMemo((): string => {
    if (outputFormat === "html") return generateCookbookHtml(recipes, options, userIngredients, false);
    if (outputFormat === "md") return generateCookbookMarkdown(recipes, options, userIngredients);
    return generateCookbookText(recipes, options, userIngredients);
  }, [recipes, options, outputFormat, userIngredients]);

  return outputFormat === "html"
    ? <iframe title={htmlPreviewTitle} sandbox="" className={styles.htmlPreview} srcDoc={content} />
    : <div className={styles.previewScroll}><pre className={styles.textPreview} data-format={outputFormat}>{content}</pre></div>;
};
