import type { ChangeEvent, FC, ReactElement } from "react";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import styles from "./RecipeEditor.module.css";

interface EditorImportModalsProps {
  showDiscardConfirm: boolean;
  onConfirmDiscard: () => void;
  onCancelDiscard: () => void;
  showUrlModal: boolean;
  importUrl: string;
  isFetchingUrl: boolean;
  urlError: string | null;
  pastedHtmlSource: string;
  onChangeImportUrl: (value: string) => void;
  onFetchUrl: () => void;
  onChangePastedHtml: (value: string) => void;
  onParsePastedHtml: () => void;
  onCloseUrlModal: () => void;
  showPasteModal: boolean;
  pastedBlob: string;
  onChangePastedBlob: (value: string) => void;
  onApplyPasteAll: () => void;
  onClosePasteModal: () => void;
}

export const EditorImportModals: FC<EditorImportModalsProps> = ({
  showDiscardConfirm,
  onConfirmDiscard,
  onCancelDiscard,
  showUrlModal,
  importUrl,
  isFetchingUrl,
  urlError,
  pastedHtmlSource,
  onChangeImportUrl,
  onFetchUrl,
  onChangePastedHtml,
  onParsePastedHtml,
  onCloseUrlModal,
  showPasteModal,
  pastedBlob,
  onChangePastedBlob,
  onApplyPasteAll,
  onClosePasteModal
}): ReactElement => (
  <>
    <ConfirmDialog
      isOpen={showDiscardConfirm}
      title="Discard changes?"
      message="You have unsaved changes. Leaving now will discard your edits."
      confirmLabel="Discard"
      cancelLabel="Keep Editing"
      isDanger={true}
      onConfirm={onConfirmDiscard}
      onCancel={onCancelDiscard}
    />

    <Dialog isOpen={showUrlModal} title="Import Recipe from URL" onClose={onCloseUrlModal}>
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
        <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.875rem" }}>
          Paste a recipe webpage URL to extract ingredients and directions automatically.
        </p>
        <div style={{ display: "flex", gap: "var(--px-8)" }}>
          <input
            type="url"
            data-testid="editor.import_url_input"
            aria-label="Recipe URL to import"
            className={styles.input}
            placeholder="https://example.com/recipe" // noqa: 26
            value={importUrl}
            onChange={(e: ChangeEvent<HTMLInputElement>): void => onChangeImportUrl(e.target.value)}
            disabled={isFetchingUrl}
            style={{ flex: 1 }}
          />
          <Button
            type="button"
            variant="primary"
            data-testid="editor.fetch_url_btn"
            onClick={onFetchUrl}
            disabled={isFetchingUrl || !importUrl.trim()}
          >
            {isFetchingUrl ? "Fetching..." : "Fetch"}
          </Button>
        </div>
        {urlError && <div style={{ color: "var(--danger)", fontSize: "0.875rem" }}>{urlError}</div>}
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--px-8)" }}>
          <span style={{ fontSize: "0.8125rem", color: "var(--muted)" }}>
            Or paste recipe data copied from the page
          </span>
          <textarea
            rows={6}
            data-testid="editor.pasted_html_textarea"
            aria-label="Copied recipe text or HTML source"
            className={styles.stepTextarea}
            placeholder="Paste copied recipe text (Ingredients + Directions) or page HTML source..."
            value={pastedHtmlSource}
            onChange={(e: ChangeEvent<HTMLTextAreaElement>): void => onChangePastedHtml(e.target.value)}
          />
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              data-testid="editor.parse_pasted_html_btn"
              onClick={onParsePastedHtml}
              disabled={!pastedHtmlSource.trim()}
            >
              Parse Pasted Recipe
            </Button>
          </div>
        </div>
      </div>
    </Dialog>

    <Dialog isOpen={showPasteModal} title="Paste Recipe Text" onClose={onClosePasteModal}>
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
        <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.875rem" }}>
          Paste recipe text from a website, document, or email. Ingredients and directions will be separated automatically.
        </p>
        <textarea
          rows={10}
          data-testid="editor.pasted_text_textarea"
          aria-label="Plain recipe text to parse"
          className={styles.stepTextarea}
          placeholder={[
            "Ingredients:",
            "2 cups flour",
            "1 cup milk",
            "",
            "Directions:",
            "Mix and bake at 350F for 20 minutes."
          ].join("\n")}
          value={pastedBlob}
          onChange={(e: ChangeEvent<HTMLTextAreaElement>): void => onChangePastedBlob(e.target.value)}
        />
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--px-8)" }}>
          <Button
            type="button"
            variant="secondary"
            data-testid="editor.paste_cancel_btn"
            onClick={onClosePasteModal}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            data-testid="editor.paste_apply_btn"
            className="ui-pulse-confirm"
            onClick={onApplyPasteAll}
            disabled={!pastedBlob.trim()}
          >
            Parse & Apply
          </Button>
        </div>
      </div>
    </Dialog>
  </>
);
