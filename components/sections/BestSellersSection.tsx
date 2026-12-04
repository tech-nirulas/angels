"use client";

import { useGetBestSellerProductsQuery } from "@/features/products/productApiService";
import MerchandisingProductsSection from "./MerchandisingProductsSection";

export default function BestSellersSection() {
  const { data, isLoading, error } = useGetBestSellerProductsQuery({ isActive: true });

  return (
    <MerchandisingProductsSection
      label="Customer Favorites"
      title="Best Sellers"
      subtitle="Our most-loved bakes, chosen by Angels customers."
      products={data?.data}
      isLoading={isLoading}
      error={error}
    />
  );
}
