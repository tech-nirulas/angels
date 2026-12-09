import { cartApiService } from "@/features/cart/cartApiService";
import { Parameters } from "@/interfaces/parameters.interface";
import { EndpointBuilder } from "@reduxjs/toolkit/query/react";

type EndpointDefinitions = EndpointBuilder<any, any, any>;

export type CheckoutPaymentMode = "BOTH" | "ONLINE_ONLY" | "COD_ONLY";
export type CheckoutPaymentMethod = "RAZORPAY" | "COD";

export interface ScheduledAvailability {
  enabled: boolean;
  dates: string[];
  requiresLater: string[];
  unavailableLater: string[];
  hasLaterItems: boolean;
  paymentMode: CheckoutPaymentMode;
  reason?: string;
  activeHold?: { date: string; idempotencyKey: string; grandTotal: number; deliveryFee: number; subtotal: number; gstAmount: number; promoDiscount: number; promoCode: string | null };
}

export const orderEndpoints = (builder: EndpointDefinitions) => ({
  getScheduledAvailability: builder.query<{ data: ScheduledAvailability }, string | null>({
    query: (deliveryAddressId) => ({
      url: "order/scheduled-availability",
      params: deliveryAddressId ? { deliveryAddressId } : undefined,
    }),
  }),
  abandonScheduledCheckout: builder.mutation<void, string>({
    query: (idempotencyKey) => ({ url: "order/scheduled-checkout/abandon", method: "POST", body: { idempotencyKey } }),
  }),
  createOrder: builder.mutation<
    any,
    {
      orderType: string;
      deliveryAddressId: string;
      promoCode?: string;
      paymentMethod?: CheckoutPaymentMethod;
      storefront?: "angels";
      scheduledDeliveryDate?: string;
      expectedTotalPaise?: number;
      /**
       * Identifies one logical "pay" attempt. The backend returns the original
       * order for a repeat with the same key, so a double click or a retry
       * after an ambiguous response cannot create a second order.
       */
      idempotencyKey?: string;
      // No deliveryWindow here: the backend derives it strictly from the IST
      // clock; a client-sent value is neither needed nor trusted.
    }
  >({
    query: (body) => ({
      url: "order",
      method: "POST",
      body,
    }),
    // Only COD consumes the server cart at creation. An online order consumes
    // it on capture (verifyPayment), so invalidating here would refetch a cart
    // that is still full and briefly show the purchased items as unpurchased.
    invalidatesTags: [],
  }),

  // Server-authoritative totals. The backend derives subtotal/GST/delivery fee
  // from the persisted cart and its own promotion rules, so this is the only
  // number that matches what the user is actually charged.
  previewOrder: builder.mutation<
    any,
    {
      deliveryAddressId: string;
      promoCode?: string;
      orderType?: string;
      storefront?: "angels";
      scheduledDeliveryDate?: string;
    }
  >({
    query: (body) => ({
      url: "order/preview",
      method: "POST",
      body,
    }),
  }),

  verifyPayment: builder.mutation<
    any,
    {
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
    }
  >({
    query: (body) => ({
      url: "order/verify-payment",
      method: "POST",
      body,
    }),
    // The capture consumed the server cart.
    invalidatesTags: ["Order"],
    async onQueryStarted(_args, { dispatch, queryFulfilled }) {
      try {
        await queryFulfilled;
        dispatch(cartApiService.util.invalidateTags(["Cart"]));
      } catch {
        // A failed verification leaves the cart available for payment recovery.
      }
    },
  }),

  getOrders: builder.query<any, void>({
    query: () => ({
      url: "order",
      method: "GET",
    }),
    providesTags: ["Order"],
  }),

  getOrdersPaginated: builder.query<any, Parameters>({
    query: (params) => ({
      url: "order/paginated",
      method: "GET",
      params: {
        page: params.page,
        limit: params.limit,
        ...(params.sortBy && { sortBy: params.sortBy }),
        ...(params.sortOrder && { sortOrder: params.sortOrder }),
      },
    }),
    providesTags: ["Order"],
  }),

  getOrder: builder.query<any, { id: string }>({
    query: ({ id }) => ({
      url: `order/${id}`,
      method: "GET",
    }),
    providesTags: ["Order"],
  }),
});
