import type { LeanHypermediaDocument } from "@storytime/schema";

import { apiHref } from "./public-api-href.js";
import type { Principal } from "../domain/principal.js";

export type EntryContext = {
  principal: Principal | null;
  publicApiPrefix: string;
  sessionExpired?: boolean;
};

export function getApiEntryDocument(context: EntryContext): LeanHypermediaDocument {
  const { principal, publicApiPrefix } = context;
  const prefix = publicApiPrefix;

  if (principal) {
    return {
      class: ["api"],
      properties: {
        name: "storytime-api",
        authenticated: true,
      },
      links: [
        { rel: ["self"], href: apiHref(prefix, "/") },
        { rel: ["me"], href: apiHref(prefix, "/me") },
        { rel: ["stories"], href: apiHref(prefix, "/stories") },
      ],
      actions: [
        {
          name: "signOut",
          method: "POST",
          href: apiHref(prefix, "/auth/sign-out"),
        },
      ],
    };
  }

  const properties: Record<string, unknown> = {
    name: "storytime-api",
    authenticated: false,
  };
  if (context.sessionExpired) {
    properties.sessionExpired = true;
  }

  return {
    class: ["api"],
    properties,
    links: [{ rel: ["self"], href: apiHref(prefix, "/") }],
    actions: [
      {
        name: "login",
        method: "POST",
        href: apiHref(prefix, "/auth/login"),
        type: "application/json",
        fields: [
          { name: "email", type: "email" },
          { name: "password", type: "password" },
        ],
      },
      {
        name: "register",
        method: "POST",
        href: apiHref(prefix, "/auth/register"),
        type: "application/json",
        fields: [
          { name: "displayName", type: "text" },
          { name: "email", type: "email" },
          { name: "password", type: "password" },
          { name: "confirmPassword", type: "password" },
        ],
      },
    ],
  };
}

export function getHealthDocument(context: {
  publicApiPrefix: string;
}): LeanHypermediaDocument {
  const { publicApiPrefix } = context;
  return {
    class: ["health"],
    properties: {
      status: "ok",
    },
    links: [
      { rel: ["self"], href: apiHref(publicApiPrefix, "/health") },
      { rel: ["up"], href: apiHref(publicApiPrefix, "/") },
    ],
    actions: [],
  };
}