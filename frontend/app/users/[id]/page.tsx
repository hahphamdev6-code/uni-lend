import {
  fetchServerItems,
  fetchServerUserById,
  fetchServerUserReviews,
} from "../../../lib/api/serverApi";
import PublicUserProfileClient from "./user-profile-client";

export const dynamic = "force-dynamic";

export default async function PublicUserProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const decoded = decodeURIComponent(id ?? "2");
  const numId = Number(decoded);
  const validId = Number.isFinite(numId) && numId > 0 ? numId : null;

  const [initialDbUser, initialDbItems, initialDbReviews] = validId
    ? await Promise.all([
        fetchServerUserById(validId),
        fetchServerItems(0, 50),
        fetchServerUserReviews(validId, 0, 10),
      ])
    : [null, null, null];

  return (
    <PublicUserProfileClient
      rawId={id}
      initialDbUser={initialDbUser}
      initialDbItems={initialDbItems}
      initialDbReviews={initialDbReviews}
    />
  );
}
