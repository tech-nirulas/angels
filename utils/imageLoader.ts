"use client";

import type { ImageLoaderProps } from "next/image";

const API_BASE = (
  process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000"
).replace(/\/+$/, "");

export default function imageLoader({
  src,
  width,
  quality,
}: ImageLoaderProps): string {
  if (src.startsWith("/") || src.includes("placehold.co")) {
    return src;
  }

  const isOwnMedia =
    src.startsWith("https://cdn.angelsinmykitchen.in/") ||
    src.startsWith("http://localhost:8333/") ||
    !src.startsWith("http");

  if (!isOwnMedia) {
    return src;
  }

  const params = new URLSearchParams({
    key: src,
    w: String(width),
    q: String(quality ?? 80),
  });

  return `${API_BASE}/media/optimize?${params.toString()}`;
}
