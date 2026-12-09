// app/cart/page.tsx
"use client";

import DeliveryCoverageNotice, { deliveryPincodePattern } from "@/components/ui/DeliveryCoverageNotice";
import AvailableCouponsDrawer from "@/components/ui/AvailableCouponsDrawer";
import LoginModal from "@/components/ui/LoginModal";
import { useGetAddressesQuery, useGetDeliveryCoverageQuery } from "@/features/address/addressApiService";
import { addressesPathFor } from "@/helpers/safeRedirect.helper";
import {
  cartApiService,
  useClearCartMutation,
  useGetCartQuery,
  useMergeCartMutation,
  useRemoveFromCartMutation,
  useUpdateCartQuantityMutation,
} from "@/features/cart/cartApiService";
import {
  applyPromo,
  clearGuestCart,
  removeFromGuestCart,
  removePromo,
  updatePromoDiscount,
  selectAppliedPromo,
  selectGuestCartItems,
  updateGuestQuantity,
} from "@/features/cart/cartSlice";
import { useValidateOfferCodeMutation } from "@/features/offer/offerApiService";
import { useCreateOrderMutation, usePreviewOrderMutation, useVerifyPaymentMutation, useGetScheduledAvailabilityQuery, useAbandonScheduledCheckoutMutation } from "@/features/order/orderApiService";
import type { CheckoutPaymentMethod } from "@/features/order/orderEndpoints";
import { productApiService } from "@/features/products/productApiService";
import { Address } from "@/interfaces/address.interface";
import type { Product } from "@/interfaces/product.interface";
import { useAppDispatch, useAppSelector } from "@/lib/store";
import { getImageUrl } from "@/utils/imageUtils";
import { calculateSafePromoSaving, decidePromoRevalidation } from "@/utils/cartPromo";
import { taxInclusive, gstFromInclusive, detectDeliveryWindow, formatCurrency } from "@/utils/pricing";
import { canPurchase, formatScheduledDate } from "@/utils/scheduledDelivery";
import MenuItem from "@mui/material/MenuItem";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import BusinessOutlinedIcon from "@mui/icons-material/BusinessOutlined";
import LocalOfferIcon from "@mui/icons-material/LocalOffer";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import HomeOutlinedIcon from "@mui/icons-material/HomeOutlined";
import LocalShippingOutlinedIcon from "@mui/icons-material/LocalShippingOutlined";
import LocationOnOutlinedIcon from "@mui/icons-material/LocationOnOutlined";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import ShoppingBagOutlinedIcon from "@mui/icons-material/ShoppingBagOutlined";
import SpaOutlinedIcon from "@mui/icons-material/SpaOutlined";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Container from "@mui/material/Container";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Divider from "@mui/material/Divider";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Radio from "@mui/material/Radio";
import Snackbar from "@mui/material/Snackbar";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha, useTheme } from "@mui/material/styles";
import { AnimatePresence, motion } from "framer-motion";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

// sessionStorage key for the current pay attempt's idempotency key. Scoped to
// the tab so it survives a refresh but not a new browsing session.
const IDEMPOTENCY_KEY = "aimk_checkout_idempotency_key";

// ── Helpers ───────────────────────────────────────────────────────────────────
function effectivePrice(
  price: number,
  discount?: number | null,
  discountedPrice?: number,
  hasVariant: boolean = false
) {
  if (!hasVariant && discountedPrice !== undefined && discountedPrice < price) return discountedPrice;
  if (discount && discount > 0) return Math.round(price * (1 - discount / 100) * 100) / 100;
  return price;
}

function AddressTypeIcon({ type }: { type: string }) {
  if (type === "HOME") return <HomeOutlinedIcon fontSize="small" />;
  if (type === "WORK") return <BusinessOutlinedIcon fontSize="small" />;
  return <LocationOnOutlinedIcon fontSize="small" />;
}

// ── QuantityStepper ───────────────────────────────────────────────────────────
function QuantityStepper({
  value,
  onDecrement,
  onIncrement,
  disabled,
}: {
  value: number;
  onDecrement: () => void;
  onIncrement: () => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        border: `1.5px solid ${theme.palette.divider}`,
        borderRadius: "10px",
        overflow: "hidden",
        width: "fit-content",
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <IconButton
      aria-label="Decrease quantity"
        size="small"
        onClick={onDecrement}
        disabled={disabled}
        sx={{
          borderRadius: 0,
          width: 32,
          height: 32,
          "&:hover": { background: alpha(theme.palette.primary.main, 0.08) },
        }}
      >
        <Typography sx={{ fontWeight: 700, fontSize: "1.1rem", lineHeight: 1 }}>−</Typography>
      </IconButton>
      <Typography
        sx={{ width: 36, textAlign: "center", fontWeight: 600, fontSize: "0.9rem", userSelect: "none" }}
      >
        {value}
      </Typography>
      <IconButton aria-label="Increase quantity"
        size="small"
        onClick={onIncrement}
        disabled={disabled}
        sx={{
          borderRadius: 0,
          width: 32,
          height: 32,
          "&:hover": { background: alpha(theme.palette.primary.main, 0.08) },
        }}
      >
        <Typography sx={{ fontWeight: 700, fontSize: "1.1rem", lineHeight: 1 }}>+</Typography>
      </IconButton>
    </Box>
  );
}

// ── Address selector card ────────────────────────────────────────────────────
function AddressCard({
  address,
  selected,
  onSelect,
}: {
  address: Address;
  selected: boolean;
  onSelect: () => void;
}) {
  const theme = useTheme();
  return (
    <Paper
      component="label"
      onClick={onSelect}
      elevation={0}
      sx={{
        p: 2,
        borderRadius: 2.5,
        border: `2px solid ${selected ? theme.palette.primary.main : theme.palette.divider}`,
        cursor: "pointer",
        background: selected ? alpha(theme.palette.primary.main, 0.04) : "white",
        transition: "all 0.2s ease",
        "&:hover": { borderColor: theme.palette.primary.main },
        "&:focus-within": { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: 2 },
      }}
    >
      {/* Visually hidden native radio — gives the address row real radio
          semantics (arrow-key selection, announcement) with no ARIA needed. */}
      <Radio
        checked={selected}
        onChange={onSelect}
        sx={{ position: "absolute", opacity: 0, pointerEvents: "none" }}
        slotProps={{ input: { "aria-label": `Deliver to ${address.label || address.addressType}` } }}
      />
      <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1.5 }}>
        <Box
          sx={{
            mt: 0.25,
            width: 32,
            height: 32,
            borderRadius: "50%",
            bgcolor: alpha(theme.palette.primary.main, 0.1),
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: theme.palette.primary.main,
            flexShrink: 0,
          }}
        >
          <AddressTypeIcon type={address.addressType} />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.25 }}>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>
              {address.label}
            </Typography>
            {address.isDefault && (
              <Chip
                label="Default"
                size="small"
                sx={{ height: 18, fontSize: "0.6rem", fontWeight: 700, bgcolor: theme.palette.primary.main, color: "white" }}
              />
            )}
          </Box>
          <Typography variant="caption" sx={{ color: theme.palette.text.secondary, lineHeight: 1.5, display: "block" }}>
            {address.line1}{address.line2 ? `, ${address.line2}` : ""}
            <br />
            {address.city}, {address.state} — {address.postcode}
          </Typography>
          <Typography variant="caption" sx={{ color: theme.palette.text.disabled }}>
            {address.recipientName} · {address.phone}
          </Typography>
        </Box>
        {selected && (
          <CheckCircleIcon sx={{ color: theme.palette.primary.main, flexShrink: 0 }} />
        )}
      </Box>
    </Paper>
  );
}

