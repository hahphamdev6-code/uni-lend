import {
  fetchServerItemById,
  fetchServerItemReviewSummary,
} from "../../../lib/api/serverApi";
import { findRentalItemById } from "../../rental-catalog";
import ItemDetailClient from "./item-detail-client";

export const dynamic = "force-dynamic";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const catalogMatch = findRentalItemById(id);
  const numericId = catalogMatch?.dbId ?? Number(id);
  const validId = Number.isFinite(numericId) && numericId > 0 ? numericId : null;

  const [initialBackendItem, initialReviewSummary] = validId
    ? await Promise.all([
        fetchServerItemById(validId),
        fetchServerItemReviewSummary(validId),
      ])
    : [null, null];

  return (
    <ItemDetailClient
      id={id}
      initialBackendItem={initialBackendItem}
      initialReviewSummary={initialReviewSummary}
    />
  );
}
