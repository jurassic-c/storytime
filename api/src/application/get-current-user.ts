import type { LeanHypermediaDocument } from "@storytime/schema";

import { apiHref } from "./public-api-href.js";
import type { Principal } from "../domain/principal.js";

export function getCurrentUserDocument(
  principal: Principal,
  publicApiPrefix: string,
): LeanHypermediaDocument {
  return {
    class: ["user"],
    properties: {
      id: principal.accountId,
      email: principal.email,
      displayName: principal.displayName,
    },
    links: [
      { rel: ["self"], href: apiHref(publicApiPrefix, "/me") },
      { rel: ["stories"], href: apiHref(publicApiPrefix, "/stories") },
    ],
    actions: [
      {
        name: "signOut",
        method: "POST",
        href: apiHref(publicApiPrefix, "/auth/sign-out"),
      },
    ],
  };
}