// ── Delivery Confirmation Modal ───────────────────────────────────────────────
function DeliveryConfirmModal({
  open,
  onClose,
  onConfirm,
  addresses,
  selectedAddressId,
  onSelectAddress,
  paymentMethod,
  paymentMethods,
  paymentNotice,
  onSelectPaymentMethod,
  orderTotal,
  isPlacingOrder,
  timing,
  nowCoverageError,
  coverageNotice,
  scheduled,
  canPay,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  addresses: Address[];
  selectedAddressId: string | null;
  onSelectAddress: (id: string) => void;
  paymentMethod?: CheckoutPaymentMethod;
  paymentMethods: CheckoutPaymentMethod[];
  paymentNotice?: React.ReactNode;
  onSelectPaymentMethod: (method: CheckoutPaymentMethod) => void;
  orderTotal: number;
  isPlacingOrder: boolean;
  timing?: React.ReactNode;
  nowCoverageError?: string;
  coverageNotice?: React.ReactNode;
  scheduled: boolean;
  canPay: boolean;
}) {
  const theme = useTheme();
  const router = useRouter();

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      slotProps={{ paper: { sx: { borderRadius: 3 } } }}
    >
      <DialogTitle
        sx={{
          fontFamily: "var(--font-display)",
          fontWeight: 700,
          pb: 1,
          borderBottom: `1px solid ${theme.palette.divider}`,
        }}
      >
        Confirm Order & Payment Method
      </DialogTitle>

      <DialogContent sx={{ pt: 2.5 }}>
        {addresses.length === 0 ? (
          <Box sx={{ textAlign: "center", py: 3 }}>
            <LocationOnOutlinedIcon
              sx={{ fontSize: "3rem", color: theme.palette.text.disabled, mb: 1 }}
            />
            <Typography variant="body1" sx={{ fontWeight: 600, mb: 1 }}>
              No saved addresses
            </Typography>
            <Typography variant="body2" sx={{ color: theme.palette.text.secondary, mb: 2 }}>
              Add a delivery address to continue
            </Typography>
            <Button
              variant="contained"
              startIcon={<EditOutlinedIcon />}
              onClick={() => router.push(addressesPathFor("/cart"))}
              sx={{ borderRadius: 2, textTransform: "none" }}
            >
              Add Address
            </Button>
          </Box>
        ) : (
          <>
            <Typography variant="body2" sx={{ color: theme.palette.text.secondary, mb: 2 }}>
              Select where you want your order delivered:
            </Typography>

            <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5, mb: 2.5 }}>
              {addresses.map((addr) => (
                <AddressCard
                  key={addr.id}
                  address={addr}
                  selected={selectedAddressId === addr.id}
                  onSelect={() => onSelectAddress(addr.id)}
                />
              ))}
            </Box>

            <Button
              size="small"
              startIcon={<EditOutlinedIcon fontSize="small" />}
              onClick={() => router.push(addressesPathFor("/cart"))}
              sx={{ textTransform: "none", color: theme.palette.primary.main, mb: 1 }}
            >
              Manage addresses
            </Button>

            <Divider sx={{ my: 2 }} />

            {coverageNotice}
            {nowCoverageError && <Alert severity="error" sx={{ mb: 2 }}>{nowCoverageError}</Alert>}
            {timing}

            {/* Payment Method Selection */}
            {paymentNotice}
            {paymentMethods.length > 0 && (
              <Typography variant="body2" sx={{ color: theme.palette.text.secondary, mb: 1, fontWeight: 700 }}>
                {scheduled ? "Pay online to confirm your date" : "Payment method"}
              </Typography>
            )}
            <Grid container spacing={1.5} sx={{ mb: 2.5 }}>
              {paymentMethods.includes("RAZORPAY") && <Grid size={{ xs: paymentMethods.length === 1 ? 12 : 6 }}>
                <Paper
                  component="label"
                  onClick={() => onSelectPaymentMethod("RAZORPAY")}
                  sx={{
                    display: "block",
                    position: "relative",
                    height: "100%",
                    p: 1.5,
                    borderRadius: 2,
                    border: `2px solid ${paymentMethod === "RAZORPAY" ? theme.palette.primary.main : theme.palette.divider}`,
                    cursor: "pointer",
                    bgcolor: paymentMethod === "RAZORPAY" ? alpha(theme.palette.primary.main, 0.04) : "#FFF",
                    textAlign: "center",
                    transition: "all 0.2s ease",
                    // Visible ring for keyboard users, matching the border cue
                    // sighted users already get.
                    "&:focus-within": { borderColor: theme.palette.primary.main, outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: 2 },
                  }}
                >
                  {/* Visually hidden native radio: keyboard/AT support for free. */}
                  <Radio
                    value="RAZORPAY"
                    checked={paymentMethod === "RAZORPAY"}
                    onChange={() => onSelectPaymentMethod("RAZORPAY")}
                    sx={{ position: "absolute", opacity: 0, pointerEvents: "none" }}
                    slotProps={{ input: { "aria-label": "Online Payment" } }}
                  />
                  <Typography variant="body2" sx={{ fontWeight: 800, color: paymentMethod === "RAZORPAY" ? theme.palette.primary.main : "#334155" }}>
                    💳 Online Payment
                  </Typography>
                  <Typography variant="caption" sx={{ color: theme.palette.text.secondary, display: "block" }}>
                    UPI, Cards, Netbanking
                  </Typography>
                </Paper>
              </Grid>}
              {paymentMethods.includes("COD") && <Grid size={{ xs: paymentMethods.length === 1 ? 12 : 6 }}>
                <Paper
                  component="label"
                  onClick={() => onSelectPaymentMethod("COD")}
                  sx={{
                    display: "block",
                    position: "relative",
                    height: "100%",
                    p: 1.5,
                    borderRadius: 2,
                    border: `2px solid ${paymentMethod === "COD" ? theme.palette.primary.main : theme.palette.divider}`,
                    cursor: "pointer",
                    bgcolor: paymentMethod === "COD" ? alpha(theme.palette.primary.main, 0.04) : "#FFF",
                    textAlign: "center",
                    transition: "all 0.2s ease",
                    "&:focus-within": { borderColor: theme.palette.primary.main, outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: 2 },
                  }}
                >
                  <Radio
                    value="COD"
                    checked={paymentMethod === "COD"}
                    onChange={() => onSelectPaymentMethod("COD")}
                    sx={{ position: "absolute", opacity: 0, pointerEvents: "none" }}
                    slotProps={{ input: { "aria-label": "Cash on Delivery" } }}
                  />
                  <Typography variant="body2" sx={{ fontWeight: 800, color: paymentMethod === "COD" ? theme.palette.primary.main : "#334155" }}>
                    💵 Cash on Delivery
                  </Typography>
                  <Typography variant="caption" sx={{ color: theme.palette.text.secondary, display: "block" }}>
                    Pay cash upon delivery
                  </Typography>
                </Paper>
              </Grid>}
            </Grid>

            {/* Order total summary */}
            <Box
              sx={{
                p: 2,
                borderRadius: 2,
                bgcolor: alpha(theme.palette.primary.main, 0.04),
                border: `1px solid ${alpha(theme.palette.primary.main, 0.12)}`,
              }}
            >
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <Typography variant="body2" sx={{ color: theme.palette.text.secondary }}>
                  Order total
                </Typography>
                <Typography
                  variant="h6"
                  sx={{
                    fontFamily: "var(--font-body)",
                    fontWeight: 800,
                    color: theme.palette.primary.main,
                  }}
                >
                  {formatCurrency(orderTotal)}
                </Typography>
              </Box>
              {paymentMethod && <Typography
                variant="caption"
                sx={{ color: theme.palette.text.disabled, display: "block", mt: 0.5 }}
              >
                {paymentMethod === "COD" ? `Pay ${formatCurrency(orderTotal)} in cash upon delivery` : "You will be redirected to Razorpay to complete payment"}
              </Typography>}
            </Box>
          </>
        )}
      </DialogContent>

      {addresses.length > 0 && (
        <DialogActions
          sx={{ p: 2.5, borderTop: `1px solid ${theme.palette.divider}`, gap: 1 }}
        >
          <Button
            onClick={onClose}
            variant="outlined"
            sx={{ borderRadius: 2, textTransform: "none" }}
          >
            Cancel
          </Button>
          <Button
            onClick={onConfirm}
            variant="contained"
            disabled={!selectedAddressId || isPlacingOrder || !canPay}
            sx={{ borderRadius: 2, textTransform: "none", minWidth: 140 }}
          >
            {isPlacingOrder ? (
              <CircularProgress size={18} sx={{ color: "white" }} />
            ) : (
              paymentMethod === "RAZORPAY" ? `Pay ${formatCurrency(orderTotal)}` : "Place order"
            )}
          </Button>
        </DialogActions>
      )}
    </Dialog>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function CartPage() {
  const theme = useTheme();
  const router = useRouter();
  const dispatch = useAppDispatch();

  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const guestItems = useAppSelector(selectGuestCartItems);

  const {
    data: serverItems,
    isLoading: serverCartLoading,
  } = useGetCartQuery(undefined, { skip: !isAuthenticated, refetchOnMountOrArgChange: true });

  const [updateQuantityMutation] = useUpdateCartQuantityMutation();
  const [removeItemMutation] = useRemoveFromCartMutation();
  const [clearCartMutation] = useClearCartMutation();
  const [mergeCartMutation] = useMergeCartMutation();

  // Addresses
  const { data: addressesData } = useGetAddressesQuery(undefined, {
    skip: !isAuthenticated,
  });
  const addresses = addressesData?.data ?? [];
  const defaultAddress = addresses.find((a) => a.isDefault) ?? addresses[0] ?? null;

  const [guestCatalogue, setGuestCatalogue] = useState<Record<string, Product>>({});
  const guestProductsWithoutAvailability = isAuthenticated ? "" : [...new Set(
    guestItems.filter((item) => !item.availability).map((item) => item.productId),
  )].sort().join(",");

  // Older guest carts may have been saved before purchase availability was included.
  useEffect(() => {
    if (!guestProductsWithoutAvailability) return;
    let cancelled = false;
    const requests = guestProductsWithoutAvailability.split(",").map((id) =>
      dispatch(productApiService.endpoints.getProduct.initiate({ id }, { subscribe: false })).unwrap(),
    );
    void Promise.allSettled(requests).then((results) => {
      if (cancelled) return;
      const products = results.flatMap((result) =>
        result.status === "fulfilled" && result.value.data ? [[result.value.data.id, result.value.data] as const] : [],
      );
      if (products.length) setGuestCatalogue((catalogue) => ({ ...catalogue, ...Object.fromEntries(products) }));
    });
    return () => { cancelled = true; };
  }, [dispatch, guestProductsWithoutAvailability]);

  const normalizedItems = isAuthenticated ? serverItems?.data || [] : guestItems.map((item) => {
    const product = guestCatalogue[item.productId];
    if (item.availability || !product) return item;
    const variants = product.variants ?? [];
    const variant = item.variantId
      ? variants.find((option) => option.id === item.variantId)
      : variants.find((option) => option.isDefault && canPurchase(option)) ?? variants.find(canPurchase);
    return { ...item, availability: variants.length || item.variantId ? variant?.availability : product.availability };
  });
  // `cartTotalIncl` (below) is the single source of truth for cart value —
  // tax-inclusive. Do not reintroduce a parallel pre-tax total here; the
  // backend re-prices authoritatively at preview/create time anyway.

  const [mounted, setMounted] = useState(false);
  const [promoCode, setPromoCode] = useState("");
  const [promoError, setPromoError] = useState(false);
  const [couponsDrawerOpen, setCouponsDrawerOpen] = useState(false);
  const [snackOpen, setSnackOpen] = useState(false);
  const [snackMsg, setSnackMsg] = useState("");
  const [snackSeverity, setSnackSeverity] = useState<"info" | "success" | "error">("info");

  const showSnack = useCallback((msg: string, severity: "info" | "success" | "error" = "info") => {
    setSnackMsg(msg);
    setSnackSeverity(severity);
    setSnackOpen(true);
  }, []);
  const [removedName, setRemovedName] = useState("");
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [deliveryModalOpen, setDeliveryModalOpen] = useState(false);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [wantsLater, setWantsLater] = useState(false);
  const [deliveryDate, setDeliveryDate] = useState("");
  const [quoteRevision, setQuoteRevision] = useState(0);
  const [scheduleError, setScheduleError] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [preferredPaymentMethod, setPreferredPaymentMethod] = useState<CheckoutPaymentMethod>("RAZORPAY");
  const [nowCoverageError, setNowCoverageError] = useState<{ quoteKey: string; message: string } | null>(null);
  const [abandonSchedule] = useAbandonScheduledCheckoutMutation();
  const { currentData: availabilityResponse, isFetching: loadingDates, isError: availabilityFailed, refetch: refreshDates } =
    useGetScheduledAvailabilityQuery(selectedAddressId, {
      skip: !isAuthenticated,
      refetchOnMountOrArgChange: true,
      pollingInterval: deliveryModalOpen ? 30_000 : 0,
    });
  const availability = availabilityResponse?.data;
  const paymentMode = availability?.paymentMode;
  const schedulingPaused = paymentMode === "COD_ONLY";
  const requiresLater = Boolean(availability?.requiresLater.length ||
    normalizedItems.some((item) => item.availability?.preorderOnly));
  const scheduled = wantsLater || requiresLater;

  useEffect(() => {
    const saved = sessionStorage.getItem("aimk_scheduled_delivery_date");
    if (saved) {
      setDeliveryDate(saved);
      setWantsLater(true);
    }
  }, []);

  const [updatingProductId, setUpdatingProductId] = useState<string | null>(null);
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);
  // sessionStorage is the single source of truth for the attempt's key: it
  // survives a rerender, a modal reopen, a payment retry and a full page
  // refresh, so a reload after paying but before the redirect cannot mint a
  // second key and create a second order. Cleared only on confirmation.
  const takeIdempotencyKey = useCallback(() => {
    const existing = sessionStorage.getItem(IDEMPOTENCY_KEY);
    if (existing) return existing;
    const fresh = crypto.randomUUID();
    sessionStorage.setItem(IDEMPOTENCY_KEY, fresh);
    return fresh;
  }, []);

  // Guards a double click that lands before React re-renders the disabled
  // button — the ref is read synchronously, the state is not.
  const placingRef = useRef(false);

  const finishPlacingOrder = useCallback((confirmed: boolean) => {
    placingRef.current = false;
    setIsPlacingOrder(false);
    if (confirmed) {
      sessionStorage.removeItem(IDEMPOTENCY_KEY);
      sessionStorage.removeItem("aimk_scheduled_checkout");
      sessionStorage.removeItem("aimk_scheduled_delivery_date");
    }
  }, []);

  const appliedPromo = useAppSelector(selectAppliedPromo);

  const [createOrder] = useCreateOrderMutation();
  const [previewOrder] = usePreviewOrderMutation();
  const [verifyPayment] = useVerifyPaymentMutation();
  const [validateOfferCode, { isLoading: isValidatingPromo }] = useValidateOfferCodeMutation();

  // Fingerprint of cart line items to trigger revalidation only when items/quantities change
  const cartSignature = normalizedItems
    .map((i) => `${i.id || i.configurationHash || i.productId}:${i.quantity}:${i.currentPrice}`)
    .sort()
    .join("|");

  useEffect(() => {
    if (isAuthenticated) void refreshDates();
  }, [cartSignature, isAuthenticated, refreshDates]);

  useEffect(() => {
    if (deliveryModalOpen && isAuthenticated) void refreshDates();
  }, [deliveryModalOpen, isAuthenticated, refreshDates]);

  const quoteKey = [selectedAddressId, scheduled ? deliveryDate : "now", cartSignature, appliedPromo?.code, paymentMode, quoteRevision].join("|");
  const held = availability?.activeHold;
  const activeHold = scheduled && held?.date === deliveryDate &&
    (held.promoCode || null) === (appliedPromo?.code || null) ? held : undefined;
  const validDate = Boolean(deliveryDate && availability?.dates.includes(deliveryDate));
  const paymentMethods: CheckoutPaymentMethod[] = [];
  if (scheduled) {
    if (activeHold || (paymentMode && !schedulingPaused)) paymentMethods.push("RAZORPAY");
  } else if (paymentMode) {
    if (paymentMode !== "COD_ONLY") paymentMethods.push("RAZORPAY");
    if (paymentMode !== "ONLINE_ONLY") paymentMethods.push("COD");
  }
  const paymentMethod = paymentMethods.includes(preferredPaymentMethod)
    ? preferredPaymentMethod : paymentMethods[0];

  const selectedPincode = addresses.find((address) => address.id === selectedAddressId)?.postcode.trim() ?? "";
  const { currentData: checkedPincode, isFetching: checkingPincode, isError: coverageCheckFailed } =
    useGetDeliveryCoverageQuery(selectedPincode, {
      skip: !deliveryModalOpen || !deliveryPincodePattern.test(selectedPincode),
      refetchOnMountOrArgChange: true,
    });
  const deliveryCoverage = checkedPincode?.data;
  const coverageBlocked = deliveryCoverage?.status === "unavailable" && !activeHold;


  // Revalidate applied promo code when cart contents change or cart becomes empty
  useEffect(() => {
    if (!appliedPromo || scheduled) return;

    if (normalizedItems.length === 0) {
      dispatch(removePromo());
      return;
    }

    let cancelled = false;

    validateOfferCode({
      code: appliedPromo.code,
      cartItems: normalizedItems.map((item) => ({
        productId: item.productId,
        categoryId: (item.product as any)?.categoryId,
        quantity: item.quantity,
        unitPrice: item.currentPrice,
      })),
    })
      .unwrap()
      .then((res) => {
        if (cancelled) return;
        const d = res?.data ?? res;
        const decision = decidePromoRevalidation(appliedPromo, normalizedItems.length, d);
        if (decision.action === "UPDATE" && typeof decision.newDiscountAmount === "number") {
          dispatch(updatePromoDiscount(decision.newDiscountAmount));
        } else if (decision.action === "REMOVE") {
          dispatch(removePromo());
          if (decision.reason) {
            showSnack(decision.reason, "error");
          }
        }
      })
      .catch((err) => {
        if (cancelled) return;
        const msg =
          err?.data?.message ??
          err?.message ??
          `Coupon '${appliedPromo.code}' removed as cart no longer meets offer requirements`;
        dispatch(removePromo());
        showSnack(msg, "error");
      });

    return () => {
      cancelled = true;
    };
  }, [cartSignature, appliedPromo?.code, dispatch, validateOfferCode, scheduled]);

  // Free-delivery threshold and per-window fees mirror the backend
  // delivery-fee rules (admin-editable). The server's preview is authoritative;
  // these constants only power the local fallback estimate and progress bar.
  const SHIPPING_THRESHOLD = 250;
  const STANDARD_SHIPPING_COST = 49;
  const WINDOW_SHIPPING_COST = 99; // early_morning / midnight, all-inclusive of 18% service charge
  // The window is NOT user-selectable: derived from the current IST clock
  // (same rule as the backend, which is authoritative). `serverTotals.window`
  // overrides the local guess once the preview responds.
  const localWindow = scheduled ? "standard" : detectDeliveryWindow();

  useEffect(() => { setMounted(true); }, []);

  // Seed the selection once, and never override a choice the user has already
  // made. `defaultAddress` is a fresh object on every refetch, so depending on
  // its identity alone silently reset the selection back to the default
  // whenever the Address list refetched mid-checkout.
  const [userPickedAddress, setUserPickedAddress] = useState(false);
  useEffect(() => {
    if (defaultAddress && !userPickedAddress) {
      setSelectedAddressId(defaultAddress.id);
    }
  }, [defaultAddress, userPickedAddress]);

  useEffect(() => {
    if (isAuthenticated && guestItems.length > 0) {
      mergeCartMutation({
        items: guestItems.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          variantId: i.variantId,
          modifierOptionIds: i.selectedModifiers ? i.selectedModifiers.map((m) => m.optionId) : undefined,
          configurationHash: i.configurationHash,
          selectedVariant: i.selectedVariant,
          selectedModifiers: i.selectedModifiers,
          itemNotes: i.itemNotes,
          snapshotPrice: i.currentPrice,
        })),
      })
        .unwrap()
        // Only clear the guest cart once the server has actually taken the
        // items. RTK Query resolves with { error } rather than rejecting, so an
        // unguarded .then() wiped the cart on every failed merge.
        .then(() => dispatch(clearGuestCart()))
        .catch(() => {
          // Keep guestItems: the server cart does not have them, so dropping
          // them here would lose the user's basket.
        });
    }
  }, [isAuthenticated]);

  // The amount charged is decided by the backend from the persisted cart, its
  // own delivery-fee rules and GST. This local arithmetic was a second,
  // disagreeing source of truth (it used a flat SHIPPING_COST and no GST), so
  // the total shown in the dialog could differ from the total captured. Ask the
  // server; until it answers, keep the local estimate so the button has a value.
  const [serverTotals, setServerTotals] = useState<{
    grandTotal: number;
    deliveryFee: number;
    gstAmount: number | null;
    subtotal: number | null;
    window: string | null;
    quoteKey: string;
    promoDiscount: number;
  } | null>(null);

  // Invalidate cached serverTotals when cartSignature changes so local estimatedTotal displays immediately
  useEffect(() => {
    setServerTotals(null);
  }, [cartSignature]);

  useEffect(() => {
    if (activeHold || !isAuthenticated || !selectedAddressId || normalizedItems.length === 0 || (scheduled && !validDate)) {
      setServerTotals(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      previewOrder({
        deliveryAddressId: selectedAddressId,
        promoCode: appliedPromo?.code,
        orderType: "delivery",
        storefront: "angels",
        ...(scheduled ? { scheduledDeliveryDate: deliveryDate } : {}),
      })
        .unwrap()
        .then((res) => {
          if (cancelled) return;
          const d = res?.data ?? res;
          setNowCoverageError(null);
          // If server preview indicates promo is invalid, drop it
          if (Array.isArray(d?.issues)) {
            const promoIssue = d.issues.find((issue: any) => issue.type === "PROMOTION_ERROR");
            if (promoIssue && appliedPromo) {
              dispatch(removePromo());
              showSnack(promoIssue.issue || `Coupon '${appliedPromo.code}' is no longer valid`, "error");
            }
          }
          if (typeof d?.grandTotal === "number") {
            setServerTotals({
              grandTotal: d.grandTotal,
              deliveryFee: Number(d.deliveryFee ?? 0),
              gstAmount: typeof d?.gstAmount === "number" ? d.gstAmount : null,
              subtotal: typeof d?.subtotal === "number" ? d.subtotal : null,
              window: typeof d?.deliveryWindow === "string" ? d.deliveryWindow : null,
              quoteKey,
              promoDiscount: Number(d.promoDiscount ?? 0),
            });
          }
        })
        // A preview failure must never block checkout: createOrder recomputes
        // authoritatively, so fall back to the local estimate.
        .catch((err: any) => {
          if (!cancelled) {
            setServerTotals(null);
            if (scheduled) setScheduleError(err?.data?.message || "Could not confirm this delivery date");
            if (!scheduled && err?.data?.code === "DELIVERY_PINCODE_UNSUPPORTED") {
              setNowCoverageError({ quoteKey, message: err.data.message });
            }
            if (
              err?.data?.type === "PROMOTION_ERROR" ||
              (err?.data?.message && typeof err.data.message === "string" && err.data.message.toLowerCase().includes("promo"))
            ) {
              dispatch(removePromo());
              showSnack(err?.data?.message ?? `Coupon '${appliedPromo?.code}' removed`, "error");
            }
          }
        });
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isAuthenticated, selectedAddressId, appliedPromo?.code, previewOrder, normalizedItems.length, quoteKey, scheduled, validDate, deliveryDate, dispatch, showSnack, activeHold]);

  // Local estimates work on tax-inclusive amounts (what the customer pays).
  // The checkout payload itself keeps sending pre-tax `currentPrice` — the
  // backend converts, so converting here would double-charge the tax.
  const inclusiveItems = normalizedItems.map((i) => {
    const hasVariant = Boolean(i.variantId || i.selectedVariant);
    const preTaxUnit = effectivePrice(
      Number(i.currentPrice),
      i.currentDiscount ? Number(i.currentDiscount) : null,
      i.product?.discountedPrice,
      hasVariant
    );
    const gstRate = (i.product as { gstRate?: string | number } | undefined)?.gstRate;
    const incUnit = taxInclusive(preTaxUnit, gstRate);
    const line = Math.round(incUnit * i.quantity * 100) / 100;
    return { line, gst: gstFromInclusive(line, gstRate) };
  });
  const cartTotalIncl = inclusiveItems.reduce((s, x) => s + x.line, 0);
  const gstEstimate = Math.round(inclusiveItems.reduce((s, x) => s + x.gst, 0) * 100) / 100;

  const quotedTotals = activeHold ?? (serverTotals?.quoteKey === quoteKey ? serverTotals : null);
  const activeWindow = (serverTotals?.quoteKey === quoteKey ? serverTotals.window : null) ?? localWindow;
  const estimatedShipping =
    activeWindow === "standard"
      ? cartTotalIncl >= SHIPPING_THRESHOLD
        ? 0
        : STANDARD_SHIPPING_COST
      : WINDOW_SHIPPING_COST;
  const promoSaving = calculateSafePromoSaving(appliedPromo, cartTotalIncl);
  const estimatedTotal = Math.max(0, cartTotalIncl - promoSaving + estimatedShipping);
  const shipping = quotedTotals?.deliveryFee ?? estimatedShipping;
  const orderTotal = quotedTotals?.grandTotal ?? estimatedTotal;
  const activeNowError = !scheduled && nowCoverageError?.quoteKey === quoteKey ? nowCoverageError.message : undefined;
  const canPay = Boolean(paymentMethod) && !availabilityFailed && !loadingDates && !coverageBlocked && (scheduled
    ? Boolean(validDate && (activeHold || serverTotals?.quoteKey === quoteKey))
    : !activeNowError);
  const chooseTiming = (later: boolean) => {
    setWantsLater(later);
    setScheduleError("");
    setPaymentError("");
    if (!later) {
      setDeliveryDate("");
      sessionStorage.removeItem("aimk_scheduled_delivery_date");
      if (sessionStorage.getItem("aimk_scheduled_checkout") || held) {
        const key = held?.idempotencyKey ?? sessionStorage.getItem(IDEMPOTENCY_KEY);
        sessionStorage.removeItem("aimk_scheduled_checkout");
        sessionStorage.removeItem(IDEMPOTENCY_KEY);
        if (key) void abandonSchedule(key);
      }
    }
  };
  const shippingProgress = Math.min((cartTotalIncl / SHIPPING_THRESHOLD) * 100, 100);
  const remaining = Math.max(SHIPPING_THRESHOLD - cartTotalIncl, 0);

  const handleCheckout = () => {
    if (!isAuthenticated) {
      setLoginModalOpen(true);
    } else {
      setQuoteRevision((revision) => revision + 1);
      setDeliveryModalOpen(true);
    }
  };

  // ── Razorpay / COD payment flow ──────────────────────────────────────────
  const handleConfirmAndPay = async () => {
    if (!selectedAddressId || !canPay || !paymentMethod) return;
    // Synchronous re-entrancy guard. The disabled prop covers the common case,
    // but two clicks in the same tick both read the old `isPlacingOrder`.
    if (placingRef.current) return;
    placingRef.current = true;
    setIsPlacingOrder(true);
    setPaymentError("");

    // One key per "pay" attempt, reused across a double click, a retry after a
    // timeout, a modal reopen and a full page refresh, so the backend returns
    // the original order instead of creating a second one. Cleared only once
    // the order is actually confirmed.
    if (scheduled) {
      const attempt = [selectedAddressId, deliveryDate, cartSignature, appliedPromo?.code, orderTotal].join("|");
      if (sessionStorage.getItem("aimk_scheduled_checkout") !== attempt) {
        sessionStorage.removeItem(IDEMPOTENCY_KEY);
        sessionStorage.setItem("aimk_scheduled_checkout", attempt);
      }
    }
    const key = activeHold?.idempotencyKey ?? takeIdempotencyKey();
    if (activeHold) sessionStorage.setItem(IDEMPOTENCY_KEY, key);

    try {
      // 1. Create order on backend
      const res = await createOrder({
        orderType: "delivery",
        deliveryAddressId: selectedAddressId,
        storefront: "angels",
        promoCode: appliedPromo ? appliedPromo.code : undefined,
        paymentMethod,
        idempotencyKey: key,
        ...(scheduled ? { scheduledDeliveryDate: deliveryDate, expectedTotalPaise: Math.round(orderTotal * 100) } : {}),
        // No deliveryWindow — the backend derives it from the IST clock.
      }).unwrap();

      const resultData = res.data || res;

      if (resultData.alreadyConfirmed) {
        dispatch(cartApiService.util.invalidateTags(["Cart"]));
        finishPlacingOrder(true);
        router.push(`/orders/${resultData.order.id}`);
        return;
      }

      // Handle Cash on Delivery
      if ((!scheduled && paymentMethod === "COD") || resultData.isCod) {
        dispatch(cartApiService.util.invalidateTags(["Cart"]));
        finishPlacingOrder(true);
        setDeliveryModalOpen(false);
        showSnack("Order placed successfully with Cash on Delivery! Redirecting...", "success");
        const orderId = resultData.order?.id || resultData.id;
        setTimeout(() => router.push(`/orders/${orderId}`), 1500);
        return;
      }

      // 2. Open Razorpay checkout for online payment
      const { razorpayOrderId, amount, currency, keyId, order } = resultData;

      // 2. Open Razorpay checkout
      const selectedAddress = addresses.find((a) => a.id === selectedAddressId);
      const options = {
        key: keyId,
        amount,
        currency,
        name: "Angels in My Kitchen",
        description: `Order #${order.orderNumber}`,
        order_id: razorpayOrderId,
        prefill: {
          name: selectedAddress?.recipientName ?? "",
          contact: selectedAddress?.phone ?? "",
        },
        theme: { color: "#A03A5A" },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          // 3. Verify on backend. The money is already captured at this point,
          // so a verification failure must NOT be reported as success — tell
          // the user it failed and leave the order page reachable so they can
          // retry rather than silently losing the confirmation.
          try {
            await verifyPayment({
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            }).unwrap();
          } catch (error) {
            if (scheduled) {
              finishPlacingOrder(false);
              const code = (error as { data?: { code?: string } }).data?.code;
              showSnack(code === "SCHEDULE_REFUND" ? "This booking expired. Your payment will be refunded." : "We are checking your payment. See My Orders for updates.", "info");
              router.push(`/orders/${order.id}`);
              return;
            }
            // The key is deliberately KEPT: the order may already exist, so a
            // retry must replay it rather than create a second one. Only the
            // button is released.
            finishPlacingOrder(false);
            showSnack(
              "Payment received but we couldn't confirm it. If money was deducted it will be refunded automatically.",
              "error"
            );
            return;
          }

          // Verification confirmed — safe to discard the key so a genuinely
          // new order later starts fresh.
          finishPlacingOrder(true);
          setDeliveryModalOpen(false);
          showSnack("Payment successful! Redirecting to your order...", "success");
          setTimeout(() => router.push(`/orders/${order.id}`), 1500);
        },
        modal: {
          // Dismissal is not a failure of the order — the backend already has a
          // pending order for this key, and the cart is still intact because it
          // is consumed on capture, not on creation. Releasing the button lets
          // the user reopen checkout against the SAME order.
          ondismiss: () => finishPlacingOrder(false),
        },
      };

      // @ts-ignore — Razorpay loaded via script tag
      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", () => {
        showSnack("Payment failed. Please try again.", "error");
        finishPlacingOrder(false);
      });
      rzp.open();
      setDeliveryModalOpen(false);
    } catch (err) {
      // A 409 means this key already produced an order with a different address
      // or payment method — the user changed their mind after a failed payment.
      // That attempt is finished, so the key is stale: drop it, otherwise every
      // retry replays the same conflict and the customer is stuck for good.
      const failure = err as { status?: number; data?: { code?: string; message?: string } };
      const status = failure?.status;
      if (failure.data?.code === "CHECKOUT_PAYMENT_MODE_CHANGED") {
        setPaymentError(failure.data.message || "Review the available payment methods and confirm again.");
        void refreshDates();
        finishPlacingOrder(false);
        return;
      }
      if (failure.data?.code === "DELIVERY_PINCODE_UNSUPPORTED") {
        const message = failure.data.message || "This pincode is outside the delivery area.";
        if (scheduled) {
          setScheduleError(message);
          void refreshDates();
        } else {
          setNowCoverageError({ quoteKey, message });
        }
        setDeliveryModalOpen(true);
        finishPlacingOrder(false);
        return;
      }
      if (scheduled || failure.data?.code === "PREORDER_REQUIRED") {
        if (["SCHEDULE_EXPIRED", "SCHEDULE_RETRY", "SCHEDULE_REFUND"].includes(failure.data?.code ?? "")) {
          sessionStorage.removeItem(IDEMPOTENCY_KEY);
        }
        setScheduleError(failure.data?.message || "We couldn't start checkout. Please try again.");
        setQuoteRevision((value) => value + 1);
        setDeliveryModalOpen(true);
        void refreshDates();
        finishPlacingOrder(false);
        return;
      }
      if (status === 409) {
        sessionStorage.removeItem(IDEMPOTENCY_KEY);
        showSnack(
          "Your previous attempt used a different address or payment method. Please confirm the details and pay again.",
          "error"
        );
        finishPlacingOrder(false);
        return;
      }
      showSnack("Something went wrong. Please try again.", "error");
      finishPlacingOrder(false);
    }
  };

  const handleUpdateQuantity = useCallback(
    async (item: any, newQuantity: number) => {
      const lineIdentifier = item.id || item.configurationHash || item.productId;
      setUpdatingProductId(lineIdentifier);
      if (isAuthenticated) {
        if (newQuantity <= 0) await removeItemMutation(lineIdentifier);
        else await updateQuantityMutation({ itemIdentifier: lineIdentifier, quantity: newQuantity });
      } else {
        dispatch(updateGuestQuantity({ itemIdentifier: lineIdentifier, quantity: newQuantity }));
      }
      setUpdatingProductId(null);
    },
    [dispatch, isAuthenticated, updateQuantityMutation, removeItemMutation]
  );

  const handleRemove = useCallback(
    async (item: any, productName: string) => {
      const lineIdentifier = item.id || item.configurationHash || item.productId;
      setUpdatingProductId(lineIdentifier);
      if (isAuthenticated) await removeItemMutation(lineIdentifier);
      else dispatch(removeFromGuestCart(lineIdentifier));
      setRemovedName(productName);
      showSnack(`${productName} removed`, "info");
      setUpdatingProductId(null);
    },
    [dispatch, isAuthenticated, removeItemMutation]
  );

  const handleClearCart = useCallback(async () => {
    if (isAuthenticated) await clearCartMutation();
    else dispatch(clearGuestCart());
    dispatch(removePromo());
  }, [dispatch, isAuthenticated, clearCartMutation]);

  const handleApplyPromo = async () => {
    if (!promoCode.trim()) return;
    setPromoError(false);
    try {
      const res = await validateOfferCode({
        code: promoCode,
        scheduledDelivery: scheduled,
        cartItems: normalizedItems.map((item) => ({
          productId: item.productId,
          categoryId: item.product?.category?.id,
          quantity: item.quantity,
          unitPrice: item.currentPrice,
        })),
      }).unwrap();

      if (res?.data) {
        dispatch(
          applyPromo({
            code: res.data.code,
            discountAmount: res.data.discountAmount,
            offerId: res.data.offerId,
            title: res.data.title,
          })
        );
        showSnack(`Coupon '${res.data.code}' applied! Saved ₹${res.data.discountAmount}`, "success");
        setPromoCode("");
      }
    } catch (err: any) {
      setPromoError(true);
      const msg = err?.data?.message ?? "Invalid or ineligible promo code";
      showSnack(msg, "error");
    }
  };

  const isPageLoading = !mounted || (isAuthenticated && serverCartLoading);

  if (isPageLoading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", height: "60vh" }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <>
      <main>
        {/* ── Hero strip ── */}
        <Box
          sx={{
            background: `linear-gradient(135deg, ${theme.palette.primary.main}12, ${theme.palette.background.accent})`,
            borderBottom: `1px solid ${alpha(theme.palette.primary.main, 0.1)}`,
            py: { xs: 4, md: 6 },
          }}
        >
          <Container maxWidth="lg">
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
              <Button
                startIcon={<ArrowBackIcon />}
                onClick={() => router.push("/menu")}
                sx={{ mb: 2, color: theme.palette.text.secondary, fontSize: "0.8rem", "&:hover": { background: "transparent", color: theme.palette.primary.main } }}
              >
                Continue Shopping
              </Button>
              <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                <ShoppingBagOutlinedIcon sx={{ fontSize: "2rem", color: theme.palette.primary.main }} />
                <Box>
                  <Typography variant="h3" sx={{ fontFamily: "var(--font-display)", fontSize: { xs: "1.8rem", md: "2.4rem" }, fontWeight: 700, lineHeight: 1.1 }}>
                    Your Cart
                  </Typography>
                  <Typography variant="body2" sx={{ color: theme.palette.text.secondary, mt: 0.5 }}>
                    {normalizedItems.length === 0
                      ? "Your cart is empty"
                      : `${normalizedItems.reduce((s, i) => s + i.quantity, 0)} items ready to order`}
                  </Typography>
                </Box>
              </Box>
            </motion.div>
          </Container>
        </Box>

        <Container maxWidth="lg" sx={{ py: { xs: 4, md: 6 } }}>
          {normalizedItems.length === 0 ? (
            <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
              <Box sx={{ textAlign: "center", py: { xs: 8, md: 14 }, px: 2 }}>
                <Box sx={{ width: 100, height: 100, borderRadius: "50%", background: alpha(theme.palette.primary.main, 0.08), display: "flex", alignItems: "center", justifyContent: "center", mx: "auto", mb: 3 }}>
                  <ShoppingBagOutlinedIcon sx={{ fontSize: "2.8rem", color: theme.palette.primary.main, opacity: 0.6 }} />
                </Box>
                <Typography variant="h4" sx={{ fontFamily: "var(--font-display)", fontWeight: 600, mb: 1.5 }}>Nothing here yet</Typography>
                <Typography variant="body1" sx={{ color: theme.palette.text.secondary, mb: 4, maxWidth: 360, mx: "auto" }}>
                  Looks like you haven&apos;t added anything to your cart.
                </Typography>
                <Button variant="contained" size="large" onClick={() => router.push("/menu")} sx={{ borderRadius: 3, px: 5, py: 1.5, fontWeight: 600 }}>
                  Browse the Menu
                </Button>
              </Box>
            </motion.div>
          ) : (
            <Grid container spacing={{ xs: 3, md: 5 }}>
              {/* ── Cart items ── */}
              <Grid size={{ xs: 12, md: 7 }}>
                {/* Shipping progress */}
                <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
                  <Box sx={{ mb: 3, p: 2.5, borderRadius: 3, border: `1.5px solid ${alpha(theme.palette.primary.main, 0.15)}`, background: alpha(theme.palette.primary.main, 0.03) }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.5 }}>
                      <LocalShippingOutlinedIcon sx={{ fontSize: "1.1rem", color: theme.palette.primary.main }} />
                      <Typography variant="body2" sx={{ fontWeight: 600, fontSize: "0.85rem" }}>
                        {shipping === 0 ? "🎉 You've unlocked free delivery!" : `Add ₹${remaining.toFixed(0)} more for free delivery`}
                      </Typography>
                    </Box>
                    <Box sx={{ height: 6, borderRadius: 3, background: alpha(theme.palette.primary.main, 0.12), overflow: "hidden" }}>
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${shippingProgress}%` }}
                        transition={{ duration: 0.6, ease: "easeOut" }}
                        style={{ height: "100%", borderRadius: 3, background: theme.palette.primary.main }}
                      />
                    </Box>
                  </Box>
                </motion.div>

                {/* Items */}
                <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <AnimatePresence mode="popLayout">
                    {normalizedItems.map((item, idx) => {
                      const gstRate = (item.product as { gstRate?: string | number } | undefined)?.gstRate;
                      // Display prices are tax-inclusive (utils/pricing.ts); the
                      // checkout payload below keeps sending pre-tax currentPrice.
                      const hasVariant = Boolean(item.variantId || item.selectedVariant);
                      const unitPrice = taxInclusive(
                        effectivePrice(
                          Number(item.currentPrice),
                          item.currentDiscount ? Number(item.currentDiscount) : null,
                          item.product?.discountedPrice,
                          hasVariant
                        ),
                        gstRate
                      );
                      const preTaxStrike = Number(item.currentPrice);
                      const lineTotal = unitPrice * item.quantity;
                      const lineIdentifier = item.id || item.configurationHash || item.productId;
                      const isItemUpdating = updatingProductId === lineIdentifier;
                      const discountPct =
                        item.currentDiscount ??
                        (!hasVariant && item.product?.discountedPrice
                          ? Math.round(((Number(item.currentPrice) - item.product.discountedPrice) / Number(item.currentPrice)) * 100)
                          : null);
                      const hasDiscount = discountPct !== null && discountPct > 0;

                      return (
                        <motion.div
                          key={lineIdentifier}
                          layout
                          initial={{ opacity: 0, x: -20 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: 40, scale: 0.95 }}
                          transition={{ duration: 0.3, delay: idx * 0.04 }}
                        >
                          <Box
                            sx={{
                              display: "flex",
                              gap: 2.5,
                              p: { xs: 2, sm: 2.5 },
                              borderRadius: 3,
                              border: `1.5px solid ${theme.palette.divider}`,
                              background: theme.palette.background.paper,
                              opacity: isItemUpdating ? 0.6 : 1,
                              transition: "opacity 0.2s",
                            }}
                          >
                            <Box sx={{ flexShrink: 0, width: { xs: 72, sm: 88 }, height: { xs: 72, sm: 88 }, borderRadius: 2, overflow: "hidden", bgcolor: alpha(theme.palette.primary.main, 0.06) }}>
                              <Image
                                src={getImageUrl(item.product)}
                                width={200} height={200} alt={item.product.name}
                                style={{ width: "100%", height: "100%", objectFit: "cover" }}
                              />
                            </Box>

                            <Box sx={{ flex: 1, minWidth: 0 }}>
                              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 1 }}>
                                <Box sx={{ minWidth: 0 }}>
                                  <Typography
                                    variant="subtitle1"
                                    sx={{
                                      fontFamily: "var(--font-body)",
                                      fontWeight: 700,
                                      fontSize: { xs: "0.95rem", sm: "1.02rem" },
                                      lineHeight: 1.3,
                                      display: "flex",
                                      alignItems: "center",
                                      flexWrap: "wrap",
                                      gap: 0.75,
                                    }}
                                  >
                                    <span>{item.product.name}</span>
                                    {item.selectedVariant?.name && (
                                      <Chip
                                        label={item.selectedVariant.name}
                                        size="small"
                                        sx={{
                                          height: 20,
                                          fontSize: "0.68rem",
                                          fontWeight: 800,
                                          bgcolor: alpha(theme.palette.primary.main, 0.08),
                                          color: theme.palette.primary.main,
                                          borderRadius: 1.5,
                                        }}
                                      />
                                    )}
                                  </Typography>

                                  {item.availability?.preorderOnly && (
                                    <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 0.75, mt: 0.75 }}>
                                      <Chip label="Preorder only" color="warning" size="small" variant="outlined" />
                                      <Typography variant="caption" color="text.secondary">
                                        {item.availability.canOrderLater
                                          ? `Order at least ${item.availability.leadDays} days ahead`
                                          : "Preorders are paused for this item"}
                                      </Typography>
                                    </Box>
                                  )}

                                  {item.selectedModifiers && item.selectedModifiers.length > 0 && (
                                    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5, mt: 0.5 }}>
                                      {item.selectedModifiers.map((mod: any, mIdx: number) => (
                                        <Chip
                                          key={mod.optionId || mIdx}
                                          label={`+ ${mod.optionName}${
                                            Number(mod.price) > 0
                                              ? ` (${formatCurrency(taxInclusive(Number(mod.price), gstRate))})`
                                              : ""
                                          }`}
                                          size="small"
                                          sx={{
                                            height: 18,
                                            fontSize: "0.62rem",
                                            fontWeight: 600,
                                            bgcolor: alpha(theme.palette.text.secondary, 0.06),
                                            color: theme.palette.text.secondary,
                                            borderRadius: 1,
                                          }}
                                        />
                                      ))}
                                    </Box>
                                  )}
                                  <Box sx={{ display: "flex", alignItems: "center", gap: 1, mt: 0.5 }}>
                                    <Typography sx={{ fontWeight: 700, color: theme.palette.primary.main, fontSize: "0.95rem", fontFamily: "var(--font-body)" }}>
                                      {formatCurrency(unitPrice)}
                                    </Typography>
                                    {hasDiscount && (
                                      <>
                                        <Typography variant="caption" sx={{ textDecoration: "line-through", color: theme.palette.text.disabled }}>
                                          {formatCurrency(taxInclusive(preTaxStrike, gstRate))}
                                        </Typography>
                                        <Chip label={`-${discountPct}%`} size="small" sx={{ height: 18, fontSize: "0.6rem", fontWeight: 700, background: alpha(theme.palette.error.main, 0.1), color: theme.palette.error.main }} />
                                      </>
                                    )}
                                  </Box>
                                </Box>
                                <Tooltip title="Remove item">
                                  <IconButton aria-label="Remove item from cart" size="small" onClick={() => handleRemove(item, item.product.name)} disabled={isItemUpdating} sx={{ flexShrink: 0, color: theme.palette.text.disabled, "&:hover": { color: theme.palette.error.main, background: alpha(theme.palette.error.main, 0.08) } }}>
                                    <DeleteOutlineIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              </Box>

                              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mt: 1.5 }}>
                                <QuantityStepper
                                  value={item.quantity}
                                  onDecrement={() => handleUpdateQuantity(item, item.quantity - 1)}
                                  onIncrement={() => handleUpdateQuantity(item, item.quantity + 1)}
                                  disabled={isItemUpdating}
                                />
                                <Typography sx={{ fontWeight: 700, fontSize: "1rem", fontFamily: "var(--font-body)" }}>
                                  {formatCurrency(lineTotal)}
                                </Typography>
                              </Box>
                            </Box>
                          </Box>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </Box>

                <Box sx={{ mt: 3, display: "flex", justifyContent: "flex-end" }}>
                  <Button size="small" onClick={handleClearCart} sx={{ color: theme.palette.text.disabled, fontSize: "0.75rem", "&:hover": { color: theme.palette.error.main, background: "transparent" } }}>
                    Clear entire cart
                  </Button>
                </Box>

                {/* Default address preview (when logged in) */}
                {isAuthenticated && defaultAddress && (
                  <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
                    <Box
                      sx={{
                        mt: 3,
                        p: 2,
                        borderRadius: 2.5,
                        border: `1.5px solid ${alpha(theme.palette.primary.main, 0.2)}`,
                        background: alpha(theme.palette.primary.main, 0.03),
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 1.5,
                      }}
                    >
                      <LocalShippingOutlinedIcon sx={{ color: theme.palette.primary.main, mt: 0.25, flexShrink: 0 }} />
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.25 }}>
                          Delivering to: {defaultAddress.label}
                        </Typography>
                        <Typography variant="caption" sx={{ color: theme.palette.text.secondary }}>
                          {defaultAddress.line1}, {defaultAddress.city}, {defaultAddress.state} — {defaultAddress.postcode}
                        </Typography>
                      </Box>
                      <Button
                        size="small"
                        onClick={() => setDeliveryModalOpen(true)}
                        sx={{ textTransform: "none", fontSize: "0.75rem", flexShrink: 0 }}
                      >
                        Change
                      </Button>
                    </Box>
                  </motion.div>
                )}
              </Grid>

              {/* ── Order summary ── */}
              <Grid size={{ xs: 12, md: 5 }}>
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.15 }}>
                  <Box sx={{ borderRadius: 4, border: `1.5px solid ${theme.palette.divider}`, background: theme.palette.background.paper, p: 3, position: { md: "sticky" }, top: { md: 100 } }}>
                    <Typography variant="h5" sx={{ fontFamily: "var(--font-display)", fontWeight: 700, mb: 3, fontSize: "1.3rem" }}>
                      Order Summary
                    </Typography>

                    {/* Delivery window is derived from the current IST clock —
                        read-only notice; the backend decides the fee. */}
                    {scheduled && deliveryDate && (
                      <Typography variant="body2" sx={{ mb: 2 }}>Delivery on {formatScheduledDate(deliveryDate)}</Typography>
                    )}
                    {!scheduled && activeWindow !== "standard" && (
                      <Box sx={{ mb: 2.5, display: "flex", alignItems: "center", gap: 1 }}>
                        <LocalShippingOutlinedIcon sx={{ fontSize: "1rem", color: theme.palette.primary.main }} />
                        <Typography variant="caption" sx={{ color: "text.secondary" }}>
                          {activeWindow === "early_morning"
                            ? "Early-morning delivery applies now (4–8am) — ₹99 incl. 18% service charge"
                            : "Midnight delivery applies now (12–4am) — ₹99 incl. 18% service charge"}
                        </Typography>
                      </Box>
                    )}

                    <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5, mb: 2.5 }}>
                      <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                        <Typography variant="body2" sx={{ color: theme.palette.text.secondary }}>
                          Subtotal ({normalizedItems.reduce((s, i) => s + i.quantity, 0)} items)
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>{formatCurrency(quotedTotals?.subtotal ?? cartTotalIncl)}</Typography>
                      </Box>

                      {appliedPromo && (
                        <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                          <Typography variant="body2" sx={{ color: theme.palette.success.main, fontWeight: 500 }}>
                            Coupon ({appliedPromo.code})
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 600, color: theme.palette.success.main }}>
                            −{formatCurrency(quotedTotals?.promoDiscount ?? appliedPromo.discountAmount)}
                          </Typography>
                        </Box>
                      )}

                      <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                        <Typography variant="body2" sx={{ color: theme.palette.text.secondary }}>Delivery</Typography>
                        <Typography variant="body2" sx={{ fontWeight: 600, color: shipping === 0 ? theme.palette.success.main : "inherit" }}>
                          {shipping === 0 ? "Free" : formatCurrency(shipping)}
                        </Typography>
                      </Box>
                    </Box>

                    <Divider sx={{ mb: 2.5 }} />

                    <Box sx={{ display: "flex", justifyContent: "space-between", mb: 3 }}>
                      <Typography variant="h6" sx={{ fontFamily: "var(--font-display)", fontWeight: 700 }}>Total</Typography>
                      <Box sx={{ textAlign: "right" }}>
                        <Typography variant="h6" sx={{ fontFamily: "var(--font-body)", fontWeight: 800, color: theme.palette.primary.main }}>
                          {formatCurrency(orderTotal)}
                        </Typography>
                        <Typography variant="caption" sx={{ color: "text.secondary" }}>
                          incl. GST ₹{(quotedTotals?.gstAmount ?? gstEstimate).toFixed(2)}
                        </Typography>
                      </Box>
                    </Box>

                    {/* Promo Code & Available Coupons */}
                    <Box sx={{ mb: 3 }}>
                      {appliedPromo ? (
                        <Paper
                          elevation={0}
                          sx={{
                            p: 1.5,
                            borderRadius: 2.5,
                            backgroundColor: `${theme.palette.success.main}12`,
                            border: `1px solid ${theme.palette.success.main}40`,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                          }}
                        >
                          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                            <CheckCircleIcon sx={{ color: theme.palette.success.main, fontSize: 20 }} />
                            <Box>
                              <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "text.primary", lineHeight: 1.2 }}>
                                {appliedPromo.code}
                              </Typography>
                              <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.72rem" }}>
                                Saved {formatCurrency(appliedPromo.discountAmount)} on this order
                              </Typography>
                            </Box>
                          </Box>
                          <Button
                            size="small"
                            color="error"
                            onClick={() => {
                              dispatch(removePromo());
                              showSnack("Coupon removed", "info");
                            }}
                            sx={{ fontWeight: 600, fontSize: "0.75rem", textTransform: "none" }}
                          >
                            Remove
                          </Button>
                        </Paper>
                      ) : (
                        <>
                          <Box sx={{ display: "flex", gap: 1, mb: 1 }}>
                            <TextField
                              size="small"
                              fullWidth
                              placeholder="Enter promo code"
                              value={promoCode}
                              onChange={(e) => { setPromoCode(e.target.value); setPromoError(false); }}
                              error={promoError}
                              helperText={promoError ? "Invalid or ineligible promo code" : ""}
                              // v9 renamed this slot: `helperText` no longer exists, so the
                              // error colour was never applied. Real key is formHelperText.
                              slotProps={{ formHelperText: { sx: { color: theme.palette.error.main, mt: 0.5 } } }}
                              sx={{ "& .MuiOutlinedInput-root": { borderRadius: 2, fontSize: "0.85rem" } }}
                              onKeyDown={(e) => e.key === "Enter" && handleApplyPromo()}
                            />
                            <Button
                              variant="outlined"
                              onClick={handleApplyPromo}
                              disabled={isValidatingPromo || !promoCode.trim()}
                              sx={{ borderRadius: 2, flexShrink: 0, fontSize: "0.8rem", fontWeight: 600, whiteSpace: "nowrap" }}
                            >
                              {isValidatingPromo ? <CircularProgress size={16} /> : "Apply"}
                            </Button>
                          </Box>

                          <Button
                            fullWidth
                            size="small"
                            startIcon={<LocalOfferIcon sx={{ color: "#FFD700" }} />}
                            onClick={() => setCouponsDrawerOpen(true)}
                            sx={{
                              justifyContent: "flex-start",
                              textTransform: "none",
                              fontSize: "0.8rem",
                              fontWeight: 600,
                              color: theme.palette.primary.main,
                              p: 0.5,
                              "&:hover": { backgroundColor: `${theme.palette.primary.main}08` },
                            }}
                          >
                            View Available Coupons & Offers ✨
                          </Button>
                        </>
                      )}
                    </Box>

                    {requiresLater && (
                      <Alert severity="info" sx={{ mb: 2 }}>
                        {availability?.enabled === false && !held
                          ? "This cart requires scheduled delivery. Later is currently unavailable."
                          : "This cart requires scheduled delivery. Choose one delivery date for the whole cart at checkout."}
                      </Alert>
                    )}
                    <Button
                      fullWidth
                      variant="contained"
                      size="large"
                      startIcon={<LockOutlinedIcon />}
                      onClick={handleCheckout}
                      sx={{
                        borderRadius: 3, py: 1.6, fontSize: "1rem", fontWeight: 700,
                        fontFamily: "var(--font-display)",
                        background: `linear-gradient(135deg, ${theme.palette.primary.main}, ${theme.palette.primary.dark ?? theme.palette.primary.main})`,
                        boxShadow: `0 4px 20px ${alpha(theme.palette.primary.main, 0.3)}`,
                        "&:hover": { boxShadow: `0 6px 28px ${alpha(theme.palette.primary.main, 0.45)}`, transform: "translateY(-1px)" },
                        transition: "all 0.2s ease",
                      }}
                    >
                      Proceed to Checkout
                    </Button>

                    <Box sx={{ mt: 3, display: "flex", flexDirection: "column", gap: 1 }}>
                      {[
                        { icon: <LockOutlinedIcon sx={{ fontSize: "0.95rem" }} />, text: "Secure SSL checkout" },
                        { icon: <LocalShippingOutlinedIcon sx={{ fontSize: "0.95rem" }} />, text: `Free delivery over ₹${SHIPPING_THRESHOLD}` },
                        { icon: <SpaOutlinedIcon sx={{ fontSize: "0.95rem" }} />, text: "Fresh, handmade daily" },
                      ].map(({ icon, text }) => (
                        <Box key={text} sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                          <Box sx={{ color: alpha(theme.palette.primary.main, 0.5) }}>{icon}</Box>
                          <Typography variant="caption" sx={{ color: theme.palette.text.secondary, fontSize: "0.75rem" }}>{text}</Typography>
                        </Box>
                      ))}
                    </Box>
                  </Box>
                </motion.div>
              </Grid>
            </Grid>
          )}
        </Container>
      </main>

      {/* ── Available Coupons Drawer ── */}
      <AvailableCouponsDrawer
        scheduledDelivery={scheduled}
        open={couponsDrawerOpen}
        onClose={() => setCouponsDrawerOpen(false)}
        cartItems={normalizedItems.map((item) => ({
          productId: item.productId,
          categoryId: item.product?.category?.id,
          quantity: item.quantity,
          unitPrice: item.currentPrice,
        }))}
        onSuccess={(msg) => showSnack(msg, "success")}
        onError={(msg) => showSnack(msg, "error")}
      />

      {/* ── Delivery confirmation modal ── */}
      <DeliveryConfirmModal
        open={deliveryModalOpen}
        onClose={() => setDeliveryModalOpen(false)}
        onConfirm={handleConfirmAndPay}
        addresses={addresses}
        selectedAddressId={selectedAddressId}
        onSelectAddress={(id) => {
          setScheduleError("");
          if (held && id !== selectedAddressId) void abandonSchedule(held.idempotencyKey);
          setUserPickedAddress(true);
          setSelectedAddressId(id);
        }}
        paymentMethod={paymentMethod}
        paymentMethods={paymentMethods}
        paymentNotice={availabilityFailed ? (
          <Alert severity="error" sx={{ mb: 2 }} action={
            <Button color="inherit" size="small" onClick={() => void refreshDates()}>Retry</Button>
          }>Could not load the available payment methods.</Alert>
        ) : paymentError ? (
          <Alert severity="warning" sx={{ mb: 2 }}>{paymentError}</Alert>
        ) : !paymentMode && loadingDates ? (
          <Typography role="status" variant="body2" sx={{ mb: 2 }}>Loading payment methods…</Typography>
        ) : undefined}
        scheduled={scheduled}
        nowCoverageError={coverageBlocked ? undefined : activeNowError}
        coverageNotice={selectedPincode && !activeNowError && (
          <Box sx={{ mb: 2 }}>
            <DeliveryCoverageNotice coverage={deliveryCoverage} checking={checkingPincode} error={coverageCheckFailed} onHold={Boolean(activeHold)} />
          </Box>
        )}
        canPay={canPay}
        timing={(availability?.enabled || availability?.hasLaterItems || requiresLater || scheduled) && (
          <Box sx={{ mb: 2.5 }}>
            <Typography variant="body2" sx={{ mb: 1, fontWeight: 700 }}>When do you need it?</Typography>
            <Box sx={{ display: "flex", gap: 1, mb: 1.5 }}>
              <Button variant={scheduled ? "outlined" : "contained"} aria-pressed={!scheduled}
                disabled={requiresLater} onClick={() => chooseTiming(false)}>Now</Button>
              <Button variant={scheduled ? "contained" : "outlined"} aria-pressed={scheduled}
                disabled={!availability?.enabled && !held} onClick={() => chooseTiming(true)}>Later</Button>
            </Box>
            {requiresLater && (
              <Typography variant="body2" sx={{ mb: 1 }}>
                Preorder only{availability?.requiresLater.length ? `: ${availability.requiresLater.join(", ")}` : ""}
              </Typography>
            )}
            {scheduled && availability?.dates.length ? (
              <TextField select fullWidth size="small" label="Delivery date" value={validDate ? deliveryDate : ""}
                onChange={(event) => {
                  if (held && held.date !== event.target.value) void abandonSchedule(held.idempotencyKey);
                  setDeliveryDate(event.target.value);
                  setScheduleError("");
                  sessionStorage.setItem("aimk_scheduled_delivery_date", event.target.value);
                }}>
                {availability.dates.map((date) => (
                  <MenuItem value={date} key={date}>{formatScheduledDate(date)}</MenuItem>
                ))}
              </TextField>
            ) : null}
            {schedulingPaused && !activeHold && (
              <Alert severity="info">{requiresLater
                ? "Your cart includes items that require scheduled delivery. Scheduled bookings are temporarily paused."
                : "Scheduled bookings are temporarily paused."}</Alert>
            )}
            {!schedulingPaused && scheduled && selectedAddressId && !coverageBlocked && !loadingDates && !availability?.dates.length && (
              <Alert severity="info">{availability?.unavailableLater.length
                ? `${availability.unavailableLater.join(", ")} cannot use Later. Edit your cart or order those items separately.`
                : availability?.reason || "There are no available delivery dates."}</Alert>
            )}
            {scheduled && deliveryDate && !validDate && !loadingDates && Boolean(availability?.dates.length) && (
              <Alert severity="warning" sx={{ mt: 1 }}>That delivery date is unavailable. Choose another date.</Alert>
            )}
            {scheduleError && <Alert severity="error" sx={{ mt: 1 }}>{scheduleError}</Alert>}
          </Box>
        )}
        onSelectPaymentMethod={(method) => {
          setPreferredPaymentMethod(method);
          setPaymentError("");
        }}
        orderTotal={orderTotal}
        isPlacingOrder={isPlacingOrder}
      />

      {/* ── Login modal ── */}
      <LoginModal
        open={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onSuccess={() => { setLoginModalOpen(false); setDeliveryModalOpen(true); }}
      />

      {/* ── Snackbar ── */}
      <Snackbar
        open={snackOpen}
        autoHideDuration={3000}
        onClose={() => setSnackOpen(false)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert severity={snackSeverity} onClose={() => setSnackOpen(false)} sx={{ borderRadius: 2, fontSize: "0.85rem" }}>
          {snackMsg || (removedName && <><strong>{removedName}</strong> removed from your cart</>)}
        </Alert>
      </Snackbar>
    </>
  );
}
