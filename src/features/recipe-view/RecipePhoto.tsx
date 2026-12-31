import { useState, type ReactElement } from "react";
import { resolvePhotoUrl } from "../../domain/recipe/photoPipeline";
import { Button, IconButton } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { CameraIcon, ChevronLeft, ChevronRight } from "../../ui/icons";
import styles from "./RecipeView.module.css";

export function RecipePhoto({ photoIds, title }: { photoIds: string[]; title: string }): ReactElement | null {
  const [failedUrls, setFailedUrls] = useState<string[]>([]);
  const [activeUrl, setActiveUrl] = useState<string | null>(null);
  const urls = [...new Set(photoIds.map(resolvePhotoUrl))]
    .filter((url): url is string => Boolean(url && !failedUrls.includes(url)));
  const cover = urls[0];
  const current = activeUrl && urls.includes(activeUrl) ? activeUrl : cover;
  if (!cover) return null;
  const index = urls.indexOf(current);
  const markFailed = (url: string): void => setFailedUrls((previous): string[] => [...previous, url]);

  return (
    <figure className={styles.hero}>
      <img
        src={cover}
        alt={title}
        referrerPolicy="no-referrer"
        className={styles.heroImage}
        onError={(): void => markFailed(cover)}
      />
      <Button
        type="button"
        data-testid="recipe_view.open_photo_btn"
        variant="secondary"
        size="sm"
        className={styles.heroPhotoButton}
        icon={<CameraIcon width={16} height={16} />}
        onClick={(): void => setActiveUrl(cover)}
      >
        {urls.length > 1 ? `View photos (${urls.length})` : "View photo"}
      </Button>
      {activeUrl && current && (
        <Dialog isOpen title={title} maxWidth="min(90vw, var(--px-900))" onClose={(): void => setActiveUrl(null)}
          footer={urls.length > 1 && (
            <div className={styles.photoControls}>
              <IconButton icon={<ChevronLeft />} aria-label="Previous photo" disabled={index === 0}
                onClick={(): void => setActiveUrl(urls[index - 1])} />
              <span aria-live="polite">{index + 1} of {urls.length}</span>
              <IconButton icon={<ChevronRight />} aria-label="Next photo" disabled={index === urls.length - 1}
                onClick={(): void => setActiveUrl(urls[index + 1])} />
            </div>
          )}
        >
          <img src={current} alt={title} referrerPolicy="no-referrer" className={styles.galleryImage}
            onError={(): void => markFailed(current)} />
        </Dialog>
      )}
    </figure>
  );
}
