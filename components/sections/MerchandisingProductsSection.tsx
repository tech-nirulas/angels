"use client";

import ProductCard from "@/components/ui/ProductCard";
import SectionLabel from "@/components/ui/SectionLabel";
import { useAddToCartMutation } from "@/features/cart/cartApiService";
import { addToGuestCart, openCart } from "@/features/cart/cartSlice";
import getDecryptedToken from "@/helpers/decryptToken.helper";
import { Product } from "@/interfaces/product.interface";
import { useModal } from "@/lib/ModalProvider";
import { useAppDispatch } from "@/lib/store";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Grid from "@mui/material/Grid";
import Skeleton from "@mui/material/Skeleton";
import { useTheme } from "@mui/material/styles";
import dynamic from "next/dynamic";
import { useCallback } from "react";

const ProductModalDynamic = dynamic(() => import("@/components/ui/ProductModal"), {
  loading: () => null,
  ssr: false,
});

interface MerchandisingProductsSectionProps {
  label: string;
  title: string;
  subtitle: string;
  products?: Product[];
  isLoading: boolean;
  error?: unknown;
}

export default function MerchandisingProductsSection({
  label,
  title,
  subtitle,
  products,
  isLoading,
  error,
}: MerchandisingProductsSectionProps) {
  const theme = useTheme();
  const dispatch = useAppDispatch();
  const { openModal, closeModal } = useModal();
  const [addToCartMutation] = useAddToCartMutation();
  const visibleProducts = (products ?? []).slice(0, 8);

  const handleAddToCart = useCallback(
    async (event: React.MouseEvent, product: Product) => {
      event.stopPropagation();
      const token = await getDecryptedToken();

      if (token) {
        await addToCartMutation({ productId: product.id, quantity: 1 });
      } else {
        dispatch(
          addToGuestCart({
            productId: product.id,
            product: {
              id: product.id,
              name: product.name,
              slug: product.slug,
              description: product.shortDescription || "",
              basePrice: Number(product.basePrice),
              gstRate: product.gstRate,
              inStock: product.inStock,
              availability: product.variants?.length ? undefined : product.availability,
              mainImage: product.mainImage ?? product.thumbnail,
            },
          }),
        );
      }
      dispatch(openCart());
    },
    [addToCartMutation, dispatch],
  );

  const handleProductClick = useCallback(
    (product: Product) => {
      openModal({
        maxWidth: "md",
        disableContentPadding: true,
        content: (
          <ProductModalDynamic
            product={product}
            onAddToCart={handleAddToCart}
            onClose={closeModal}
          />
        ),
      });
    },
    [closeModal, handleAddToCart, openModal],
  );

  if (error) {
    console.error(`Error fetching ${title.toLowerCase()} products:`, error);
    return null;
  }
  if (!isLoading && visibleProducts.length === 0) return null;

  return (
    <Box
      component="section"
      sx={{ py: { xs: 8, md: 12 }, background: theme.palette.background.default }}
    >
      <Container maxWidth="lg">
        <SectionLabel label={label} title={title} subtitle={subtitle} />
        <Grid container spacing={3}>
          {isLoading
            ? Array.from({ length: 4 }).map((_, index) => (
                <Grid size={{ xs: 12, sm: 6, md: 3 }} key={`merchandising-skeleton-${index}`}>
                  <Skeleton
                    variant="rectangular"
                    sx={{ width: "100%", aspectRatio: "4 / 3", borderRadius: 3 }}
                  />
                  <Skeleton width="80%" sx={{ mt: 1.5 }} />
                  <Skeleton width="60%" />
                  <Skeleton width="40%" sx={{ mt: 1 }} />
                </Grid>
              ))
            : visibleProducts.map((product) => (
                <Grid size={{ xs: 12, sm: 6, md: 3 }} key={product.id}>
                  <ProductCard
                    product={product}
                    onClick={() => handleProductClick(product)}
                  />
                </Grid>
              ))}
        </Grid>
      </Container>
    </Box>
  );
}
