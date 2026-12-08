"use client";

import Alert from "@mui/material/Alert";
import type { DeliveryCoverage } from "@/features/address/addressEndpoints";

export const deliveryPincodePattern = /^[1-9]\d{5}$/;

export default function DeliveryCoverageNotice({
  coverage, checking, error, onHold = false,
}: {
  coverage?: DeliveryCoverage;
  checking?: boolean;
  error?: boolean;
  onHold?: boolean;
}) {
  if (checking) return <Alert severity="info" role="status">Checking delivery coverage…</Alert>;
  if (error) return <Alert severity="warning">We couldn’t check delivery coverage. Try again shortly.</Alert>;
  if (!coverage) return null;
  if (coverage.status === "pending") {
    return <Alert severity="info">Delivery coverage is being updated. Check your address at checkout.</Alert>;
  }
  if (coverage.status === "available") {
    return <Alert severity="success">Angels delivers to {coverage.pincode}.</Alert>;
  }
  if (onHold) {
    return <Alert severity="info">Your reserved delivery date is still available for this payment.</Alert>;
  }
  return <Alert severity="warning">Angels doesn’t deliver to {coverage.pincode}.</Alert>;
}
