"use client";

import { canPurchase } from "@/utils/scheduledDelivery";

import AddToCartButton from "@/components/ui/AddToCart";
import DietaryBadge from "@/components/common/DietaryBadge";
import { Product } from "@/interfaces/product.interface";
import { getImageUrl, FALLBACK_PRODUCT_IMAGE } from "@/utils/imageUtils";
import { taxInclusive, formatCurrency } from "@/utils/pricing";
import { IMAGE_SLOTS } from "@/utils/imageSpec";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import CardActions from "@mui/material/CardActions";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Rating from "@mui/material/Rating";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import Image from "next/image";
import { useMemo, useState, useEffect } from "react";

const CARD_SPEC = IMAGE_SLOTS.productCard;

interface ProductCardProps {
  product: Product;
  onClick?: () => void;
  onAddToCart?: (e: React.MouseEvent, product: Product) => void;
}

export default function ProductCard({ product, onClick }: ProductCardProps) {
  const theme = useTheme();

  // Display prices are tax-inclusive (see utils/pricing.ts); pre-tax stays in the DB/API.
  const basePrice = taxInclusive(Number(product.basePrice), product.gstRate);
  const discountedPrice = (product as any).discountedPrice
    ? taxInclusive(Number((product as any).discountedPrice), product.gstRate)
    : basePrice;
  const hasDiscount = discountedPrice < basePrice;
  const discountPct =
    (product as any).discountPct ||
    (hasDiscount
      ? Math.round(((basePrice - discountedPrice) / basePrice) * 100)
      : null);

  const imageUrl = getImageUrl(product);
  const [imgSrc, setImgSrc] = useState(imageUrl);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgSrc(getImageUrl(product));
    setImgError(false);
  }, [product]);

  const purchasableVariants = product.variants?.filter(canPurchase) ?? [];
  const isOutOfStock = product.variants?.length ? !purchasableVariants.length : !canPurchase(product);
  const preorderItems = product.variants?.length ? purchasableVariants : [product];
  const preorderOnly = preorderItems.length > 0 && preorderItems.every((item) => item.availability?.preorderOnly);
  const leadDays = Math.min(...preorderItems.map((item) => item.availability?.leadDays ?? 2));

  const hasVariants = Boolean(product.variants && product.variants.length > 0);
  const minVariantPrice = useMemo(() => {
    if (!hasVariants) return null;
    const inStock = product.variants!.filter((v) => v.inStock);
    const pool = inStock.length > 0 ? inStock : product.variants!;
    return Math.min(...pool.map((v) => Number(v.price)));
  }, [hasVariants, product.variants]);

  const displayMinPrice =
    minVariantPrice !== null ? taxInclusive(minVariantPrice, product.gstRate) : null;

  return (
    <Card
      sx={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        borderRadius: 3,
        overflow: "hidden",
        transition: "all 0.3s ease",
        cursor: "pointer",
        "&:hover": {
          transform: "translateY(-6px)",
          boxShadow: "0 12px 32px rgba(0,0,0,0.12)",
        },
      }}
    >
      {/*
        CardActionArea renders a real <button>, so the whole card is reachable
        by keyboard and announced as a button — no role/tabIndex/aria needed.
        It wraps only the media + content: AddToCartButton lives in CardActions
        below and must stay a separate, independently focusable control.
      */}
      <CardActionArea
        onClick={onClick}
        sx={{
          display: "flex",
          flexDirection: "column",
          alignItems: "stretch",
          justifyContent: "flex-start",
          height: "100%",
          // Keyboard focus needs a visible indicator: the card is a real
          // <button> now, so it must look focused (WCAG 2.4.7). Keyboard only,
          // so it does not fire on mouse click.
          "&.Mui-focused": {
            outline: `3px solid ${theme.palette.primary.main}`,
            outlineOffset: "2px",
          },
        }}
      >
      {/*
        Media Box — fixed 4:3 ratio rather than a fixed pixel height. A fixed
        height with a fluid grid width made the rendered ratio swing from
        1.33:1 to 2.84:1 across breakpoints, so the same image was cropped
        differently on every screen and no single upload ratio could be specified.
      */}
      <Box
        sx={{
          position: "relative",
          width: "100%",
          aspectRatio: "4 / 3",
          overflow: "hidden",
          bgcolor: theme.palette.background.accent,
          flexShrink: 0,
          "&:hover img": { transform: "scale(1.05)" },
        }}
      >
        {!imgError ? (
          <Image
            src={imgSrc}
            alt={product.name}
            fill
            sizes={CARD_SPEC.sizes}
            quality={CARD_SPEC.quality}
            onError={() => {
              if (imgSrc !== FALLBACK_PRODUCT_IMAGE) {
                setImgSrc(FALLBACK_PRODUCT_IMAGE);
              } else {
                setImgError(true);
              }
            }}
            style={{
              objectFit: "cover",
              objectPosition: "center",
              transition: "transform 0.5s ease",
            }}
          />
        ) : (
          <Box
            sx={{
              width: "100%",
              height: "100%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 0.5,
              p: 2,
            }}
          >
            <Typography variant="h4">🥐</Typography>
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ fontWeight: 600, textAlign: "center" }}
            >
              Image not available
            </Typography>
          </Box>
        )}

        {/* Top-left Badges */}
        <Box
          sx={{
            position: "absolute",
            top: 10,
            left: 10,
            display: "flex",
            flexDirection: "column",
            gap: 0.5,
            zIndex: 2,
          }}
        >
          {hasDiscount && (
            <Chip
              label={
                discountPct
                  ? `${discountPct}% OFF`
                  : `SAVE ₹${(basePrice - discountedPrice).toFixed(0)}`
              }
              size="small"
              color="error"
              sx={{
                fontWeight: 800,
                fontSize: "0.68rem",
                borderRadius: 1.5,
                boxShadow: "0 2px 8px rgba(0,0,0,0.25)",
              }}
            />
          )}
          {product.bestSeller && (
            <Chip
              label="Best Seller"
              size="small"
              sx={{
                bgcolor: theme.palette.warning.main,
                color: "white",
                fontWeight: 700,
                fontSize: "0.62rem",
                height: 20,
              }}
            />
          )}
          {product.trending && (
            <Chip
              label="Trending"
              size="small"
              sx={{
                bgcolor: theme.palette.secondary.main,
                color: "white",
                fontWeight: 700,
                fontSize: "0.62rem",
                height: 20,
              }}
            />
          )}
          {product.recommended && (
            <Chip
              label="Recommended"
              size="small"
              sx={{
                bgcolor: "#7C3AED",
                color: "white",
                fontWeight: 700,
                fontSize: "0.62rem",
                height: 20,
              }}
            />
          )}
          {product.featured && (
            <Chip
              label="Featured"
              size="small"
              sx={{
                bgcolor: theme.palette.primary.main,
                color: "white",
                fontWeight: 700,
                fontSize: "0.62rem",
                height: 20,
              }}
            />
          )}
          {product.newArrival && (
            <Chip
              label="New"
              size="small"
              sx={{
                bgcolor: theme.palette.info.main,
                color: "white",
                fontWeight: 700,
                fontSize: "0.62rem",
                height: 20,
              }}
            />
          )}
          {product.isSeasonal && (
            <Chip
              label="Seasonal"
              size="small"
              sx={{
                bgcolor: theme.palette.success.main,
                color: "white",
                fontWeight: 700,
                fontSize: "0.62rem",
                height: 20,
              }}
            />
          )}
        </Box>

        {preorderOnly && !isOutOfStock && (
          <Chip size="small" label={`Preorder only · ${leadDays}+ days`}
            sx={{ position: "absolute", bottom: 12, left: 12, zIndex: 1, bgcolor: "background.paper" }} />
        )}
        {isOutOfStock && (
          <Box
            sx={{
              position: "absolute",
              inset: 0,
              background: "rgba(0,0,0,0.6)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 3,
            }}
          >
            <Chip label="Out of Stock" sx={{ background: "white", fontWeight: 700 }} />
          </Box>
        )}
      </Box>

      {/* Content */}
      <CardContent sx={{ flexGrow: 1, p: 2, pb: 1 }}>
        {product.category?.name && (
          <Typography
            variant="caption"
            sx={{
              color: theme.palette.text.disabled,
              fontSize: "0.65rem",
              textTransform: "uppercase",
              letterSpacing: 0.5,
              display: "block",
              mb: 0.5,
            }}
          >
            {product.category.name}
          </Typography>
        )}

        <Box sx={{ display: "flex", alignItems: "flex-start", gap: 0.75, mb: 0.5 }}>
          <DietaryBadge
            dietaryTags={product.dietaryTags}
            allergenInfo={product.allergenInfo}
            size="small"
            sx={{ mt: "2.5px" }}
          />
          <Typography
            variant="h6"
            sx={{
              fontFamily: "var(--font-body)",
              fontWeight: 700,
              fontSize: "1rem",
              lineHeight: 1.3,
              flex: 1,
              wordBreak: "break-word",
            }}
          >
            {product.name}
          </Typography>
        </Box>

        <Typography
          variant="body2"
          sx={{
            color: theme.palette.text.secondary,
            mb: 1.5,
            fontSize: "0.75rem",
            lineHeight: 1.4,
            minHeight: "2.2rem",
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {product.shortDescription || product.description}
        </Typography>

        {Number(product.rating) > 0 && (
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mb: 1.5 }}>
            <Rating value={Number(product.rating)} precision={0.1} size="small" readOnly />
            <Typography variant="caption" sx={{ color: theme.palette.text.secondary, fontSize: "0.7rem" }}>
              ({product.totalReviews})
            </Typography>
          </Box>
        )}

        {/* Price Row */}
        <Box sx={{ display: "flex", alignItems: "baseline", gap: 1 }}>
          <Typography
            sx={{
              fontFamily: "var(--font-body)",
              fontSize: "1.1rem",
              fontWeight: 800,
              color: theme.palette.primary.main,
            }}
          >
            {hasVariants && displayMinPrice !== null
              ? `From ${formatCurrency(displayMinPrice)}`
              : formatCurrency(discountedPrice)}
          </Typography>
          {!hasVariants && hasDiscount && (
            <Typography
              sx={{
                fontSize: "0.85rem",
                color: "text.disabled",
                textDecoration: "line-through",
                fontWeight: 500,
              }}
            >
              {formatCurrency(basePrice)}
            </Typography>
          )}
          {product.baseUnit && !hasVariants && (
            <Typography variant="caption" sx={{ color: theme.palette.text.disabled, fontSize: "0.65rem" }}>
              / {product.baseUnit.toLowerCase()}
            </Typography>
          )}
        </Box>
      </CardContent>
      </CardActionArea>

      <CardActions sx={{ p: 2, pt: 0 }}>
        <AddToCartButton item={product} onCustomise={onClick} />
      </CardActions>
    </Card>
  );
}
