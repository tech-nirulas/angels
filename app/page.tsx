
import CategoriesSection from "@/components/sections/CategoriesSection";
import FeaturedSection from "@/components/sections/FeaturedSection";
import HeroSection from "@/components/sections/HeroSection";
import MenuSection from "@/components/sections/MenuSection";
import OrderSection from "@/components/sections/OrderSection";
import TrendingSection from "@/components/sections/TrendingSection";
import BestSellersSection from "@/components/sections/BestSellersSection";

export default function Home() {
  return (
    <main>
      <HeroSection />
      <CategoriesSection />
      <MenuSection />
      <FeaturedSection />
      <TrendingSection />
      <BestSellersSection />
      {/* <StorySection /> */}
      {/* <TestimonialsSection /> */}
      <OrderSection />
    </main>
  );
}
