"use client";

import { useGetTrendingProductsQuery } from "@/features/products/productApiService";
import MerchandisingProductsSection from "./MerchandisingProductsSection";

export default function TrendingSection() {
  const { data, isLoading, error } = useGetTrendingProductsQuery({ isActive: true });

  return (
    <MerchandisingProductsSection
      label="What’s Popular"
      title="Trending Now"
      subtitle="Discover the treats everyone is enjoying right now."
      products={data?.data}
      isLoading={isLoading}
      error={error}
    />
  );
}
