import { fetchServerItems } from "../../lib/api/serverApi";
import RentClient from "./rent-client";

export const dynamic = "force-dynamic";

export default async function RentalListingsPage() {
  const initialBackendItems = await fetchServerItems(0, 50);
  return <RentClient initialBackendItems={initialBackendItems} />;
}
