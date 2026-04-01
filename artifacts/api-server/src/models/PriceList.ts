import mongoose from "mongoose";

const priceListSchema = new mongoose.Schema({
  productName: { type: String, required: true },
  price: { type: Number, required: true },
  details: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now },
});

export const PriceList = mongoose.models.PriceList || mongoose.model("PriceList", priceListSchema);
