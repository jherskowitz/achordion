import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { featuredRewoundYear } from "@/lib/rewound-years";

/**
 * Self-redirect to the signed-in viewer's OWN Rewound for the
 * featured year. Exists so a single static URL — `/me/rewound` — can be used
 * anywhere a per-user link isn't possible, notably the admin-published
 * site-wide announcement banner (whose `cta.url` is one URL shared by
 * every viewer). Mirrors the `/me` landing-pad convention.
 *
 * Signed-out visitors (the announcement banner is public) land on
 * /login, then flow back here through the normal post-auth path.
 *
 * No `next/cache` directives: `auth()` reads cookies, so this renders
 * per-request and is never edge-cached — correct for a page whose
 * whole job is to branch on the viewer.
 */
export default async function MyRewoundRedirectPage() {
  const session = await auth();
  if (!session?.user?.mbUsername) {
    redirect("/login");
  }
  redirect(
    `/user/${encodeURIComponent(session.user.mbUsername)}/rewound/${featuredRewoundYear()}`,
  );
}
