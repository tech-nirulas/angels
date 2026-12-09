import { Product } from "@/interfaces/product.interface";
import { MEDIA_BASE_URL } from "@/utils/constants";

export const FALLBACK_PRODUCT_IMAGE =
  "https://placehold.co/1200x900.png?text=Delicious+Bakery";

export function resolveMediaUrl(
  pathOrUrl?: string | null,
  fallback = FALLBACK_PRODUCT_IMAGE,
): string {
  if (!pathOrUrl) return fallback;
  if (pathOrUrl.startsWith("http://") || pathOrUrl.startsWith("https://")) {
    return pathOrUrl;
  }
  const base = MEDIA_BASE_URL.endsWith("/")
    ? MEDIA_BASE_URL
    : `${MEDIA_BASE_URL}/`;
  const cleanKey = pathOrUrl.startsWith("/") ? pathOrUrl.slice(1) : pathOrUrl;
  return `${base}${cleanKey}`;
}

type ProductMediaLike = {
  mainImage?: { url?: string | null; key?: string | null } | null;
  thumbnail?: { url?: string | null; key?: string | null } | null;
};

export function getImageUrl(product?: ProductMediaLike | null): string {
  if (!product) return FALLBACK_PRODUCT_IMAGE;

  const media = product.mainImage ?? product.thumbnail;

  if (
    media?.url &&
    (media.url.startsWith("http://") || media.url.startsWith("https://"))
  ) {
    return media.url;
  }

  return resolveMediaUrl(media?.key, FALLBACK_PRODUCT_IMAGE);
}

export function getOrderItemImageUrl(
  item?: {
    product?: ProductMediaLike | null;
    productSnapshot?: { image?: string | null } | null;
  } | null,
  fallback = "https://placehold.co/80x80.png?text=🥐",
): string {
  if (item?.product?.mainImage || item?.product?.thumbnail) {
    return getImageUrl(item.product);
  }
  return resolveMediaUrl(item?.productSnapshot?.image, fallback);
}
