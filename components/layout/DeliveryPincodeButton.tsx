"use client";

import { useEffect, useState } from "react";
import LocationOnOutlinedIcon from "@mui/icons-material/LocationOnOutlined";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import TextField from "@mui/material/TextField";
import { useGetDeliveryCoverageQuery } from "@/features/address/addressApiService";
import DeliveryCoverageNotice, { deliveryPincodePattern } from "../ui/DeliveryCoverageNotice";

const pincodeStorageKey = "angels_delivery_pincode";

export default function DeliveryPincodeButton() {
  const [open, setOpen] = useState(false);
  const [pincode, setPincode] = useState("");
  const [draft, setDraft] = useState("");
  const { currentData, isFetching, isError, refetch } = useGetDeliveryCoverageQuery(pincode, {
    skip: !pincode, refetchOnFocus: true, refetchOnMountOrArgChange: true,
  });
  const coverage = currentData?.data;

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(pincodeStorageKey) ?? "";
      if (deliveryPincodePattern.test(saved)) setPincode(saved);
    } catch {
      // Visitors can still check a pincode when browser storage is unavailable.
    }
  }, []);

  const check = (event: React.FormEvent) => {
    event.preventDefault();
    if (!deliveryPincodePattern.test(draft)) return;
    if (draft === pincode) void refetch();
    else setPincode(draft);
    try {
      sessionStorage.setItem(pincodeStorageKey, draft);
    } catch {
      // Keep the current selection in memory.
    }
  };

  return (
    <>
      <Button
        onClick={() => { setDraft(pincode); setOpen(true); if (pincode) void refetch(); }}
        aria-label={pincode ? `Check delivery pincode ${pincode}` : "Check delivery"}
        sx={{ minWidth: 36, flexShrink: 0, px: { xs: 0.5, sm: 1 }, gap: 0.5, whiteSpace: "nowrap", textTransform: "none" }}
      >
        <LocationOnOutlinedIcon fontSize="small" />
        <Box component="span" sx={{ display: { xs: pincode ? "none" : "inline", sm: "inline" }, fontSize: { xs: "0.72rem", sm: "0.83rem" } }}>
          {pincode || "Check delivery"}
        </Box>
      </Button>
      <Dialog open={open} fullWidth maxWidth="xs" onClose={() => setOpen(false)} aria-labelledby="delivery-pincode-title">
        <Box component="form" onSubmit={check}>
          <DialogTitle id="delivery-pincode-title">Check delivery</DialogTitle>
          <DialogContent>
            <TextField autoFocus fullWidth size="small" label="Pincode" value={draft} sx={{ mt: 1, mb: 2 }}
              onChange={(event) => setDraft(event.target.value.replace(/\D/g, "").slice(0, 6))}
              helperText="Enter your six-digit delivery pincode."
              slotProps={{ htmlInput: { inputMode: "numeric", maxLength: 6, autoComplete: "postal-code" } }} />
            {draft && draft === pincode && (
              <DeliveryCoverageNotice coverage={coverage} checking={isFetching} error={isError} />
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setOpen(false)}>Done</Button>
            <Button type="submit" variant="contained" disabled={!deliveryPincodePattern.test(draft) || isFetching}>Check pincode</Button>
          </DialogActions>
        </Box>
      </Dialog>
    </>
  );
}
